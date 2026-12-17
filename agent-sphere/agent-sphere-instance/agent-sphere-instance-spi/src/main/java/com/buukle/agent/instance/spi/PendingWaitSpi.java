package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;

import java.time.Duration;
import java.util.List;

public interface PendingWaitSpi {

    /**
     * Write a suspend record and trigger the in-memory timer (the implementation publishes a local event internally).
     *
     * <p>The caller (ToolExecutor intercepting the wait tool) uses the return value for logging only:
     * whether the run is actually suspended is expressed by the tool result {@code {"status":"waiting"}}.
     *
     * @param waitMs actual wait in milliseconds; the implementation must clamp it to the [MIN, MAX] range
     * @return id of the new record
     */
    Long createPending(Long sessionId, Long runId, String callId, int waitMs);

    /** Same as {@link #createPending} with an explicit suspension join policy (ANY / ALL). */
    Long createPending(Long sessionId, Long runId, String callId, int waitMs, String joinPolicy);

    /**
     * Write a suspend-and-retry record for a transient LLM failure (kind=LLM_RETRY).
     *
     * <p>It shares the scheduler with {@link #createPending} (in-memory timer + cron compensation) but
     * has different wake semantics: a retry does not need to backfill the wait tool result and does
     * not append a synthetic "your wait is over" user message.
     *
     * @param attempt     which failure this is (starting at 1)
     * @param reason      error category code (provider_busy / connect_timeout / rate_limited / unknown_transient)
     * @param errorStatus upstream HTTP status code, may be null
     * @param lastError   raw error text (truncated before persisting)
     * @return id of the new record
     */
    Long createRetry(Long sessionId, Long runId, int attempt, java.time.LocalDateTime wakeAt,
                     String reason, Integer errorStatus, String lastError);

    /** Compensation sweep: fetch due suspension-backed conditions still WAITING (ascending by wake_at). */
    List<PendingWaitVO> listDue(Duration overdueBy, int limit);

    /** Fetch one wait record by id (the detail is read back after the CAS during wake-up). */
    PendingWaitVO getById(Long waitId);

    /** Cancel all open WAITING/READY/PENDING conditions under a run (set them to CANCELLED). */
    int cancelPendingByRunId(Long runId);

    /** Fetch still-PENDING suspend records under a run (for reconciliation; at most one). */
    List<PendingWaitVO> listPendingByRunId(Long runId);

    /** CAS a condition to READY; only rows bound to a suspension are eligible for the new dispatcher path. */
    boolean triggerReady(Long waitId, String outcome, String resultJson);

    /** READY conditions belonging to one suspension batch (used by the resume dispatcher). */
    List<PendingWaitVO> listReadyBySuspension(Long suspensionId);

    /** All conditions belonging to one suspension batch (used to close sibling tool results on resume). */
    List<PendingWaitVO> listBySuspension(Long suspensionId);

    Long createClarificationCondition(Long sessionId, Long runId, String callId, String clarificationId);

    Long createApprovalCondition(Long sessionId, Long runId, String approvalId);

    boolean triggerClarificationReady(Long suspensionId, String clarificationId, String response);

    boolean triggerApprovalReady(Long suspensionId, String approvalId, String outcome, String resultJson);
}