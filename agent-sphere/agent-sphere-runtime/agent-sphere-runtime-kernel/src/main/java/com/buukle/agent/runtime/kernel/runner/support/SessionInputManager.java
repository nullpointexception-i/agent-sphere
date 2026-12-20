package com.buukle.agent.runtime.kernel.runner.support;

import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.dtvo.dto.AdmitInputMessageDTO;
import com.buukle.agent.instance.dtvo.enums.InputMessageWithdrawResult;
import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import com.buukle.agent.instance.dtvo.vo.SessionInputMessageVO;
import com.buukle.agent.instance.spi.AgentInputMessageSpi;
import com.buukle.agent.runtime.kernel.port.vo.PreparedAttachment;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBucket;
import org.redisson.api.RList;
import org.redisson.api.RLock;
import org.redisson.api.RMapCache;
import org.redisson.api.RedissonClient;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Session input facade.
 *
 * <p>User input admitted while a run is active is stored in {@code agent_input_message} (database is the
 * single source of truth) and only referenced by id in memory. The transient steer slot remains for
 * synthetic resume input (wait/clarification/approval) and legacy queue entries are still readable for
 * rolling-upgrade compatibility.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SessionInputManager {

    private static final long CONSUMED_TTL_HOURS = 1;
    private static final String MERGED_INPUT_SEPARATOR = "\n\n";

    public enum WithdrawResult { WITHDRAWN, ALREADY_CONSUMED, NOT_FOUND }

    private final RedissonClient redissonClient;
    private final AgentInputMessageSpi inputMessageSpi;

    public void steer(Long sessionId, String text, Long modelRouteId, boolean isClarificationResume,
                      List<PreparedAttachment> attachments, String reasoningEffort) {
        InputMessage msg = new InputMessage(UUID.randomUUID().toString(), text, modelRouteId,
                System.currentTimeMillis(), isClarificationResume,
                attachments != null ? attachments : Collections.emptyList(),
                reasoningEffort);
        steerBucket(sessionId).set(msg);
        log.debug("Steer input set for session {}", sessionId);
    }

    /** Legacy/internal queue entry: persist through the durable inbox with source BACKGROUND (not rendered as a user bubble). */
    public String queue(Long sessionId, String text, Long modelRouteId, boolean isClarificationResume,
                        List<PreparedAttachment> attachments, String reasoningEffort) {
        AdmitInputMessageDTO dto = new AdmitInputMessageDTO();
        dto.setSessionId(sessionId);
        dto.setAnchorRunId(null);
        dto.setSource(com.buukle.agent.instance.dtvo.enums.InputMessageSource.BACKGROUND.name());
        dto.setMode(com.buukle.agent.common.constant.ActiveInputMode.APPEND.name());
        dto.setText(text != null ? text : "");
        dto.setAttachments(toRunAttachments(attachments));
        dto.setModelRouteId(modelRouteId);
        dto.setReasoningEffort(reasoningEffort);
        SessionInputMessageVO vo = inputMessageSpi.admit(dto);
        log.debug("Persisted queued input for session {} messageId={}", sessionId, vo.getMessageId());
        return vo.getMessageId();
    }

    public SessionInputMessageVO admitUserInput(AdmitInputMessageDTO dto) {
        return inputMessageSpi.admit(dto);
    }

    public List<SessionInputMessageVO> listPersistedPending(Long sessionId) {
        return inputMessageSpi.listPending(sessionId);
    }

    public InputMessageWithdrawResult withdrawPersisted(Long sessionId, String messageId) {
        return inputMessageSpi.withdraw(sessionId, messageId);
    }

    public int cancelPending(Long sessionId, String reason, String excludeMessageId) {
        return inputMessageSpi.cancelPending(sessionId, reason, excludeMessageId);
    }

    public SessionInputMessageVO claimNextPending(Long sessionId) {
        return inputMessageSpi.claimNextPending(sessionId);
    }

    public void markConsumed(String messageId, Long runId, Long boundary) {
        inputMessageSpi.markConsumed(messageId, runId, boundary);
    }

    public void markFailed(String messageId, String error) {
        inputMessageSpi.markFailed(messageId, error);
    }

    public boolean hasAnyPending(Long sessionId) {
        return inputMessageSpi.hasPending(sessionId);
    }

    public List<Long> listSessionsWithPending(int limit) {
        return inputMessageSpi.listSessionsWithPending(limit);
    }

    public void recoverExpired(LocalDateTime before, int maxAttempts, int limit) {
        inputMessageSpi.recoverExpired(before, maxAttempts, limit);
    }

    public InputMessage promoteInput(Long sessionId) {
        RLock lock = queueLock(sessionId);
        lock.lock();
        try {
            InputMessage steer = steerBucket(sessionId).getAndDelete();
            SessionInputMessageVO persisted = inputMessageSpi.claimNextAppendPending(sessionId);
            if (steer != null && persisted != null) {
                // A transient wait/clarification resume must not starve durable inbox items
                // (background results or appended user guidance). Deliver both in this turn.
                return mergeSteerWithPersisted(steer, fromPersisted(persisted));
            }
            if (steer != null) {
                markTransientConsumed(sessionId, steer);
                return steer;
            }
            if (persisted != null) {
                return fromPersisted(persisted);
            }
            RList<InputMessage> queue = queueList(sessionId);
            if (queue.isEmpty()) {
                return null;
            }
            InputMessage msg = queue.remove(0);
            markTransientConsumed(sessionId, msg);
            return msg;
        } finally {
            lock.unlock();
        }
    }

    private void markTransientConsumed(Long sessionId, InputMessage msg) {
        if (msg != null && msg.queueId() != null && !msg.queueId().isBlank()) {
            consumedMap(sessionId).put(msg.queueId(), "CONSUMED",
                    CONSUMED_TTL_HOURS, TimeUnit.HOURS);
        }
    }

    private static InputMessage mergeSteerWithPersisted(InputMessage steer, InputMessage persisted) {
        String steerText = steer.text() != null ? steer.text() : "";
        String persistedText = persisted.text() != null ? persisted.text() : "";
        String mergedText;
        if (steerText.isBlank()) {
            mergedText = persistedText;
        } else if (persistedText.isBlank()) {
            mergedText = steerText;
        } else {
            mergedText = steerText + MERGED_INPUT_SEPARATOR + persistedText;
        }
        return new InputMessage(
                persisted.queueId(),
                mergedText,
                persisted.modelRouteId() != null ? persisted.modelRouteId() : steer.modelRouteId(),
                persisted.timestamp(),
                steer.isClarificationResume() || persisted.isClarificationResume(),
                persisted.attachments(),
                persisted.reasoningEffort() != null ? persisted.reasoningEffort() : steer.reasoningEffort(),
                persisted.source());
    }

    /**
     * Puts an already promoted message back at the head of the queue.
     *
     * <p>Persisted rows go back to PENDING (same enqueued_seq, so ordering is preserved); transient
     * messages are put back in the in-memory legacy list.
     */
    public void requeue(Long sessionId, InputMessage msg) {
        if (msg == null) {
            return;
        }
        boolean persisted = msg.queueId() != null && inputMessageSpi.requeue(msg.queueId());
        if (persisted) {
            return;
        }
        RLock lock = queueLock(sessionId);
        lock.lock();
        try {
            if (msg.queueId() != null && !msg.queueId().isBlank()) {
                consumedMap(sessionId).remove(msg.queueId());
            }
            queueList(sessionId).add(0, msg);
            log.warn("Requeued transient input for session {} queueId={}", sessionId, msg.queueId());
        } finally {
            lock.unlock();
        }
    }

    public WithdrawResult withdraw(Long sessionId, String queueId) {
        if (queueId == null || queueId.isBlank()) return WithdrawResult.NOT_FOUND;
        InputMessageWithdrawResult persisted = inputMessageSpi.withdraw(sessionId, queueId);
        if (persisted != InputMessageWithdrawResult.NOT_FOUND) {
            return WithdrawResult.valueOf(persisted.name());
        }
        RLock lock = queueLock(sessionId);
        lock.lock();
        try {
            RList<InputMessage> queue = queueList(sessionId);
            for (int i = 0; i < queue.size(); i++) {
                InputMessage item = queue.get(i);
                if (item.queueId() != null && queueId.equals(item.queueId())) {
                    queue.remove(i);
                    return WithdrawResult.WITHDRAWN;
                }
            }
            if (consumedMap(sessionId).containsKey(queueId)) {
                return WithdrawResult.ALREADY_CONSUMED;
            }
            return WithdrawResult.NOT_FOUND;
        } finally {
            lock.unlock();
        }
    }

    public List<InputMessage> listPending(Long sessionId) {
        List<InputMessage> out = new java.util.ArrayList<>();
        for (SessionInputMessageVO vo : inputMessageSpi.listPending(sessionId)) {
            out.add(fromPersisted(vo));
        }
        for (InputMessage legacy : queueList(sessionId).readAll()) {
            out.add(legacy);
        }
        return List.copyOf(out);
    }

    public boolean hasPending(Long sessionId) {
        if (steerBucket(sessionId).get() != null) {
            return true;
        }
        if (inputMessageSpi.hasPendingAppend(sessionId)) {
            return true;
        }
        return !queueList(sessionId).isEmpty();
    }

    /** Clears only transient input; durable inbox messages are never dropped by run cleanup. */
    public void clear(Long sessionId) {
        steerBucket(sessionId).delete();
        queueList(sessionId).delete();
    }

    private RBucket<InputMessage> steerBucket(Long sessionId) {
        return redissonClient.getBucket(DistributedRuntimeConstants.sessionSteerKey(sessionId));
    }

    private RList<InputMessage> queueList(Long sessionId) {
        return redissonClient.getList(DistributedRuntimeConstants.sessionQueueKey(sessionId));
    }

    private RLock queueLock(Long sessionId) {
        return redissonClient.getLock(DistributedRuntimeConstants.sessionQueueLockKey(sessionId));
    }

    private RMapCache<String, String> consumedMap(Long sessionId) {
        return redissonClient.getMapCache(DistributedRuntimeConstants.sessionQueueConsumedKey(sessionId));
    }

    private static InputMessage fromPersisted(SessionInputMessageVO vo) {
        List<PreparedAttachment> attachments = new java.util.ArrayList<>();
        if (vo.getAttachments() != null) {
            for (RunAttachment a : vo.getAttachments()) {
                attachments.add(new PreparedAttachment(a.fileKey(), a.contentType()));
            }
        }
        long timestamp = System.currentTimeMillis();
        return new InputMessage(vo.getMessageId(), vo.getText(), vo.getModelRouteId(), timestamp,
                false, attachments, vo.getReasoningEffort(), vo.getSource());
    }

    private static List<RunAttachment> toRunAttachments(List<PreparedAttachment> attachments) {
        if (attachments == null || attachments.isEmpty()) {
            return List.of();
        }
        return attachments.stream()
                .map(a -> new RunAttachment(a.fileKey(), a.contentType()))
                .toList();
    }

    public record InputMessage(String queueId, String text, Long modelRouteId, long timestamp,
                               boolean isClarificationResume,
                               List<PreparedAttachment> attachments,
                               /** Reasoning effort the user selected for this message; empty means a dynamic default based on the output budget. */
                               String reasoningEffort,
                               /** Origin of the input when persisted (USER / BACKGROUND); null for transient input. */
                               String source) {
        public InputMessage {
            attachments = attachments != null ? attachments : Collections.emptyList();
        }

        public InputMessage(String queueId, String text, Long modelRouteId, long timestamp,
                            boolean isClarificationResume,
                            List<PreparedAttachment> attachments,
                            String reasoningEffort) {
            this(queueId, text, modelRouteId, timestamp, isClarificationResume,
                    attachments, reasoningEffort, null);
        }

        public InputMessage(String text, Long modelRouteId, long timestamp,
                            boolean isClarificationResume,
                            List<PreparedAttachment> attachments) {
            this(UUID.randomUUID().toString(), text, modelRouteId, timestamp,
                    isClarificationResume, attachments, null, null);
        }
    }
}
