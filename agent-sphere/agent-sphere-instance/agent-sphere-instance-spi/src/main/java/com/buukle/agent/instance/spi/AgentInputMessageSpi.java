package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.AdmitInputMessageDTO;
import com.buukle.agent.instance.dtvo.enums.InputMessageWithdrawResult;
import com.buukle.agent.instance.dtvo.vo.SessionInputMessageVO;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Durable active-run input inbox.
 *
 * <p>The database is the single source of truth for pending input; there is no payload copy in Redis.
 * State transitions are conditional updates so duplicate dispatches/reconciles are idempotent.
 */
public interface AgentInputMessageSpi {

    /** Persist a pending input (idempotent by messageId) and create its Timeline row when it is user-visible. */
    SessionInputMessageVO admit(AdmitInputMessageDTO dto);

    /** Pending messages (oldest first) for session queries and getState.pendingQueue. */
    List<SessionInputMessageVO> listPending(Long sessionId);

    /** Claim the oldest PENDING APPEND/background input for a running executor's boundary. */
    SessionInputMessageVO claimNextAppendPending(Long sessionId);

    /** Claim the oldest PENDING input of any mode when the session is idle (dispatcher / recovery). */
    SessionInputMessageVO claimNextPending(Long sessionId);

    /** CAS DISPATCHING -> CONSUMED and update the Timeline row in place. */
    void markConsumed(String messageId, Long runId, Long consumedBoundary);

    /** CAS DISPATCHING -> PENDING after the runner could not continue (for example missing KernelContext). */
    boolean requeue(String messageId);

    /** CAS PENDING -> WITHDRAWN; PENDING only. */
    InputMessageWithdrawResult withdraw(Long sessionId, String messageId);

    /** Cancel all PENDING messages of the session (optionally excluding one messageId). */
    int cancelPending(Long sessionId, String reason, String excludeMessageId);

    /** CAS DISPATCHING/PENDING -> FAILED with a reason. */
    void markFailed(String messageId, String error);

    /** Whether the session has PENDING APPEND/background input that a running executor should consume. */
    boolean hasPendingAppend(Long sessionId);

    /** Whether the session has any PENDING input. */
    boolean hasPending(Long sessionId);

    /** CONSUMED APPEND messages for history reconstruction. */
    List<SessionInputMessageVO> listConsumedByRunId(Long runId);

    /** Sessions that currently have PENDING input, oldest-updated first. */
    List<Long> listSessionsWithPending(int limit);

    /** Recover DISPATCHING rows whose claim lease expired: requeue below maxAttempts, otherwise mark FAILED. */
    void recoverExpired(LocalDateTime before, int maxAttempts, int limit);

    SessionInputMessageVO getByMessageId(String messageId);
}
