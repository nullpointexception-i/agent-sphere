package com.buukle.agent.instance.service.impl;

import com.buukle.agent.instance.spi.SessionToolStateSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** Periodic purge of expired session tool activation rows; idempotent across replicas. */
@Slf4j
@Component
@RequiredArgsConstructor
public class SessionToolLoadCleanupTask {

    private final SessionToolStateSpi sessionToolStateSpi;

    @Scheduled(fixedDelayString = "${buukle.agent.tool-loading.cleanup-interval:PT1H}")
    public void cleanupExpired() {
        try {
            int removed = sessionToolStateSpi.cleanupExpired(LocalDateTime.now(), 1000);
            if (removed > 0) {
                log.info("Cleaned up {} expired session tool load rows", removed);
            }
        } catch (RuntimeException e) {
            log.warn("Session tool load cleanup failed: {}", e.getMessage());
        }
    }
}
