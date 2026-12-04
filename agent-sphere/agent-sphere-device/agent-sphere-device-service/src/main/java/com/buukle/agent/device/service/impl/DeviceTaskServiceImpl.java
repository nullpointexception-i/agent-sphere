package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.channel.spi.AgentStreamEvent;
import com.buukle.agent.channel.spi.AgentStreamPhase;
import com.buukle.agent.channel.spi.AgentStreamPort;
import com.buukle.agent.channel.spi.AgentStreamStatus;
import com.buukle.agent.channel.spi.OutboundFormat;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.device.domain.AgentDeviceSession;
import com.buukle.agent.device.domain.AgentDeviceTask;
import com.buukle.agent.device.dtvo.dto.DeviceTaskChunkDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskCompleteDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskFailDTO;
import com.buukle.agent.device.dtvo.enums.DeviceSessionStatus;
import com.buukle.agent.device.dtvo.enums.DeviceTaskStatus;
import com.buukle.agent.device.dtvo.vo.DeviceTaskAckVO;
import com.buukle.agent.device.dtvo.vo.DeviceTaskPayloadVO;
import com.buukle.agent.device.dtvo.vo.DeviceTaskVO;
import com.buukle.agent.device.repository.AgentDeviceSessionMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskDeliveryMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskMapper;
import com.buukle.agent.device.service.DeviceTaskService;
import com.buukle.agent.device.spi.DeviceTaskCompletedEvent;
import com.buukle.agent.device.spi.DeviceTaskFailedEvent;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class DeviceTaskServiceImpl implements DeviceTaskService {

    private static final String ERROR_CODE_CANCELLED = "CANCELLED";
    private static final int MAX_REPLY_CHARS = 8_000;
    private static final int MAX_ERROR_CHARS = 1_000;
    private static final int DEFAULT_REPLY_MAX_CHARS = 4_000;

    private final AgentDeviceTaskMapper taskMapper;
    private final AgentDeviceTaskDeliveryMapper taskDeliveryMapper;
    private final AgentDeviceSessionMapper sessionMapper;
    private final ObjectProvider<AgentStreamPort> streamPortProvider;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${buukle.agent.super-agent.local.task-timeout-seconds:600}")
    private long taskTimeoutSeconds;

    @Override
    @Transactional
    public DeviceTaskAckVO ack(Long connectionId, Long taskId) {
        AgentDeviceTask task = requireTask(connectionId, taskId);
        if (DeviceTaskStatus.SUCCEEDED.equals(task.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "task already completed");
        }
        if (!DeviceTaskStatus.PENDING.equals(task.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "task is not pending");
        }

        String leaseToken = UUID.randomUUID().toString();
        LocalDateTime leaseUntil = LocalDateTime.now().plusSeconds(Math.max(30, taskTimeoutSeconds));
        int updated = taskMapper.claim(taskId, connectionId, leaseToken, leaseUntil);
        if (updated == 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "task already claimed");
        }

        task.setStatus(DeviceTaskStatus.RUNNING);
        task.setLeaseToken(leaseToken);
        task.setLeaseUntil(leaseUntil);
        task.setStartedAt(LocalDateTime.now());

        DeviceTaskAckVO vo = new DeviceTaskAckVO();
        vo.setTask(payload(task));
        vo.setLeaseToken(leaseToken);
        return vo;
    }

    @Override
    public void chunk(Long connectionId, Long taskId, DeviceTaskChunkDTO dto) {
        AgentDeviceTask task = requireLease(connectionId, taskId, dto.getLeaseToken());
        String delta = dto.getDelta();
        if (delta == null || delta.isEmpty()) return;

        String phase = AgentStreamPhase.THINKING.equalsIgnoreCase(dto.getPhase())
                ? AgentStreamPhase.THINKING : AgentStreamPhase.REPLY;
        publishStream(task, phase, delta, null, null);
        taskMapper.touchSeq(taskId, connectionId, dto.getSeq() == null ? 0L : dto.getSeq());
    }

    @Override
    @Transactional
    public void complete(Long connectionId, Long taskId, DeviceTaskCompleteDTO dto) {
        AgentDeviceTask task = requireTask(connectionId, taskId);
        if (DeviceTaskStatus.SUCCEEDED.equals(task.getStatus())) {
            return;
        }
        requireLease(task, dto.getLeaseToken());
        String text = dto.getText() == null ? "" : dto.getText().trim();
        if (text.isEmpty()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "reply text is required");
        }
        if (text.length() > MAX_REPLY_CHARS) {
            text = text.substring(0, MAX_REPLY_CHARS);
        }

        int updated = taskMapper.complete(taskId, connectionId, dto.getLeaseToken(),
                dto.getSessionRef(), null);
        if (updated == 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "task lease lost");
        }
        taskDeliveryMapper.markProcessed(taskId);
        upsertSession(task, dto.getSessionRef());
        publishStream(task, AgentStreamPhase.STATUS, "", AgentStreamStatus.COMPLETED, null);
        eventPublisher.publishEvent(new DeviceTaskCompletedEvent(
                task.getId(), task.getTenantId(), task.getDeviceId(), task.getConnectionId(),
                task.getSessionId(), task.getSuperAgentId(), task.getThreadId(),
                task.getBusinessType(), task.getBusinessId(), text, task.getInputPayload()));
    }

    @Override
    @Transactional
    public void fail(Long connectionId, Long taskId, DeviceTaskFailDTO dto) {
        AgentDeviceTask task = requireTask(connectionId, taskId);
        if (isTerminal(task.getStatus())) {
            return;
        }

        boolean cancelled = ERROR_CODE_CANCELLED.equalsIgnoreCase(dto.getErrorCode());
        String status = cancelled ? DeviceTaskStatus.CANCELLED : DeviceTaskStatus.FAILED;
        String errorCode = dto.getErrorCode() == null || dto.getErrorCode().isBlank()
                ? (cancelled ? ERROR_CODE_CANCELLED : "DEVICE_TASK_FAILED")
                : dto.getErrorCode();
        String errorMessage = truncate(dto.getErrorMessage(), MAX_ERROR_CHARS);

        taskMapper.fail(taskId, connectionId, status, errorCode, errorMessage);
        taskDeliveryMapper.markFailed(taskId, truncate(errorCode + ": " + errorMessage, 500));
        publishStream(task, AgentStreamPhase.STATUS, "",
                cancelled ? AgentStreamStatus.CANCELLED : AgentStreamStatus.FAILED, errorMessage);
        eventPublisher.publishEvent(new DeviceTaskFailedEvent(
                task.getId(), task.getTenantId(), task.getDeviceId(), task.getConnectionId(),
                task.getSessionId(), task.getSuperAgentId(), task.getThreadId(),
                task.getBusinessType(), task.getBusinessId(), errorCode, errorMessage));
    }

    @Override
    public void cancel(Long connectionId, Long taskId) {
        DeviceTaskFailDTO dto = new DeviceTaskFailDTO();
        dto.setErrorCode(ERROR_CODE_CANCELLED);
        dto.setErrorMessage("cancelled by user");
        fail(connectionId, taskId, dto);
    }

    @Override
    public List<DeviceTaskVO> list(Long connectionId, List<String> statuses) {
        List<AgentDeviceTask> tasks = taskMapper.selectList(
                Wrappers.<AgentDeviceTask>lambdaQuery()
                        .eq(AgentDeviceTask::getConnectionId, connectionId)
                        .in(statuses != null && !statuses.isEmpty(),
                                AgentDeviceTask::getStatus, statuses)
                        .orderByDesc(AgentDeviceTask::getId)
                        .last("LIMIT 50"));
        return tasks.stream().map(this::toVO).toList();
    }

    private AgentDeviceTask requireTask(Long connectionId, Long taskId) {
        AgentDeviceTask task = taskMapper.selectOne(
                Wrappers.<AgentDeviceTask>lambdaQuery()
                        .eq(AgentDeviceTask::getId, taskId)
                        .eq(AgentDeviceTask::getConnectionId, connectionId)
                        .last("LIMIT 1"));
        if (task == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "task not found");
        }
        return task;
    }

    private AgentDeviceTask requireLease(Long connectionId, Long taskId, String leaseToken) {
        AgentDeviceTask task = requireTask(connectionId, taskId);
        requireLease(task, leaseToken);
        return task;
    }

    private void requireLease(AgentDeviceTask task, String leaseToken) {
        if (leaseToken == null || !Objects.equals(leaseToken, task.getLeaseToken())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "task lease mismatch");
        }
    }

    private DeviceTaskPayloadVO payload(AgentDeviceTask task) {
        if (task.getInputPayload() != null && !task.getInputPayload().isBlank()) {
            try {
                DeviceTaskPayloadVO parsed = JsonUtils.parse(
                        task.getInputPayload(), DeviceTaskPayloadVO.class);
                if (parsed != null) {
                    parsed.setTaskId(task.getId());
                    if (parsed.getSessionRef() == null) {
                        parsed.setSessionRef(task.getSessionRef());
                    }
                    return parsed;
                }
            } catch (Exception e) {
                log.warn("Device task payload parse failed: task={}, error={}",
                        task.getId(), e.getMessage());
            }
        }

        DeviceTaskPayloadVO vo = new DeviceTaskPayloadVO();
        vo.setTaskId(task.getId());
        vo.setAgentId(task.getSuperAgentId());
        vo.setSessionRef(task.getSessionRef());
        DeviceTaskPayloadVO.ThreadInfo thread = new DeviceTaskPayloadVO.ThreadInfo();
        thread.setId(task.getThreadId());
        vo.setThread(thread);
        vo.setMessages(List.of());
        DeviceTaskPayloadVO.Reply reply = new DeviceTaskPayloadVO.Reply();
        reply.setMaxChars(DEFAULT_REPLY_MAX_CHARS);
        reply.setFormat(OutboundFormat.TEXT);
        vo.setReply(reply);
        return vo;
    }

    private void upsertSession(AgentDeviceTask task, String sessionRef) {
        if (sessionRef == null || sessionRef.isBlank()) return;
        AgentDeviceSession session = sessionMapper.selectOne(
                Wrappers.<AgentDeviceSession>lambdaQuery()
                        .eq(AgentDeviceSession::getSuperAgentId, task.getSuperAgentId())
                        .eq(AgentDeviceSession::getThreadId, task.getThreadId())
                        .last("LIMIT 1"));
        if (session == null) {
            session = new AgentDeviceSession();
            session.setSuperAgentId(task.getSuperAgentId());
            session.setThreadId(task.getThreadId());
            session.setDeviceId(task.getDeviceId());
            session.setConnectionId(task.getConnectionId());
            session.setSessionId(task.getSessionId());
            session.setSessionRef(sessionRef);
            session.setLastSeq(task.getLastSeq());
            session.setStatus(DeviceSessionStatus.ACTIVE);
            sessionMapper.insert(session);
        } else {
            session.setDeviceId(task.getDeviceId());
            session.setConnectionId(task.getConnectionId());
            session.setSessionId(task.getSessionId());
            session.setSessionRef(sessionRef);
            session.setLastSeq(task.getLastSeq());
            sessionMapper.updateById(session);
        }
    }

    private void publishStream(AgentDeviceTask task, String phase, String delta,
                               String streamStatus, String errorMessage) {
        AgentStreamPort port = streamPortProvider.getIfAvailable();
        if (port == null) return;
        try {
            port.publish(new AgentStreamEvent(
                    task.getThreadId(),
                    null,
                    task.getId(),
                    task.getSuperAgentId(),
                    phase,
                    delta == null ? "" : delta,
                    streamStatus,
                    null,
                    null,
                    errorMessage,
                    task.getLastSeq(),
                    System.currentTimeMillis()));
        } catch (Exception e) {
            log.debug("Device task stream publish failed: task={}, error={}",
                    task.getId(), e.getMessage());
        }
    }

    private DeviceTaskVO toVO(AgentDeviceTask task) {
        DeviceTaskVO vo = new DeviceTaskVO();
        vo.setTaskId(task.getId());
        vo.setAgentId(task.getSuperAgentId());
        vo.setThreadId(task.getThreadId());
        vo.setStatus(task.getStatus());
        vo.setSessionRef(task.getSessionRef());
        vo.setErrorCode(task.getErrorCode());
        vo.setErrorMessage(task.getErrorMessage());
        vo.setCreatedAt(task.getCreatedAt());
        vo.setStartedAt(task.getStartedAt());
        vo.setFinishedAt(task.getFinishedAt());
        return vo;
    }

    private static boolean isTerminal(String status) {
        return DeviceTaskStatus.SUCCEEDED.equals(status)
                || DeviceTaskStatus.FAILED.equals(status)
                || DeviceTaskStatus.CANCELLED.equals(status)
                || DeviceTaskStatus.EXPIRED.equals(status);
    }

    private static String truncate(String value, int max) {
        if (value == null) return null;
        return value.length() <= max ? value : value.substring(0, max);
    }
}
