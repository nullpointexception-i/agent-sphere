package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.common.util.TimeUtils;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;

/**
 * Single-level 60-slot time wheel keyed by second-of-minute, mirroring XXL-JOB's ring buffer.
 * The database holds the long-term schedule; only the pre-read window is pushed here.
 */
public class TaskAutomationTimeWheel {

    public static final int TICKS_PER_WHEEL = 60;
    private static final long SECOND_MILLIS = 1000L;
    private static final ZoneId SERVER_ZONE = TimeUtils.ZONE;

    private final List<Queue<Fire>> buckets;

    public TaskAutomationTimeWheel() {
        this.buckets = new ArrayList<>(TICKS_PER_WHEEL);
        for (int i = 0; i < TICKS_PER_WHEEL; i++) {
            this.buckets.add(new ConcurrentLinkedQueue<>());
        }
    }

    /**
     * Adds a fire entry. A fire time at or before the current second is moved to the next second
     * bucket so it cannot miss the ring sweep that already drained the current bucket.
     */
    public void add(Fire fire, long nowMillis) {
        long fireMillis = fire.scheduledFireAt().atZone(SERVER_ZONE)
                .toInstant().toEpochMilli();
        long nextSecond = (nowMillis / SECOND_MILLIS + 1) * SECOND_MILLIS;
        if (fireMillis < nextSecond) {
            fireMillis = nextSecond;
        }
        int slot = (int) ((fireMillis / SECOND_MILLIS) % TICKS_PER_WHEEL);
        buckets.get(slot).add(fire);
    }

    public List<Fire> drain(int secondOfMinute) {
        int slot = Math.floorMod(secondOfMinute, TICKS_PER_WHEEL);
        Queue<Fire> bucket = buckets.get(slot);
        List<Fire> result = new ArrayList<>();
        Fire item;
        while ((item = bucket.poll()) != null) {
            result.add(item);
        }
        return result;
    }

    /** A scheduled trigger waiting in the wheel. */
    public record Fire(long automationId, LocalDateTime scheduledFireAt) {
    }
}
