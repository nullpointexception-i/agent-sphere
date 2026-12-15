package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.common.util.TimeUtils;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TaskAutomationTimeWheelTest {

    @Test
    void futureFireLandsInItsSecondBucket() {
        TaskAutomationTimeWheel wheel = new TaskAutomationTimeWheel();
        LocalDateTime now = LocalDateTime.of(2026, 1, 1, 10, 0, 0);
        LocalDateTime fireAt = LocalDateTime.of(2026, 1, 1, 10, 0, 5);
        long nowMillis = toMillis(now);
        wheel.add(new TaskAutomationTimeWheel.Fire(1L, fireAt), nowMillis);

        List<TaskAutomationTimeWheel.Fire> due = wheel.drain(5);
        assertEquals(1, due.size());
        assertEquals(1L, due.get(0).automationId());
        assertEquals(fireAt, due.get(0).scheduledFireAt());
    }

    @Test
    void pastFireMovesToNextSecondBucket() {
        TaskAutomationTimeWheel wheel = new TaskAutomationTimeWheel();
        LocalDateTime now = LocalDateTime.of(2026, 1, 1, 10, 0, 2);
        LocalDateTime fireAt = LocalDateTime.of(2026, 1, 1, 10, 0, 1);
        wheel.add(new TaskAutomationTimeWheel.Fire(2L, fireAt), toMillis(now));

        assertTrue(wheel.drain(2).isEmpty());
        List<TaskAutomationTimeWheel.Fire> due = wheel.drain(3);
        assertEquals(1, due.size());
        assertEquals(2L, due.get(0).automationId());
    }

    @Test
    void drainRemovesEntries() {
        TaskAutomationTimeWheel wheel = new TaskAutomationTimeWheel();
        LocalDateTime now = LocalDateTime.of(2026, 1, 1, 10, 0, 0);
        LocalDateTime fireAt = LocalDateTime.of(2026, 1, 1, 10, 0, 5);
        wheel.add(new TaskAutomationTimeWheel.Fire(3L, fireAt), toMillis(now));

        assertEquals(1, wheel.drain(5).size());
        assertTrue(wheel.drain(5).isEmpty());
    }

    private static long toMillis(LocalDateTime value) {
        return value.atZone(TimeUtils.ZONE).toInstant().toEpochMilli();
    }
}
