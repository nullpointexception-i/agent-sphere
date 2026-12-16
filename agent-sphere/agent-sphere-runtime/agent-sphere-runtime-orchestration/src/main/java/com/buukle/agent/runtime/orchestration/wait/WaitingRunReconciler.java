package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.concurrent.TimeUnit;

/**
 * Suspension safety net:
 * <ul>
 *   <li>expired dispatch claims are released back to PARKED (or failed after retry cap);</li>
 *   <li>PARKED suspensions with a READY condition are re-dispatched if an event/timer was lost;</li>
 *   <li>runs stuck in CANCELLING after the runner died are force-finalized.</li>
 * </ul>
 */
@Slf4j
@Component
public class WaitingRunReconciler {

    private static final String LOCK_KEY = "scheduler:wait-reconcile";
    private static final Duration LOCK_LEASE = Duration.ofSeconds(30);
    private static final int BATCH_LIMIT = 50;

    private final RunSpi runSpi;
    private final RedissonClient redissonClient;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private RunSuspensionSpi runSuspensionSpi;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private WaitResumeDispatcher waitResumeDispatcher;

    public WaitingRunReconciler(RunSpi runSpi, RedissonClient redissonClient) {
        this.runSpi = runSpi;
        this.redissonClient = redissonClient;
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
}
