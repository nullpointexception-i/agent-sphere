package com.buukle.agent.runtime.orchestration.service;

import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/**
 * Recovers persisted active-run input after crashes / missed events:
 * - expires DISPATCHING claims back to PENDING (or FAILED after retries);
 * - dispatches PENDING input for idle sessions as fresh runs.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SessionInputReconciler {

    private static final int LEASE_SECONDS = 60;
    private static final int MAX_ATTEMPTS = 3;
    private static final int SESSION_BATCH = 50;

    private final SessionInputManager inputManager;
    private final ChatRuntimeService chatRuntimeService;

    @Scheduled(fixedDelayString = "${buukle.agent.input.reconcile-interval-ms:5000}")
    public void reconcile() {
        try {
            inputManager.recoverExpired(LocalDateTime.now().minusSeconds(LEASE_SECONDS), MAX_ATTEMPTS, 100);
        } catch (Exception e) {
            log.warn("Input claim recovery failed: {}", e.getMessage());
        }
        try {
            for (Long sessionId : inputManager.listSessionsWithPending(SESSION_BATCH)) {
                try {
                    chatRuntimeService.dispatchPendingInput(sessionId);
                } catch (Exception e) {
                    log.warn("Input dispatch reconcile failed: sessionId={} error={}", sessionId, e.getMessage());
                }
            }
        } catch (Exception e) {
            log.warn("Input dispatch scan failed: {}", e.getMessage());
        }
    }
}
