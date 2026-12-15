package com.buukle.agent.tasks.service.impl;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.DelayQueue;
import java.util.concurrent.Delayed;
import java.util.concurrent.TimeUnit;

/** In-memory retry queue for automations blocked by an active session run (QUEUE policy). */
@Component
public class TaskAutomationDeferredQueue {

    private final DelayQueue<DeferredFire> queue = new DelayQueue<>();

    public void offer(TaskAutomationTimeWheel.Fire fire, long delayMs) {
        long safeDelay = Math.max(delayMs, 0L);
        queue.offer(new DeferredFire(fire, System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(safeDelay)));
    }

    public List<TaskAutomationTimeWheel.Fire> pollDue() {
        List<TaskAutomationTimeWheel.Fire> result = new ArrayList<>();
        DeferredFire item;
        while ((item = queue.poll()) != null) {
            result.add(item.fire());
        }
        return result;
    }

    private record DeferredFire(TaskAutomationTimeWheel.Fire fire, long deadlineNanos)
            implements Delayed {

        @Override
        public long getDelay(TimeUnit unit) {
            return unit.convert(deadlineNanos - System.nanoTime(), TimeUnit.NANOSECONDS);
        }

        @Override
        public int compareTo(Delayed other) {
            if (other instanceof DeferredFire that) {
                return Long.compare(deadlineNanos, that.deadlineNanos);
            }
            return Long.compare(getDelay(TimeUnit.NANOSECONDS),
                    other.getDelay(TimeUnit.NANOSECONDS));
        }
    }
}
