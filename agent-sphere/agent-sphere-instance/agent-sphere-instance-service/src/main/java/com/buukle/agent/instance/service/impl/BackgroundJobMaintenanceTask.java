package com.buukle.agent.instance.service.impl;

import com.buukle.agent.instance.spi.BackgroundJobSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/** Bounded, side-effect-free maintenance for overdue/orphaned background jobs. */
@Slf4j
@Component
@RequiredArgsConstructor
public class BackgroundJobMaintenanceTask {

    private static final String LOCK_KEY = "scheduler:background-job-sweep";
    private static final Duration LOCK_LEASE = Duration.ofSeconds(30);
    private static final int BATCH_LIMIT = 200;

    private final BackgroundJobSpi backgroundJobSpi;
    private final RedissonClient redissonClient;

    @Scheduled(fixedDelayString = "${buukle.agent.background-job.sweep-interval-ms:30000}")
    public void sweep() {
        boolean locked = false;
        try {
            locked = redissonClient.getLock(LOCK_KEY)
                    .tryLock(0, LOCK_LEASE.toMillis(), TimeUnit.MILLISECONDS);
            if (!locked) {
                return;
            }
            int changed = backgroundJobSpi.sweepExpired(BATCH_LIMIT);
            if (changed > 0) {
                log.info("Background job sweep settled {} job(s)", changed);
            }
        } catch (Exception e) {
            log.warn("Background job sweep failed: {}", e.getMessage());
        } finally {
            if (locked) {
                try {
                    if (redissonClient.getLock(LOCK_KEY).isHeldByCurrentThread()) {
                        redissonClient.getLock(LOCK_KEY).unlock();
                    }
                } catch (Exception ignored) {
                    // lock lease will expire
                }
            }
        }
    }
}
