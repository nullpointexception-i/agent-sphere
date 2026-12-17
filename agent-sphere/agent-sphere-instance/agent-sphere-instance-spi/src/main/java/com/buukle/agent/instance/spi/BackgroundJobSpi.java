package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;

import java.util.List;

/**
 * Background job lifecycle for callback-driven tools. The database is authoritative;
 * callers only receive a jobId and settle through a single CAS transition.
 */
public interface BackgroundJobSpi {

    BackgroundJobVO start(BackgroundJobStartCommand command);

    /**
     * Wait until the job reaches a terminal state or the timeout expires.
     * Used by synchronous callback-driven tools; the returned VO is always DB-authoritative.
     */
    BackgroundJobVO awaitTerminal(String jobId, long timeoutMillis);

    /** @return true when this call won the RUNNING -> terminal CAS. */
    boolean settle(BackgroundJobResult result);

    BackgroundJobVO cancel(String jobId, String operator);

    BackgroundJobVO get(String jobId);

    BackgroundJobVO getBySessionAndJobId(Long sessionId, String jobId);

    List<BackgroundJobVO> listRunningBySession(Long sessionId);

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
