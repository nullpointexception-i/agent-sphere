package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.common.context.TenantScopeHolder;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.spi.PendingWaitCreatedEvent;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Primary wake path for suspension conditions: one in-memory timer per waiting condition.
 * When due it CASes the condition WAITING -> READY and lets the single dispatcher claim the batch.
 * The timer never resumes the run directly and never cancels a condition that is not parked yet.
 */
@Slf4j
@Component
public class PendingWaitWakeScheduler {

    private final PendingWaitSpi pendingWaitSpi;
    private final ConcurrentHashMap<Long, ScheduledFuture<?>> scheduled = new ConcurrentHashMap<>();
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private WaitResumeDispatcher waitResumeDispatcher;

    /** Daemon single-thread pool: all wake work is quick condition CAS + dispatcher dispatch. */
    private final ScheduledExecutorService executor =
            Executors.newSingleThreadScheduledExecutor(r -> {
                Thread t = new Thread(r, "pending-wait-wake");
                t.setDaemon(true);
                return t;
            });

    public PendingWaitWakeScheduler(PendingWaitSpi pendingWaitSpi) {
        this.pendingWaitSpi = pendingWaitSpi;
    }

    @EventListener
    public void onPendingWaitCreated(PendingWaitCreatedEvent event) {
        long delayMs = Math.max(0, Duration.between(Instant.now(), event.wakeAt()).toMillis());
        log.info("Scheduling wait wake: waitId={} runId={} delayMs={}",
                event.waitId(), event.runId(), delayMs);
        schedule(event.waitId(), delayMs);
    }

    void schedule(Long waitId, long delayMs) {
        cancel(waitId);
        ScheduledFuture<?> future = executor.schedule(
                () -> wake(waitId), delayMs, TimeUnit.MILLISECONDS);
        ScheduledFuture<?> prev = scheduled.put(waitId, future);
        if (prev != null) {
            prev.cancel(false);
        }
    }

    private void wake(Long waitId) {
        wakeNow(waitId);
    }

    /**
     * Mark the due condition READY and let the dispatcher claim it when the run is parked.
     * Returns true only when the condition transitioned to READY.
     */
    public boolean wakeNow(Long waitId) {
        clearInheritedContext();
        try {
            PendingWaitVO probe = pendingWaitSpi.getById(waitId);
            if (probe == null || probe.getSuspensionId() == null) {
                return false;
            }
            String outcome = WaitConstants.KIND_JOB.equals(probe.getKind())
                    ? WaitConstants.OUTCOME_TIMED_OUT : WaitConstants.OUTCOME_ELAPSED;
            if (!pendingWaitSpi.triggerReady(waitId, outcome, null)) {
                return false;
            }
            if (waitResumeDispatcher != null) {
                waitResumeDispatcher.dispatch(probe.getSuspensionId());
            }
            return true;
        } catch (Throwable t) {
            log.error("Failed to wake pending wait {}", waitId, t);
            if (t instanceof Error error) {
                throw error;
            }
            return false;
        } finally {
            cancel(waitId);
        }
    }

    /**
     * Clear tenant/identity inherited from the creating thread. A background thread should never carry request context; otherwise
     * {@code DataPermissionInterceptor} filters out this record using someone else's {@code created_by}.
     */
    public static void clearInheritedContext() {
        TenantUtil.stop();
        TenantScopeHolder.clear();
        AuthContext.clear();
    }

    private void cancel(Long waitId) {
        ScheduledFuture<?> prev = scheduled.remove(waitId);
        if (prev != null) {
            prev.cancel(false);
        }
    }

    /** Exposed for compensation tasks: trigger once manually (for immediate recovery after in-process timers are lost). */
    public void triggerNow(Long waitId) {
        cancel(waitId);
        schedule(waitId, 0);
    }
}
