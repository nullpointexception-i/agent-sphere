package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.constant.ActiveInputMode;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.event.InputMessageEventType;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentInputMessage;
import com.buukle.agent.instance.dtvo.dto.AdmitInputMessageDTO;
import com.buukle.agent.instance.dtvo.enums.InputMessageSource;
import com.buukle.agent.instance.dtvo.enums.InputMessageStatus;
import com.buukle.agent.instance.dtvo.enums.InputMessageWithdrawResult;
import com.buukle.agent.instance.dtvo.enums.TimelineState;
import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import com.buukle.agent.instance.dtvo.vo.SessionInputMessageVO;
import com.buukle.agent.instance.repository.AgentInputMessageMapper;
import com.buukle.agent.instance.spi.AgentInputMessageSpi;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AgentInputMessageServiceImpl implements AgentInputMessageSpi {

    private static final int CLAIM_LEASE_SECONDS = 60;
    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final String STATUS_ACTIVE = "ACTIVE";

    private final AgentInputMessageMapper messageMapper;
    private final AgentTimelineSpi timelineSpi;
    private final RedissonClient redissonClient;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    @Transactional
    public SessionInputMessageVO admit(AdmitInputMessageDTO dto) {
        if (dto == null || dto.getSessionId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sessionId is required");
        }
        if (dto.getMode() == null || dto.getMode().isBlank()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "mode is required");
        }
        ActiveInputMode mode;
        try {
            mode = ActiveInputMode.parseNullable(dto.getMode());
        } catch (IllegalArgumentException e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, e.getMessage());
        }
        if (mode == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "mode is required");
        }
        if (dto.getMessageId() != null && !dto.getMessageId().isBlank()) {
            AgentInputMessage existing = findByMessageId(dto.getMessageId());
            if (existing != null) {
                if (!dto.getSessionId().equals(existing.getSessionId())) {
                    throw new BizException(CommonErrorCode.PARAM_INVALID, "messageId already used by another session");
                }
                return toVO(existing);
            }
        }
        String messageId = dto.getMessageId() != null && !dto.getMessageId().isBlank()
                ? dto.getMessageId() : UUID.randomUUID().toString();
        InputMessageSource source = InputMessageSource.from(dto.getSource());

        RLock lock = redissonClient.getLock(DistributedRuntimeConstants.sessionQueueLockKey(dto.getSessionId()));
        lock.lock();
        try {
            AgentInputMessage existing = findByMessageId(messageId);
            if (existing != null) {
                return toVO(existing);
            }
            long nextSeq = nextEnqueuedSeq(dto.getSessionId());
            AgentInputMessage row = new AgentInputMessage();
            row.setMessageId(messageId);
            row.setSessionId(dto.getSessionId());
            row.setAnchorRunId(dto.getAnchorRunId());
            row.setSource(source.name());
            row.setMode(mode.name());
            row.setStatus(InputMessageStatus.PENDING.name());
            row.setEnqueuedSeq(nextSeq);
            row.setContent(dto.getText() != null ? dto.getText() : "");
            if (dto.getAttachments() != null && !dto.getAttachments().isEmpty()) {
                row.setAttachments(JsonUtils.toJson(dto.getAttachments()));
            }
            row.setModelRouteId(dto.getModelRouteId());
            row.setReasoningEffort(dto.getReasoningEffort());
            row.setRunMode(dto.getRunMode());
            row.setDeviceConnectionId(dto.getDeviceConnectionId());
            row.setNoClarification(dto.getNoClarification());
            row.setAttempts(0);
            messageMapper.insert(row);

            if (source == InputMessageSource.USER) {
                long seq = timelineSpi.recordInputMessage(dto.getSessionId(), dto.getAnchorRunId(),
                        mode.name(), TimelineState.PENDING.getCode(), row.getId());
                row.setTimelineSeq(seq);
                messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                        .eq(AgentInputMessage::getId, row.getId())
                        .set(AgentInputMessage::getTimelineSeq, seq));
            }
            SessionInputMessageVO vo = toVO(row);
            publishEvent(vo, dto.getAnchorRunId());
            return vo;
        } finally {
            if (lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }

    @Override
    public List<SessionInputMessageVO> listPending(Long sessionId) {
        if (sessionId == null) {
            return List.of();
        }
        List<AgentInputMessage> rows = messageMapper.selectList(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .orderByAsc(AgentInputMessage::getEnqueuedSeq)
                .orderByAsc(AgentInputMessage::getId));
        return rows.stream().map(this::toVO).toList();
    }

    @Override
    public SessionInputMessageVO claimNextAppendPending(Long sessionId) {
        return claimNext(sessionId, true);
    }

    @Override
    public SessionInputMessageVO claimNextPending(Long sessionId) {
        return claimNext(sessionId, false);
    }

    private SessionInputMessageVO claimNext(Long sessionId, boolean onlyAppend) {
        if (sessionId == null) {
            return null;
        }
        LambdaQueryWrapper<AgentInputMessage> query = new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .orderByAsc(AgentInputMessage::getEnqueuedSeq)
                .orderByAsc(AgentInputMessage::getId);
        if (onlyAppend) {
            query.eq(AgentInputMessage::getMode, ActiveInputMode.APPEND.name());
        }
        List<AgentInputMessage> candidates = messageMapper.selectList(query);
        for (AgentInputMessage candidate : candidates) {
            LocalDateTime now = LocalDateTime.now();
            int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                    .eq(AgentInputMessage::getId, candidate.getId())
                    .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                    .set(AgentInputMessage::getStatus, InputMessageStatus.DISPATCHING.name())
                    .set(AgentInputMessage::getClaimExpiresAt, now.plusSeconds(CLAIM_LEASE_SECONDS))
                    .setSql("attempts = attempts + 1"));
            if (updated != 1) {
                continue;
            }
            candidate.setStatus(InputMessageStatus.DISPATCHING.name());
            candidate.setClaimExpiresAt(now.plusSeconds(CLAIM_LEASE_SECONDS));
            candidate.setAttempts((candidate.getAttempts() == null ? 0 : candidate.getAttempts()) + 1);
            updateTimeline(candidate, TimelineState.IN_PROGRESS, null, null);
            SessionInputMessageVO vo = toVO(candidate);
            publishEvent(vo, candidate.getAnchorRunId());
            return vo;
        }
        return null;
    }

    @Override
    public void markConsumed(String messageId, Long runId, Long consumedBoundary) {
        AgentInputMessage row = findByMessageId(messageId);
        if (row == null) {
            return;
        }
        if (InputMessageStatus.CONSUMED.name().equals(row.getStatus())) {
            return;
        }
        int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getId, row.getId())
                .eq(AgentInputMessage::getStatus, InputMessageStatus.DISPATCHING.name())
                .set(AgentInputMessage::getStatus, InputMessageStatus.CONSUMED.name())
                .set(AgentInputMessage::getConsumedRunId, runId)
                .set(AgentInputMessage::getConsumedBoundary, consumedBoundary)
                .set(AgentInputMessage::getClaimExpiresAt, null));
        if (updated != 1) {
            return;
        }
        row.setStatus(InputMessageStatus.CONSUMED.name());
        row.setConsumedRunId(runId);
        row.setConsumedBoundary(consumedBoundary);
        updateTimeline(row, TimelineState.COMPLETED, null, runId);
        publishEvent(toVO(row), runId);
    }

    @Override
    public boolean requeue(String messageId) {
        AgentInputMessage row = findByMessageId(messageId);
        if (row == null) {
            return false;
        }
        int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getId, row.getId())
                .eq(AgentInputMessage::getStatus, InputMessageStatus.DISPATCHING.name())
                .set(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .set(AgentInputMessage::getClaimExpiresAt, null));
        if (updated != 1) {
            return false;
        }
        row.setStatus(InputMessageStatus.PENDING.name());
        updateTimeline(row, TimelineState.PENDING, null, null);
        publishEvent(toVO(row), row.getAnchorRunId());
        return true;
    }

    @Override
    public InputMessageWithdrawResult withdraw(Long sessionId, String messageId) {
        if (sessionId == null || messageId == null || messageId.isBlank()) {
            return InputMessageWithdrawResult.NOT_FOUND;
        }
        AgentInputMessage row = messageMapper.selectOne(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .eq(AgentInputMessage::getMessageId, messageId)
                .last("LIMIT 1"));
        if (row == null) {
            return InputMessageWithdrawResult.NOT_FOUND;
        }
        if (!InputMessageStatus.PENDING.name().equals(row.getStatus())) {
            return InputMessageWithdrawResult.ALREADY_CONSUMED;
        }
        int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getId, row.getId())
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .set(AgentInputMessage::getStatus, InputMessageStatus.WITHDRAWN.name())
                .set(AgentInputMessage::getRemark, "WITHDRAWN"));
        if (updated != 1) {
            return InputMessageWithdrawResult.ALREADY_CONSUMED;
        }
        row.setStatus(InputMessageStatus.WITHDRAWN.name());
        row.setRemark("WITHDRAWN");
        updateTimeline(row, TimelineState.CANCELLED, "WITHDRAWN", null);
        publishEvent(toVO(row), row.getAnchorRunId());
        return InputMessageWithdrawResult.WITHDRAWN;
    }

    @Override
    public int cancelPending(Long sessionId, String reason, String excludeMessageId) {
        if (sessionId == null) {
            return 0;
        }
        List<AgentInputMessage> rows = messageMapper.selectList(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .orderByAsc(AgentInputMessage::getEnqueuedSeq));
        int count = 0;
        String remark = reason != null && !reason.isBlank() ? reason : "CANCELLED";
        for (AgentInputMessage row : rows) {
            if (excludeMessageId != null && excludeMessageId.equals(row.getMessageId())) {
                continue;
            }
            int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                    .eq(AgentInputMessage::getId, row.getId())
                    .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                    .set(AgentInputMessage::getStatus, InputMessageStatus.CANCELLED.name())
                    .set(AgentInputMessage::getRemark, remark));
            if (updated == 1) {
                count++;
                row.setStatus(InputMessageStatus.CANCELLED.name());
                row.setRemark(remark);
                updateTimeline(row, TimelineState.CANCELLED, remark, null);
                publishEvent(toVO(row), row.getAnchorRunId());
            }
        }
        return count;
    }

    @Override
    public void markFailed(String messageId, String error) {
        AgentInputMessage row = findByMessageId(messageId);
        if (row == null) {
            return;
        }
        String message = error != null && !error.isBlank() ? error : "Input dispatch failed";
        int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getId, row.getId())
                .in(AgentInputMessage::getStatus,
                        InputMessageStatus.PENDING.name(), InputMessageStatus.DISPATCHING.name())
                .set(AgentInputMessage::getStatus, InputMessageStatus.FAILED.name())
                .set(AgentInputMessage::getErrorMessage, message)
                .set(AgentInputMessage::getClaimExpiresAt, null));
        if (updated != 1) {
            return;
        }
        row.setStatus(InputMessageStatus.FAILED.name());
        row.setErrorMessage(message);
        updateTimeline(row, TimelineState.FAILED, "FAILED", null);
        publishEvent(toVO(row), row.getAnchorRunId());
    }

    @Override
    public boolean hasPendingAppend(Long sessionId) {
        if (sessionId == null) {
            return false;
        }
        Long count = messageMapper.selectCount(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .eq(AgentInputMessage::getMode, ActiveInputMode.APPEND.name()));
        return count != null && count > 0;
    }

    @Override
    public boolean hasPending(Long sessionId) {
        if (sessionId == null) {
            return false;
        }
        Long count = messageMapper.selectCount(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name()));
        return count != null && count > 0;
    }

    @Override
    public List<SessionInputMessageVO> listConsumedByRunId(Long runId) {
        if (runId == null) {
            return List.of();
        }
        List<AgentInputMessage> rows = messageMapper.selectList(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getConsumedRunId, runId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.CONSUMED.name())
                .eq(AgentInputMessage::getSource, InputMessageSource.USER.name())
                .orderByAsc(AgentInputMessage::getConsumedBoundary)
                .orderByAsc(AgentInputMessage::getId));
        return rows.stream().map(this::toVO).toList();
    }

    @Override
    public List<Long> listSessionsWithPending(int limit) {
        int size = limit > 0 ? limit : 50;
        List<AgentInputMessage> rows = messageMapper.selectList(new LambdaQueryWrapper<AgentInputMessage>()
                .select(AgentInputMessage::getSessionId)
                .eq(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                .orderByAsc(AgentInputMessage::getId)
                .last("LIMIT " + (size * 5)));
        Set<Long> sessions = new LinkedHashSet<>();
        for (AgentInputMessage row : rows) {
            if (row.getSessionId() != null) {
                sessions.add(row.getSessionId());
            }
            if (sessions.size() >= size) {
                break;
            }
        }
        return new ArrayList<>(sessions);
    }

    @Override
    public void recoverExpired(LocalDateTime before, int maxAttempts, int limit) {
        LocalDateTime cutoff = before != null ? before : LocalDateTime.now().minusSeconds(CLAIM_LEASE_SECONDS);
        int size = limit > 0 ? limit : 100;
        List<AgentInputMessage> rows = messageMapper.selectList(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getStatus, InputMessageStatus.DISPATCHING.name())
                .lt(AgentInputMessage::getClaimExpiresAt, cutoff)
                .orderByAsc(AgentInputMessage::getId)
                .last("LIMIT " + size));
        for (AgentInputMessage row : rows) {
            int attempts = row.getAttempts() == null ? 0 : row.getAttempts();
            if (attempts >= maxAttempts) {
                markFailed(row.getMessageId(), "Input dispatch lease expired after " + attempts + " attempt(s)");
                continue;
            }
            int updated = messageMapper.update(null, new LambdaUpdateWrapper<AgentInputMessage>()
                    .eq(AgentInputMessage::getId, row.getId())
                    .eq(AgentInputMessage::getStatus, InputMessageStatus.DISPATCHING.name())
                    .set(AgentInputMessage::getStatus, InputMessageStatus.PENDING.name())
                    .set(AgentInputMessage::getClaimExpiresAt, null));
            if (updated == 1) {
                row.setStatus(InputMessageStatus.PENDING.name());
                updateTimeline(row, TimelineState.PENDING, null, null);
                publishEvent(toVO(row), row.getAnchorRunId());
            }
        }
    }

    @Override
    public SessionInputMessageVO getByMessageId(String messageId) {
        AgentInputMessage row = findByMessageId(messageId);
        return row != null ? toVO(row) : null;
    }

    private AgentInputMessage findByMessageId(String messageId) {
        if (messageId == null || messageId.isBlank()) {
            return null;
        }
        return messageMapper.selectOne(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getMessageId, messageId)
                .last("LIMIT 1"));
    }

    private long nextEnqueuedSeq(Long sessionId) {
        AgentInputMessage latest = messageMapper.selectOne(new LambdaQueryWrapper<AgentInputMessage>()
                .eq(AgentInputMessage::getSessionId, sessionId)
                .orderByDesc(AgentInputMessage::getEnqueuedSeq)
                .last("LIMIT 1"));
        return latest == null || latest.getEnqueuedSeq() == null ? 1L : latest.getEnqueuedSeq() + 1L;
    }

    private void updateTimeline(AgentInputMessage row, TimelineState state, String subtype, Long runId) {
        if (row.getTimelineSeq() == null) {
            return;
        }
        timelineSpi.updateInputMessage(row.getSessionId(), row.getTimelineSeq(), state.getCode(),
                subtype, null, runId);
    }

    private void publishEvent(SessionInputMessageVO vo, Long runId) {
        try {
            eventPublisher.publishEvent(new RuntimeEventVO(
                    InputMessageEventType.INPUT_MESSAGE_UPDATED,
                    RuntimeEventDataVO.builder()
                            .sessionId(vo.getSessionId())
                            .runId(vo.getConsumedRunId() != null ? vo.getConsumedRunId() : runId)
                            .messageId(vo.getMessageId())
                            .inputMode(vo.getMode())
                            .inputStatus(vo.getStatus())
                            .seq(vo.getTimelineSeq())
                            .build()));
        } catch (Exception e) {
            log.warn("Input message event publish failed: messageId={} error={}", vo.getMessageId(), e.getMessage());
        }
    }

    private SessionInputMessageVO toVO(AgentInputMessage row) {
        SessionInputMessageVO vo = new SessionInputMessageVO();
        vo.setId(row.getId());
        vo.setMessageId(row.getMessageId());
        vo.setSessionId(row.getSessionId());
        vo.setAnchorRunId(row.getAnchorRunId());
        vo.setConsumedRunId(row.getConsumedRunId());
        vo.setSource(row.getSource());
        vo.setMode(row.getMode());
        vo.setStatus(row.getStatus());
        vo.setEnqueuedSeq(row.getEnqueuedSeq());
        vo.setText(row.getContent());
        vo.setAttachments(parseAttachments(row.getAttachments()));
        vo.setModelRouteId(row.getModelRouteId());
        vo.setReasoningEffort(row.getReasoningEffort());
        vo.setRunMode(row.getRunMode());
        vo.setDeviceConnectionId(row.getDeviceConnectionId());
        vo.setNoClarification(row.getNoClarification());
        vo.setTimelineSeq(row.getTimelineSeq());
        vo.setConsumedBoundary(row.getConsumedBoundary());
        vo.setErrorMessage(row.getErrorMessage());
        vo.setCreatedAt(row.getCreatedAt() != null ? row.getCreatedAt().format(DTF) : null);
        return vo;
    }

    public static List<RunAttachment> parseAttachments(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            List<RunAttachment> list = JsonUtils.parse(json, new com.fasterxml.jackson.core.type.TypeReference<List<RunAttachment>>() {
            });
            return list != null ? list : Collections.emptyList();
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }
}
