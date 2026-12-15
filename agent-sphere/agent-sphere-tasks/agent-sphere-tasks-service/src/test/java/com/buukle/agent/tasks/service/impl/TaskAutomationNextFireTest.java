package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.TimeUtils;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class TaskAutomationNextFireTest {

    private final TaskAutomationNextFire nextFire = new TaskAutomationNextFire();

    @Test
    void previewReturnsNextThreeFireTimes() {
        LocalDateTime from = LocalDateTime.of(2026, 12, 15, 8, 0);
        List<LocalDateTime> times = nextFire.preview("0 0 9 * * *", "Asia/Shanghai", from, 3);
        assertEquals(3, times.size());
        assertEquals(LocalDateTime.of(2026, 12, 15, 9, 0), times.get(0));
        assertEquals(LocalDateTime.of(2026, 12, 16, 9, 0), times.get(1));
        assertEquals(LocalDateTime.of(2026, 12, 17, 9, 0), times.get(2));
    }

    @Test
    void timezoneIsAppliedToCron() {
        LocalDateTime from = LocalDateTime.of(2026, 12, 15, 8, 0);
        LocalDateTime next = nextFire.next("0 0 9 * * *", "UTC", from);
        int utcHour = next.atZone(TimeUtils.ZONE)
                .withZoneSameInstant(ZoneId.of("UTC")).getHour();
        assertEquals(9, utcHour);
    }

    @Test
    void invalidCronAndTimezoneAreRejected() {
        assertThrows(BizException.class, () -> nextFire.validateCron("not a cron", "Asia/Shanghai", 60));
        assertThrows(BizException.class, () -> nextFire.validateCron("0 0 9 * * *", "Bad/Zone", 60));
    }

    @Test
    void tooFrequentCronIsRejected() {
        assertThrows(BizException.class,
                () -> nextFire.validateCron("*/5 * * * * *", "Asia/Shanghai", 60));
        nextFire.validateCron("0 0 9 * * *", "Asia/Shanghai", 60);
    }

    @Test
    void endAtCutsOffNextFire() {
        LocalDateTime after = LocalDateTime.of(2026, 12, 15, 8, 0);
        assertNull(nextFire.nextBeforeEnd("0 0 9 * * *", "Asia/Shanghai", after,
                LocalDateTime.of(2026, 12, 15, 8, 30)));
        assertEquals(LocalDateTime.of(2026, 12, 15, 9, 0),
                nextFire.nextBeforeEnd("0 0 9 * * *", "Asia/Shanghai", after,
                        LocalDateTime.of(2026, 12, 15, 9, 0)));
    }

    @Test
    void blankTimezoneFallsBackToDefault() {
        assertEquals("Asia/Shanghai", nextFire.normalizeTimezone(null));
        assertEquals("Asia/Shanghai", nextFire.normalizeTimezone(" "));
    }
}
