package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.TimeUtils;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;

/** Cron parsing, timezone conversion and next-fire calculation for periodic automations. */
@Component
public class TaskAutomationNextFire {

    private static final ZoneId SERVER_ZONE = TimeUtils.ZONE;

    public String normalizeTimezone(String timezone) {
        if (!StringUtils.hasText(timezone)) {
            return TaskAutomationConstants.DEFAULT_TIMEZONE;
        }
        String trimmed = timezone.trim();
        if (trimmed.length() > TaskAutomationConstants.MAX_TIMEZONE_LENGTH) {
            throw invalid("timezone is too long");
        }
        try {
            return ZoneId.of(trimmed).getId();
        } catch (DateTimeException e) {
            throw invalid("Invalid timezone: " + trimmed);
        }
    }

    public void validateCron(String cron, String timezone, long minIntervalSeconds) {
        String normalizedZone = normalizeTimezone(timezone);
        CronExpression expression = parse(cron);
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime first = next(expression, normalizedZone, now);
        LocalDateTime second = next(expression, normalizedZone, first);
        if (first == null || second == null) {
            throw invalid("cron expression has no next fire time");
        }
        if (Duration.between(first, second).getSeconds() < minIntervalSeconds) {
            throw invalid("cron interval must be at least " + minIntervalSeconds + " seconds");
        }
    }

    public LocalDateTime next(String cron, String timezone, LocalDateTime after) {
        String normalizedZone = normalizeTimezone(timezone);
        CronExpression expression = parse(cron);
        return next(expression, normalizedZone, after);
    }

    /**
     * Computes the next fire time; returns null when the next occurrence is after {@code endAt}.
     */
    public LocalDateTime nextBeforeEnd(String cron, String timezone, LocalDateTime after,
                                       LocalDateTime endAt) {
        LocalDateTime next = next(cron, timezone, after);
        if (next != null && endAt != null && next.isAfter(endAt)) {
            return null;
        }
        return next;
    }

    public List<LocalDateTime> preview(String cron, String timezone, LocalDateTime from, int count) {
        String normalizedZone = normalizeTimezone(timezone);
        CronExpression expression = parse(cron);
        int safeCount = Math.max(1, Math.min(count, TaskAutomationConstants.MAX_PREVIEW_COUNT));
        List<LocalDateTime> result = new ArrayList<>(safeCount);
        LocalDateTime cursor = from;
        for (int i = 0; i < safeCount; i++) {
            LocalDateTime next = next(expression, normalizedZone, cursor);
            if (next == null) {
                break;
            }
            result.add(next);
            cursor = next;
        }
        return result;
    }

    /** Preview starting with an already persisted next fire time. */
    public List<LocalDateTime> previewFrom(String cron, String timezone, LocalDateTime first,
                                           int count) {
        int safeCount = Math.max(1, Math.min(count, TaskAutomationConstants.MAX_PREVIEW_COUNT));
        if (first == null) {
            return preview(cron, timezone, LocalDateTime.now(), safeCount);
        }
        List<LocalDateTime> result = new ArrayList<>(safeCount);
        result.add(first);
        if (safeCount > 1) {
            result.addAll(preview(cron, timezone, first, safeCount - 1));
        }
        return result;
    }

    private LocalDateTime next(CronExpression expression, String timezone, LocalDateTime after) {
        ZoneId zone = ZoneId.of(timezone);
        ZonedDateTime zonedAfter = after.atZone(SERVER_ZONE).withZoneSameInstant(zone);
        ZonedDateTime next = expression.next(zonedAfter);
        if (next == null) {
            return null;
        }
        return next.withZoneSameInstant(SERVER_ZONE).toLocalDateTime();
    }

    private CronExpression parse(String cron) {
        if (!StringUtils.hasText(cron)) {
            throw invalid("cron can't be blank");
        }
        try {
            return CronExpression.parse(cron.trim());
        } catch (IllegalArgumentException e) {
            throw invalid("Invalid cron expression: " + e.getMessage());
        }
    }

    private static BizException invalid(String message) {
        return new BizException(CommonErrorCode.PARAM_INVALID, message);
    }
}
