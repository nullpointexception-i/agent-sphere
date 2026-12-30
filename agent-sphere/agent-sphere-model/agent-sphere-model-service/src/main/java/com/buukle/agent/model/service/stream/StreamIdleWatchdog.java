package com.buukle.agent.model.service.stream;

import java.time.Duration;
import java.util.Objects;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Fires a timeout callback only after the watched stream has been idle for the configured duration.
 *
 * <p>Callers report upstream activity through {@link #touch()}. A single scheduled check stays in flight;
 * when it wakes it compares the last activity timestamp, then either reschedules for the remaining idle
 * window or fires the timeout callback once. This keeps per-token overhead to one timestamp write.
 */
public final class StreamIdleWatchdog implements AutoCloseable {

    private static final long MIN_TIMEOUT_NANOS = 1L;

    private final ScheduledExecutorService scheduler;
    private final Runnable onTimeout;
    private final long timeoutNanos;
    private final AtomicLong lastActivityNanos = new AtomicLong();
    private final Object lock = new Object();

    private boolean closed;
    private ScheduledFuture<?> scheduled;

    public StreamIdleWatchdog(ScheduledExecutorService scheduler, Duration timeout, Runnable onTimeout) {
        this.scheduler = Objects.requireNonNull(scheduler, "scheduler");
        this.onTimeout = Objects.requireNonNull(onTimeout, "onTimeout");
        Objects.requireNonNull(timeout, "timeout");
        this.timeoutNanos = Math.max(MIN_TIMEOUT_NANOS, timeout.toNanos());
    }

    /** Starts the idle window; the deadline is measured from this call until the next {@link #touch()}. */
    public void start() {
        synchronized (lock) {
            if (closed) {
                return;
            }
            lastActivityNanos.set(System.nanoTime());
            scheduleLocked(timeoutNanos);
        }
    }

    /** Records stream activity, postponing the idle deadline. */
    public void touch() {
        lastActivityNanos.set(System.nanoTime());
    }

    @Override
    public void close() {
        synchronized (lock) {
            closed = true;
            if (scheduled != null) {
                scheduled.cancel(false);
                scheduled = null;
            }
        }
    }

    private void onScheduledCheck() {
        boolean fireTimeout = false;
        synchronized (lock) {
            scheduled = null;
            if (closed) {
                return;
            }
            long idleNanos = System.nanoTime() - lastActivityNanos.get();
            long remainingNanos = timeoutNanos - idleNanos;
            if (remainingNanos > 0) {
                scheduleLocked(remainingNanos);
            } else {
                closed = true;
                fireTimeout = true;
            }
        }
        if (fireTimeout) {
            onTimeout.run();
        }
    }

    private void scheduleLocked(long delayNanos) {
        scheduled = scheduler.schedule(this::onScheduledCheck, delayNanos, TimeUnit.NANOSECONDS);
    }
}
