package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Compensation path for suspension condition wake-up: fallback when in-memory timers are lost
 * (replica restart/deploy). It only transitions due conditions to READY and delegates claiming to
 * {@link WaitResumeDispatcher}, so it never races the run's park transition.
 */
@Slf4j
@Component
public class WaitWakeTask {

    private static final String WAKE_LOCK_KEY = "scheduler:pending-wait";
    private static final Duration LOCK_LEASE = Duration.ofSeconds(30);
    /** Allowed sweep lag: in-memory timers are the primary path, the cron is only a fallback, so a few seconds of jitter is tolerated. */
    private static final Duration OVERDUE_GRACE = Duration.ofSeconds(2);
    private static final int BATCH_LIMIT = 100;

    private final PendingWaitSpi pendingWaitSpi;
    private final RedissonClient redissonClient;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private WaitResumeDispatcher waitResumeDispatcher;

    public WaitWakeTask(PendingWaitSpi pendingWaitSpi,
                        RedissonClient redissonClient) {
        this.pendingWaitSpi = pendingWaitSpi;
        this.redissonClient = redissonClient;
    }

    @Scheduled(cron = "${buukle.agent.wait.wake-cron:*/10 * * * * ?}")
    public void sweepDueWaits() {
        // The scheduling thread may retain tenant context from another task; with a tenant set, DataPermission filters out this batch.
        PendingWaitWakeScheduler.clearInheritedContext();
        boolean locked = false;
        try {
            locked = redissonClient.getLock(WAKE_LOCK_KEY)
                    .tryLock(0, LOCK_LEASE.toMillis(), TimeUnit.MILLISECONDS);
            if (!locked) {
                return;
            }
            List<PendingWaitVO> due = pendingWaitSpi.listDue(OVERDUE_GRACE, BATCH_LIMIT);
            if (due.isEmpty()) {
                return;
            }
            log.info("Wait wake sweep: {} due record(s)", due.size());
            for (PendingWaitVO wait : due) {
                if (wait.getSuspensionId() == null) {
                    continue;
                }
                try {
                    String outcome = WaitConstants.KIND_JOB.equals(wait.getKind())
                            ? WaitConstants.OUTCOME_TIMED_OUT
                            : WaitConstants.OUTCOME_ELAPSED;
                    if (pendingWaitSpi.triggerReady(wait.getId(), outcome, null)
                            && waitResumeDispatcher != null) {
                        waitResumeDispatcher.dispatch(wait.getSuspensionId());
                    }
                } catch (Exception e) {
                    log.error("Failed to wake pending wait {}", wait.getId(), e);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.error("Wait wake sweep failed", e);
        } finally {
            if (locked) {
                try {
                    if (redissonClient.getLock(WAKE_LOCK_KEY).isHeldByCurrentThread()) {
                        redissonClient.getLock(WAKE_LOCK_KEY).unlock();
                    }
                } catch (Exception e) {
                    log.warn("Failed to release wait wake lock", e);
                }
            }
        }
    }
}
