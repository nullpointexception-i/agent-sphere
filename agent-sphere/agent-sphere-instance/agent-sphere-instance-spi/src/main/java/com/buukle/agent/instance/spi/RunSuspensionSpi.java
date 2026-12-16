package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;

import java.time.LocalDateTime;
import java.util.List;

/** Durable run suspension batch and resume-dispatch lease. */
public interface RunSuspensionSpi {
    RunSuspensionVO getById(Long id);

    RunSuspensionVO findOpenByRunId(Long runId);

    /** Creates (or reuses) the PREPARING batch for a run before its suspension tool executes. */
    Long getOrCreatePreparing(Long sessionId, Long runId, String kind, String resumeAction, Integer loopNo);

    /** Creates (or reuses) the PREPARING batch and applies/upgrades its multi-condition join policy. */
    Long getOrCreatePreparing(Long sessionId, Long runId, String kind, String resumeAction,
                              Integer loopNo, String joinPolicy);

    /** Commits run PARKED + suspension PREPARING->PARKED atomically; returns suspension id or null. */
    Long markParked(Long sessionId, Long runId, int loopNo, String projectedStatus);

    /** CAS suspension PARKED->CLAIMED and run PARKED->RESUMING; returns claim with fence or null. */
    RunSuspensionVO claimForDispatch(Long suspensionId, String owner, long leaseMillis);

    /** Finalizes a claimed resume after the runtime has actually assembled the resumed turn. */
    boolean markApplied(Long suspensionId, Long fence);

    /** Extends the lease of a still-claimed suspension (long resume assembly such as approved tool calls). */
    boolean renewClaim(Long suspensionId, long leaseMillis);

    /** Releases a failed claim back to PARKED (or fails it after retry cap). */
    boolean releaseClaim(Long suspensionId, String error);

    /** Cancels any open suspension and its conditions when a run is stopped/terminated. */
    boolean cancelOpenForRun(Long runId, String reason);

    List<RunSuspensionVO> listDispatchable(int limit);

    List<RunSuspensionVO> listExpiredClaims(LocalDateTime now, int limit);
}
