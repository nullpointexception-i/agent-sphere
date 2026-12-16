package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * "Stuck in WAITING" reconciliation task (safety net).
 *
 * <p>Wake paths always "CAS to RESUMED first, then resume"; any silent failure (resume throws, event lost,
 * replica restart losing in-memory timers, cron failing as well) can leave a run in WAITING forever. This task periodically scans
 * for runs "still WAITING past the timeout with no PENDING wait record left" and pushes each one once more; on failure it emits a terminal event,
 * guaranteeing a run never stays stuck "running" forever.
 */
@Slf4j
@Component
public class WaitingRunReconciler {

    private static final String LOCK_KEY = "scheduler:wait-reconcile";
    private static final Duration LOCK_LEASE = Duration.ofSeconds(30);
    private static final int BATCH_LIMIT = 50;

    private final RunSpi runSpi;
    private final PendingWaitSpi pendingWaitSpi;
    private final ChatRuntimeService chatRuntimeService;
    private final RedissonClient redissonClient;
    private final boolean autoRecoverOnRestart;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private RunSuspensionSpi runSuspensionSpi;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private WaitResumeDispatcher waitResumeDispatcher;

    /** "Stuck" threshold: greater than MAX_WAIT_MS (10min), so a legitimately long wait is not rescued prematurely. */
    @Value("${buukle.agent.wait.reconcile-stale-minutes:11}")
    private long staleMinutes;

    public WaitingRunReconciler(RunSpi runSpi, PendingWaitSpi pendingWaitSpi,
                                ChatRuntimeService chatRuntimeService, RedissonClient redissonClient,
                                @Value("${buukle.agent.background-job.auto-recover-on-restart:false}")
                                boolean autoRecoverOnRestart) {
        this.runSpi = runSpi;
        this.pendingWaitSpi = pendingWaitSpi;
        this.chatRuntimeService = chatRuntimeService;
        this.redissonClient = redissonClient;
        this.autoRecoverOnRestart = autoRecoverOnRestart;
    }

    @Scheduled(fixedDelayString = "${buukle.agent.wait.reconcile-interval:PT30S}")
    public void reconcile() {
        // Reconciliation is a background action: clear tenant context possibly left on the scheduling thread, otherwise findStaleByStatus gets filtered by created_by.
        PendingWaitWakeScheduler.clearInheritedContext();
        boolean locked = false;
        try {
            locked = redissonClient.getLock(LOCK_KEY).tryLock(0, LOCK_LEASE.toMillis(), TimeUnit.MILLISECONDS);
            if (!locked) {
                return;
            }
            recoverSuspensions();
            try {
                int forced = runSpi.finalizeStaleCancelling(LocalDateTime.now().minusSeconds(60));
                if (forced > 0) {
                    log.warn("Force-finalized {} stale CANCELLING run(s)", forced);
                }
            } catch (Exception e) {
                log.warn("Stale CANCELLING reconcile failed: {}", e.getMessage());
            }
            LocalDateTime cutoff = LocalDateTime.now().minusMinutes(Math.max(1, staleMinutes));
            List<RunVO> stale = runSpi.findStaleByStatus(RunStatus.WAITING.name(), cutoff, BATCH_LIMIT);
            if (stale.isEmpty()) {
                return;
            }
            log.warn("Waiting-run reconcile: {} stale WAITING run(s)", stale.size());
            for (RunVO run : stale) {
                try {
                    if (runSuspensionSpi != null && runSuspensionSpi.findOpenByRunId(run.getId()) != null) {
                        continue; // v2 suspension state machine / dispatcher owns this run
                    }
                    List<PendingWaitVO> pending = pendingWaitSpi.listPendingByRunId(run.getId());
                    if (!pending.isEmpty()) {
                        continue; // pending wake-ups remain -> the normal path will handle them
                    }
                    rescue(run);
                } catch (Exception e) {
                    log.error("Reconcile failed for run {}", run.getId(), e);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.error("Waiting-run reconcile sweep failed", e);
        } finally {
            if (locked) {
                try {
                    if (redissonClient.getLock(LOCK_KEY).isHeldByCurrentThread()) {
                        redissonClient.getLock(LOCK_KEY).unlock();
                    }
                } catch (Exception e) {
                    log.warn("Failed to release reconcile lock", e);
                }
            }
        }
    }

    /** The record was consumed but the run did not resume → default settle FAILED; opt-in resume only. */
    /** Lease-expired claims are released back to PARKED; PARKED batches with a READY condition are re-dispatched. */
    private void recoverSuspensions() {
        if (runSuspensionSpi == null) {
            return;
        }
        try {
            for (var expired : runSuspensionSpi.listExpiredClaims(LocalDateTime.now(), BATCH_LIMIT)) {
                runSuspensionSpi.releaseClaim(expired.getId(), "dispatch lease expired");
            }
            if (waitResumeDispatcher != null) {
                for (var parked : runSuspensionSpi.listDispatchable(BATCH_LIMIT)) {
                    waitResumeDispatcher.dispatch(parked.getId());
                }
            }
        } catch (Exception e) {
            log.warn("Suspension recovery sweep failed: {}", e.getMessage());
        }
    }

    private void rescue(RunVO run) {
        if (!autoRecoverOnRestart) {
            chatRuntimeService.failStuckWait(run.getSessionId(), run.getId(),
                    "service restarted; automatic recovery is disabled");
            return;
        }
        PendingWaitVO synthetic = new PendingWaitVO();
        synthetic.setSessionId(run.getSessionId());
        synthetic.setRunId(run.getId());
        synthetic.setWaitMs(0);
        synthetic.setStatus(RunStatus.WAITING.name());
        // Keep the original suspension kind: LLM_RETRY must not take wait's synthetic-message resume path
        synthetic.setKind(run.getWaitKind());
        ChatRuntimeService.ResumeOutcome outcome = chatRuntimeService.resumeFromWait(synthetic);
        if (outcome != ChatRuntimeService.ResumeOutcome.RESUMED) {
            chatRuntimeService.failStuckWait(run.getSessionId(), run.getId(), "reconcile rescue: " + outcome);
        } else {
            log.info("Reconciled stuck WAITING run {}", run.getId());
        }
    }
}