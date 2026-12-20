package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;

import java.util.List;

/**
 * Background job lifecycle for callback-driven tools. The database is authoritative;
 * callers only receive a jobId and settle through a single CAS transition.
 */
public interface BackgroundJobSpi {

    BackgroundJobVO start(BackgroundJobStartCommand command);

    /**
     * Wait until a synchronous job settles, is moved to background observation, or times out.
     * The expected outcome is always DB-authoritative.
     */
    SyncWaitOutcome awaitSyncOutcome(String jobId, long timeoutMillis);

    /** @return true when this call won the RUNNING -> terminal CAS. */
    boolean settle(BackgroundJobResult result);

    /** Convert one running foreground job (addressed by its tool-call record) to background observation. */
    BackgroundJobVO detachToBackground(Long sessionId, Long toolCallRecordId, String operator);

    /** Convert every running foreground job of the session to background observation. */
    List<BackgroundJobVO> detachAllForeground(Long sessionId, String operator);

    /**
     * Executor-initiated promotion of a running SYNC local-tool job to background observation.
     * Idempotent; does not echo a detach event back to the desktop.
     */
    BackgroundJobVO promoteToBackground(String jobId);

    /** Caller-initiated stop: terminal CANCELLED and one cancellation notification for BACKGROUND jobs. */
    BackgroundJobVO cancel(String jobId, String operator);

    /** Internal teardown stop: terminal CANCELLED without a model notification. */
    BackgroundJobVO cancelQuiet(String jobId, String operator);

    BackgroundJobVO get(String jobId);

    BackgroundJobVO getBySessionAndJobId(Long sessionId, String jobId);

    List<BackgroundJobVO> listRunningBySession(Long sessionId);

    /** Running foreground (SYNC) jobs of a session that can still be moved to background. */
    List<BackgroundJobVO> listRunningForegroundBySession(Long sessionId);

    /** Lazily settle jobs of one session whose owner replica is dead (no notification, INTERRUPTED). */
    void reconcileSession(Long sessionId);

    /** Bounded no-side-effect maintenance sweep: dead owners -> INTERRUPTED, overdue live jobs -> TIMED_OUT. */
    int sweepExpired(int limit);

    List<SessionNotificationVO> listPendingNotifications(Long sessionId, int limit);

    /** CAS PENDING -> DISPATCHED; returns null when another replica already claimed it. */
    SessionNotificationVO claimNotification(String notificationId);

    void markNotificationDelivered(String notificationId);

    void requeueNotification(String notificationId);
}
