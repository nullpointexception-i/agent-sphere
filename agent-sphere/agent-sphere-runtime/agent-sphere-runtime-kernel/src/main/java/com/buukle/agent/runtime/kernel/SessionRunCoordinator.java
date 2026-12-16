package com.buukle.agent.runtime.kernel;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.event.SessionRunLoopExitedEvent;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.kernel.runner.SessionRunner;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBucket;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Session run coordinator (distributed):
 * - state machine (IDLE / RUNNING / RUNNING_WITH_PENDING) and owner lease live in Redis, so replicas are interchangeable;
 * - run execution is anchored to a single replica (owner), which renews the lease every 60s;
 * - the in-flight loop's transient state stays on the executing replica (decision A); input queue/cancel semantics survive and can be taken over.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SessionRunCoordinator {

    private static final long OWNER_RENEW_INTERVAL_SECONDS = 60;

    private final SessionInputManager inputManager;
    private final SessionRunner sessionRunner;
    private final RedissonClient redissonClient;
    private final AgentRuntimeProperties properties;
    private final ApplicationEventPublisher eventPublisher;

    private static final String REPLICA_ID = UUID.randomUUID().toString();
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final ScheduledExecutorService ownerRenewer = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "owner-lease-renewer");
        t.setDaemon(true);
        return t;
    });

    public void wake(Long sessionId, KernelContext ctx, Long runId) {
        if (ctx != null) {
            sessionRunner.registerContext(sessionId, ctx);
        }
        if (runId != null) {
            sessionRunner.setPendingRun(sessionId, runId);
        }
        wake(sessionId);
    }

    public void wake(Long sessionId) {
        RLock lock = lock(sessionId);
        lock.lock();
        try {
            String state = stateBucket(sessionId).get();
            if (state == null || State.IDLE.name().equals(state)) {
                stateBucket(sessionId).set(State.RUNNING.name());
                activeSessions().add(sessionId);
                setOwner(sessionId);
                submitRun(sessionId);
                return;
            }
            if (State.RUNNING.name().equals(state) && inputManager.hasPending(sessionId)) {
                stateBucket(sessionId).set(State.RUNNING_WITH_PENDING.name());
            }
        } finally {
            lock.unlock();
        }
    }

    private void submitRun(Long sessionId) {
        executor.submit(() -> {
            ScheduledFuture<?> renewal = ownerRenewer.scheduleAtFixedRate(
                    () -> setOwner(sessionId), OWNER_RENEW_INTERVAL_SECONDS,
                    OWNER_RENEW_INTERVAL_SECONDS, TimeUnit.SECONDS);
            try {
                sessionRunner.run(sessionId);
            } catch (Exception e) {
                log.error("Session runner failed for session {}", sessionId, e);
            } finally {
                renewal.cancel(true);
                RLock lock = lock(sessionId);
                lock.lock();
                try {
                    // Continue only when a real wake is waiting (the orchestrator registered a fresh
                    // KernelContext and the run pointer during/after this loop). Queued input alone must
                    // not restart the loop: background-result notifications are queued while a run is
                    // parked on wait/clarification, and a restart would create a new run with no tools,
                    // failing immediately with "Run context lost".
                    if (shouldResumeAfterExit(sessionId)) {
                        stateBucket(sessionId).set(State.RUNNING.name());
                        setOwner(sessionId);
                        submitRun(sessionId);
                    } else {
                        stateBucket(sessionId).set(State.IDLE.name());
                        activeSessions().remove(sessionId);
                        clearOwner(sessionId);
                        if (inputManager.hasPending(sessionId)) {
                            log.warn("Session {} exited with queued input but no pending wake; "
                                    + "leaving it for the next wake instead of starting a context-less run",
                                    sessionId);
                        }
                    }
                } finally {
                    lock.unlock();
                }
                // After the session lock is released, let the dispatcher pick up persisted
                // PENDING input once the session has no active run (interrupt / failed-run handoff).
                try {
                    eventPublisher.publishEvent(new SessionRunLoopExitedEvent(sessionId));
                } catch (Exception e) {
                    log.warn("Publish SessionRunLoopExitedEvent failed: sessionId={} error={}", sessionId, e.getMessage());
                }
            }
        });
    }

    /**
     * Whether the session loop must be restarted right after it exits.
     *
     * <p>Only a real wake counts: it writes the pending-run pointer (and a fresh kernel context).
     * A non-empty input queue is not enough — background-result notifications are queued while a run
     * is parked, and restarting for them would create a run without tools.
     */
    boolean shouldResumeAfterExit(Long sessionId) {
        return !sessionRunner.isSessionCancelled(sessionId)
                && sessionRunner.hasPendingRun(sessionId);
    }

    private void setOwner(Long sessionId) {
        RBucket<String> owner = redissonClient.getBucket(DistributedRuntimeConstants.sessionOwnerKey(sessionId));
        owner.set(REPLICA_ID);
        owner.expire(properties.getDistributed().getOwnerLease());
    }

    private void clearOwner(Long sessionId) {
        redissonClient.getBucket(DistributedRuntimeConstants.sessionOwnerKey(sessionId)).delete();
    }

    private org.redisson.api.RSet<Long> activeSessions() {
        return redissonClient.getSet(DistributedRuntimeConstants.KEY_ACTIVE_SESSIONS);
    }

    public static boolean isRunningState(String state) {
        return State.RUNNING.name().equals(state) || State.RUNNING_WITH_PENDING.name().equals(state);
    }

    private RBucket<String> stateBucket(Long sessionId) {
        return redissonClient.getBucket(DistributedRuntimeConstants.sessionStateKey(sessionId));
    }

    private RLock lock(Long sessionId) {
        return redissonClient.getLock(DistributedRuntimeConstants.sessionLockKey(sessionId));
    }

    enum State {
        IDLE, RUNNING, RUNNING_WITH_PENDING
    }
}
