package com.buukle.agent.tasks.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * XXL-JOB style schedule pre-read: under a DB lock, reads automations due within the pre-read
 * window, advances {@code next_fire_at} and returns entries to push into the time wheel.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TaskAutomationPreReader {

    private final AgentTaskAutomationMapper automationMapper;
    private final AgentTaskAutomationLogMapper logMapper;
    private final TaskAutomationSettings settings;
    private final TaskAutomationNextFire nextFire;

    @Transactional
    public List<TaskAutomationTimeWheel.Fire> preRead(LocalDateTime now) {
        Boolean locked = automationMapper.tryAcquireScheduleLock();
        if (!Boolean.TRUE.equals(locked)) {
            return List.of();
        }
        int batchSize = Math.max(1, settings.getBatchSize());
        LocalDateTime windowEnd = now.plus(Duration.ofMillis(settings.getPreReadMs()));
        List<AgentTaskAutomation> due = automationMapper.selectList(
                new LambdaQueryWrapper<AgentTaskAutomation>()
                        .eq(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_ACTIVE)
                        .isNotNull(AgentTaskAutomation::getNextFireAt)
                        .le(AgentTaskAutomation::getNextFireAt, windowEnd)
                        .orderByAsc(AgentTaskAutomation::getNextFireAt)
                        .last("LIMIT " + batchSize));
        List<TaskAutomationTimeWheel.Fire> fires = new ArrayList<>();
        for (AgentTaskAutomation automation : due) {
            if (automation.getNextFireAt() == null) {
                continue;
            }
            try {
                handleDue(automation, now, fires);
            } catch (Exception e) {
                log.warn("Automation pre-read failed: automationId={}, error={}",
                        automation.getId(), e.getMessage());
            }
        }
        return fires;
    }

    private void handleDue(AgentTaskAutomation automation, LocalDateTime now,
                           List<TaskAutomationTimeWheel.Fire> fires) {
        LocalDateTime scheduled = automation.getNextFireAt();
        int fireCount = automation.getFireCount() == null ? 0 : automation.getFireCount();
        if ((automation.getMaxRuns() != null && fireCount >= automation.getMaxRuns())
                || (automation.getEndAt() != null && scheduled.isAfter(automation.getEndAt()))) {
            complete(automation, scheduled, now);
            return;
        }
        boolean misfire = now.isAfter(scheduled.plus(Duration.ofMillis(settings.getMisfireGraceMs())));
        if (misfire) {
            handleMisfire(automation, scheduled, now, fireCount, fires);
            return;
        }
        LocalDateTime next = nextFire.nextBeforeEnd(
                automation.getCron(), automation.getTimezone(), scheduled, automation.getEndAt());
        if (!advance(automation, scheduled, next, fireCount + 1, now, false)) {
            return;
        }
        fires.add(new TaskAutomationTimeWheel.Fire(automation.getId(), scheduled));
    }

    private void handleMisfire(AgentTaskAutomation automation, LocalDateTime scheduled,
                               LocalDateTime now, int fireCount,
                               List<TaskAutomationTimeWheel.Fire> fires) {
        LocalDateTime next = nextFire.nextBeforeEnd(
                automation.getCron(), automation.getTimezone(), now, automation.getEndAt());
        if (TaskAutomationConstants.MISFIRE_FIRE_ONCE.equals(automation.getMisfirePolicy())) {
            if (advance(automation, scheduled, next, fireCount + 1, now, false)) {
                fires.add(new TaskAutomationTimeWheel.Fire(automation.getId(), scheduled));
            }
            return;
        }
        if (advance(automation, scheduled, next, fireCount, now, true)) {
            insertLog(automation, scheduled, now, TaskAutomationConstants.LOG_SKIPPED,
                    "misfire skipped");
        }
    }

    private boolean advance(AgentTaskAutomation automation, LocalDateTime expectedNextFire,
                            LocalDateTime nextFireAt, int fireCount, LocalDateTime now,
                            boolean completeWhenNoNext) {
        LambdaUpdateWrapper<AgentTaskAutomation> update = new LambdaUpdateWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getId, automation.getId())
                .eq(AgentTaskAutomation::getNextFireAt, expectedNextFire)
                .eq(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_ACTIVE)
                .set(AgentTaskAutomation::getNextFireAt, nextFireAt)
                .set(AgentTaskAutomation::getFireCount, fireCount)
                .set(AgentTaskAutomation::getUpdatedAt, now);
        if (completeWhenNoNext && nextFireAt == null) {
            update.set(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_COMPLETED);
        }
        return automationMapper.update(null, update) > 0;
    }

    private void complete(AgentTaskAutomation automation, LocalDateTime expectedNextFire,
                          LocalDateTime now) {
        LambdaUpdateWrapper<AgentTaskAutomation> update = new LambdaUpdateWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getId, automation.getId())
                .eq(AgentTaskAutomation::getNextFireAt, expectedNextFire)
                .eq(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_ACTIVE)
                .set(AgentTaskAutomation::getNextFireAt, null)
                .set(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_COMPLETED)
                .set(AgentTaskAutomation::getUpdatedAt, now);
        automationMapper.update(null, update);
    }

    private void insertLog(AgentTaskAutomation automation, LocalDateTime scheduled,
                           LocalDateTime now, String status, String message) {
        AgentTaskAutomationLog log = new AgentTaskAutomationLog();
        log.setTenantId(automation.getTenantId() == null ? 0L : automation.getTenantId());
        log.setAutomationId(automation.getId());
        log.setSessionId(automation.getSessionId());
        log.setScheduledFireAt(scheduled);
        log.setActualFireAt(now);
        log.setStatus(status);
        log.setErrorMessage(message);
        log.setCreatedAt(now);
        logMapper.insertIgnore(log);
    }
}
