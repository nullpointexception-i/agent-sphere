package com.buukle.agent.tasks.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * XXL-JOB style schedule center: a schedule thread pre-reads due automations into a 60-slot
 * time wheel, and a ring thread dispatches the entries due in the current second.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "hri-ai.tasks.automation", name = "enabled",
        havingValue = "true", matchIfMissing = true)
public class TaskAutomationScheduler implements SmartLifecycle {

    private final TaskAutomationSettings settings;
    private final TaskAutomationPreReader preReader;
    private final TaskAutomationTriggerHandler triggerHandler;
    private final TaskAutomationDeferredQueue deferredQueue;

    private final TaskAutomationTimeWheel timeWheel = new TaskAutomationTimeWheel();
    private final AtomicInteger threadSeq = new AtomicInteger();

    private volatile boolean running;
    private Thread scheduleThread;
    private Thread ringThread;
    private ThreadPoolExecutor triggerPool;

    @Override
    public void start() {
        if (running) {
            return;
        }
        running = true;
        triggerPool = new ThreadPoolExecutor(
                Math.max(1, settings.getTriggerPoolSize()),
                Math.max(1, settings.getTriggerPoolSize()),
                60L, TimeUnit.SECONDS,
                new LinkedBlockingQueue<>(Math.max(1, settings.getTriggerQueueSize())),
                namedFactory("task-automation-trigger-"),
                (runnable, executor) -> {
                    if (runnable instanceof TriggerTask task) {
                        triggerHandler.recordRejected(task.fire, "trigger pool is full");
                    } else {
                        log.warn("Task automation trigger rejected: {}", runnable);
                    }
                });
        scheduleThread = new Thread(this::scheduleLoop, "task-automation-schedule");
        scheduleThread.setDaemon(true);
        ringThread = new Thread(this::ringLoop, "task-automation-ring");
        ringThread.setDaemon(true);
        scheduleThread.start();
        ringThread.start();
        log.info("Task automation scheduler started: preReadMs={}, misfireGraceMs={}, pool={}",
                settings.getPreReadMs(), settings.getMisfireGraceMs(),
                settings.getTriggerPoolSize());
    }

    @Override
    public void stop() {
        running = false;
        if (scheduleThread != null) {
            scheduleThread.interrupt();
        }
        if (ringThread != null) {
            ringThread.interrupt();
        }
        if (triggerPool != null) {
            triggerPool.shutdownNow();
        }
    }

    @Override
    public void stop(Runnable callback) {
        stop();
        callback.run();
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    @Override
    public boolean isAutoStartup() {
        return true;
    }

    private void scheduleLoop() {
        while (running) {
            long begin = System.currentTimeMillis();
            try {
                LocalDateTime now = LocalDateTime.now();
                List<TaskAutomationTimeWheel.Fire> fires = preReader.preRead(now);
                if (!fires.isEmpty()) {
                    long nowMillis = System.currentTimeMillis();
                    for (TaskAutomationTimeWheel.Fire fire : fires) {
                        timeWheel.add(fire, nowMillis);
                    }
                }
            } catch (Exception e) {
                log.warn("Task automation schedule pre-read failed: {}", e.getMessage());
            }
            long cost = System.currentTimeMillis() - begin;
            long sleep = Math.max(0L, settings.getPreReadMs() - cost);
            if (sleep > 0) {
                try {
                    Thread.sleep(sleep);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }

    private void ringLoop() {
        int lastSecond = -1;
        while (running) {
            try {
                long now = System.currentTimeMillis();
                long sleep = 1000L - (now % 1000L);
                if (sleep <= 0) {
                    sleep = 1000L;
                }
                Thread.sleep(sleep);
                long tickMillis = System.currentTimeMillis();
                int nowSecond = (int) ((tickMillis / 1000L) % TaskAutomationTimeWheel.TICKS_PER_WHEEL);
                if (lastSecond < 0) {
                    lastSecond = (nowSecond + TaskAutomationTimeWheel.TICKS_PER_WHEEL - 1)
                            % TaskAutomationTimeWheel.TICKS_PER_WHEEL;
                }
                int steps = (nowSecond - lastSecond + TaskAutomationTimeWheel.TICKS_PER_WHEEL)
                        % TaskAutomationTimeWheel.TICKS_PER_WHEEL;
                if (steps == 0) {
                    steps = 1;
                }
                int cursor = lastSecond;
                for (int i = 0; i < steps; i++) {
                    cursor = (cursor + 1) % TaskAutomationTimeWheel.TICKS_PER_WHEEL;
                    dispatch(timeWheel.drain(cursor));
                }
                lastSecond = nowSecond;
                dispatch(deferredQueue.pollDue());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception e) {
                log.warn("Task automation ring tick failed: {}", e.getMessage());
            }
        }
    }

    private void dispatch(List<TaskAutomationTimeWheel.Fire> fires) {
        if (fires.isEmpty() || triggerPool == null) {
            return;
        }
        for (TaskAutomationTimeWheel.Fire fire : fires) {
            try {
                triggerPool.execute(new TriggerTask(fire));
            } catch (Exception e) {
                log.warn("Task automation trigger submit failed: automationId={}, error={}",
                        fire.automationId(), e.getMessage());
                triggerHandler.recordRejected(fire, "trigger submit failed: " + e.getMessage());
            }
        }
    }

    private ThreadFactory namedFactory(String prefix) {
        return runnable -> {
            Thread thread = new Thread(runnable, prefix + threadSeq.incrementAndGet());
            thread.setDaemon(true);
            return thread;
        };
    }

    private final class TriggerTask implements Runnable {
        private final TaskAutomationTimeWheel.Fire fire;

        private TriggerTask(TaskAutomationTimeWheel.Fire fire) {
            this.fire = fire;
        }

        @Override
        public void run() {
            triggerHandler.trigger(fire);
        }
    }
}
