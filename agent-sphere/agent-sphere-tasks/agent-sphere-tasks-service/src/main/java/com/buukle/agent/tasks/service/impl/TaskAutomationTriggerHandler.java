package com.buukle.agent.tasks.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.dtvo.dto.SendMessageDTO;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/** Executes a due automation by sending its prompt into the bound session as the owner. */
@Slf4j
@Component
@RequiredArgsConstructor
public class TaskAutomationTriggerHandler {

    private final AgentTaskAutomationMapper automationMapper;
    private final AgentTaskAutomationLogMapper logMapper;
    private final SessionSpi sessionSpi;
    private final RunSpi runSpi;
    private final ChatRuntimeService chatRuntimeService;
    private final TaskAutomationSettings settings;
    private final TaskAutomationDeferredQueue deferredQueue;

    public void trigger(TaskAutomationTimeWheel.Fire fire) {
        if (fire == null) {
            return;
        }
        AgentTaskAutomation automation = automationMapper.selectById(fire.automationId());
        if (automation == null) {
            return;
        }
        if (!TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())) {
            insertTriggerLog(automation, fire.scheduledFireAt(), LocalDateTime.now(),
                    TaskAutomationConstants.LOG_SKIPPED, null, "automation is not active");
            return;
        }
        runAsOwner(automation, () -> doTrigger(automation, fire));
    }

    /** Records a trigger rejected by the bounded trigger pool. */
    public void recordRejected(TaskAutomationTimeWheel.Fire fire, String reason) {
        if (fire == null) {
            return;
        }
        try {
            AgentTaskAutomation automation = automationMapper.selectById(fire.automationId());
            if (automation == null) {
                return;
            }
            insertTriggerLog(automation, fire.scheduledFireAt(), LocalDateTime.now(),
                    TaskAutomationConstants.LOG_FAILED, null, truncate(reason));
        } catch (Exception e) {
            log.warn("Failed to record rejected automation fire: automationId={}, error={}",
                    fire.automationId(), e.getMessage());
        }
    }

    private void doTrigger(AgentTaskAutomation automation, TaskAutomationTimeWheel.Fire fire) {
        LocalDateTime now = LocalDateTime.now();
        long startMillis = System.currentTimeMillis();
        try {
            RunVO active = runSpi.findActiveRun(automation.getSessionId());
            if (active != null) {
                if (TaskAutomationConstants.BLOCK_QUEUE.equals(automation.getBlockPolicy())) {
                    deferredQueue.offer(fire, settings.getQueueDelayMs());
                    return;
                }
                insertTriggerLog(automation, fire.scheduledFireAt(), now,
                        TaskAutomationConstants.LOG_BLOCKED, null,
                        "session has an active run: " + active.getId());
                return;
            }
            SessionVO session;
            try {
                session = sessionSpi.getSession(automation.getSessionId());
            } catch (Exception e) {
                String message = truncate("session is unavailable: " + errorMessage(e));
                insertTriggerLog(automation, fire.scheduledFireAt(), now,
                        TaskAutomationConstants.LOG_FAILED, null, message);
                cancelAutomation(automation, message, now);
                return;
            }
            if (!insertTriggerLog(automation, fire.scheduledFireAt(), now,
                    TaskAutomationConstants.LOG_TRIGGERED, null, null)) {
                return;
            }
            Exception lastError = null;
            ChatMessageResponseVO response = null;
            int attempts = Math.max(1, settings.getRetryMax() + 1);
            for (int attempt = 0; attempt < attempts; attempt++) {
                try {
                    response = chatRuntimeService.chat(session.getId(),
                            buildMessage(automation, session));
                    lastError = null;
                    break;
                } catch (Exception e) {
                    lastError = e;
                    if (attempt + 1 < attempts) {
                        sleep(settings.getRetryDelayMs());
                    }
                }
            }
            int durationMs = (int) Math.min(Integer.MAX_VALUE,
                    System.currentTimeMillis() - startMillis);
            if (response != null) {
                long runId = response.getRunId();
                updateLog(automation, fire.scheduledFireAt(),
                        TaskAutomationConstants.LOG_TRIGGERED, runId, null, durationMs);
                markTriggerSuccess(automation, now, runId);
            } else {
                String message = truncate(errorMessage(lastError));
                updateLog(automation, fire.scheduledFireAt(),
                        TaskAutomationConstants.LOG_FAILED, null, message, durationMs);
                markTriggerFailure(automation, now, message);
            }
        } catch (Exception e) {
            String message = truncate(errorMessage(e));
            log.warn("Automation trigger failed: automationId={}, error={}",
                    automation.getId(), message);
            insertTriggerLog(automation, fire.scheduledFireAt(), now,
                    TaskAutomationConstants.LOG_FAILED, null, message);
            markTriggerFailure(automation, now, message);
        }
    }

    private SendMessageDTO buildMessage(AgentTaskAutomation automation, SessionVO session) {
        SendMessageDTO message = new SendMessageDTO();
        message.setMessage(automation.getPrompt());
        message.setNoClarification(true);
        message.setDeviceConnectionId(session.getDeviceConnectionId());
        return message;
    }

    private void markTriggerSuccess(AgentTaskAutomation automation, LocalDateTime now, long runId) {
        LambdaUpdateWrapper<AgentTaskAutomation> update = new LambdaUpdateWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getId, automation.getId())
                .set(AgentTaskAutomation::getLastFireAt, now)
                .set(AgentTaskAutomation::getLastRunId, runId)
                .set(AgentTaskAutomation::getLastError, null)
                .set(AgentTaskAutomation::getConsecutiveFailures, 0)
                .set(AgentTaskAutomation::getUpdatedAt, now);
        Integer fireCount = automation.getFireCount();
        boolean finished = (automation.getMaxRuns() != null && fireCount != null
                && fireCount >= automation.getMaxRuns())
                || automation.getNextFireAt() == null
                || (automation.getEndAt() != null && automation.getNextFireAt() != null
                && automation.getNextFireAt().isAfter(automation.getEndAt()));
        if (finished) {
            update.set(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_COMPLETED)
                    .set(AgentTaskAutomation::getNextFireAt, null);
        }
        automationMapper.update(null, update);
    }

    private void markTriggerFailure(AgentTaskAutomation automation, LocalDateTime now,
                                    String message) {
        int failures = (automation.getConsecutiveFailures() == null
                ? 0 : automation.getConsecutiveFailures()) + 1;
        LambdaUpdateWrapper<AgentTaskAutomation> update = new LambdaUpdateWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getId, automation.getId())
                .set(AgentTaskAutomation::getLastFireAt, now)
                .set(AgentTaskAutomation::getLastError, message)
                .set(AgentTaskAutomation::getConsecutiveFailures, failures)
                .set(AgentTaskAutomation::getUpdatedAt, now);
        if (failures >= settings.getAutoPauseFailures()) {
            update.set(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_PAUSED)
                    .set(AgentTaskAutomation::getNextFireAt, null);
        }
        automationMapper.update(null, update);
    }

    private void cancelAutomation(AgentTaskAutomation automation, String message,
                                  LocalDateTime now) {
        automationMapper.update(null, new LambdaUpdateWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getId, automation.getId())
                .set(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_CANCELLED)
                .set(AgentTaskAutomation::getNextFireAt, null)
                .set(AgentTaskAutomation::getLastError, message)
                .set(AgentTaskAutomation::getUpdatedAt, now));
    }

    /** Terminal run callback: finalizes the linked trigger log and consecutive failure state. */
    public void onRunTerminal(Long runId, RunStatus status) {
        if (runId == null) {
            return;
        }
        List<AgentTaskAutomationLog> logs = logMapper.selectList(
                new LambdaQueryWrapper<AgentTaskAutomationLog>()
                        .eq(AgentTaskAutomationLog::getRunId, runId)
                        .eq(AgentTaskAutomationLog::getStatus,
                                TaskAutomationConstants.LOG_TRIGGERED)
                        .last("LIMIT 5"));
        for (AgentTaskAutomationLog triggerLog : logs) {
            LocalDateTime now = LocalDateTime.now();
            boolean success = status == RunStatus.COMPLETED;
            String error = success ? null : truncate("run ended with status " + status);
            int durationMs = triggerLog.getActualFireAt() == null ? 0
                    : (int) Math.min(Integer.MAX_VALUE,
                    java.time.Duration.between(triggerLog.getActualFireAt(), now).toMillis());
            logMapper.update(null, new LambdaUpdateWrapper<AgentTaskAutomationLog>()
                    .eq(AgentTaskAutomationLog::getId, triggerLog.getId())
                    .set(AgentTaskAutomationLog::getStatus,
                            success ? TaskAutomationConstants.LOG_SUCCEEDED
                                    : TaskAutomationConstants.LOG_FAILED)
                    .set(AgentTaskAutomationLog::getErrorMessage, error)
                    .set(AgentTaskAutomationLog::getDurationMs,
                            triggerLog.getDurationMs() == null
                                    ? durationMs : triggerLog.getDurationMs()));
            AgentTaskAutomation automation =
                    automationMapper.selectById(triggerLog.getAutomationId());
            if (automation == null) {
                continue;
            }
            if (success) {
                automationMapper.update(null, new LambdaUpdateWrapper<AgentTaskAutomation>()
                        .eq(AgentTaskAutomation::getId, automation.getId())
                        .set(AgentTaskAutomation::getConsecutiveFailures, 0)
                        .set(AgentTaskAutomation::getLastError, null)
                        .set(AgentTaskAutomation::getUpdatedAt, now));
            } else {
                int failures = (automation.getConsecutiveFailures() == null
                        ? 0 : automation.getConsecutiveFailures()) + 1;
                LambdaUpdateWrapper<AgentTaskAutomation> update =
                        new LambdaUpdateWrapper<AgentTaskAutomation>()
                                .eq(AgentTaskAutomation::getId, automation.getId())
                                .set(AgentTaskAutomation::getLastError, error)
                                .set(AgentTaskAutomation::getConsecutiveFailures, failures)
                                .set(AgentTaskAutomation::getUpdatedAt, now);
                if (failures >= settings.getAutoPauseFailures()
                        && TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())) {
                    update.set(AgentTaskAutomation::getStatus, TaskAutomationConstants.STATUS_PAUSED)
                            .set(AgentTaskAutomation::getNextFireAt, null);
                }
                automationMapper.update(null, update);
            }
        }
    }

    private boolean insertTriggerLog(AgentTaskAutomation automation, LocalDateTime scheduled,
                                     LocalDateTime actual, String status, Long runId,
                                     String message) {
        AgentTaskAutomationLog log = new AgentTaskAutomationLog();
        log.setTenantId(automation.getTenantId() == null ? 0L : automation.getTenantId());
        log.setAutomationId(automation.getId());
        log.setSessionId(automation.getSessionId());
        log.setScheduledFireAt(scheduled);
        log.setActualFireAt(actual);
        log.setStatus(status);
        log.setRunId(runId);
        log.setErrorMessage(truncate(message));
        log.setCreatedAt(actual);
        return logMapper.insertIgnore(log) > 0;
    }

    private void updateLog(AgentTaskAutomation automation, LocalDateTime scheduled,
                           String status, Long runId, String message, Integer durationMs) {
        logMapper.update(null, new LambdaUpdateWrapper<AgentTaskAutomationLog>()
                .eq(AgentTaskAutomationLog::getAutomationId, automation.getId())
                .eq(AgentTaskAutomationLog::getScheduledFireAt, scheduled)
                .set(AgentTaskAutomationLog::getStatus, status)
                .set(AgentTaskAutomationLog::getRunId, runId)
                .set(AgentTaskAutomationLog::getErrorMessage, truncate(message))
                .set(AgentTaskAutomationLog::getDurationMs, durationMs));
    }

    private void runAsOwner(AgentTaskAutomation automation, Runnable action) {
        Long tenantId = automation.getTenantId();
        String username = automation.getCreatedBy();
        if (tenantId != null) {
            TenantScopeHolder.start(TenantScope.tenantOnly(tenantId, username));
            TenantContext.set(tenantId);
        }
        AuthContext.setUsername(username);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());
        try {
            action.run();
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    private static String errorMessage(Exception error) {
        if (error == null) {
            return "unknown error";
        }
        String message = error.getMessage();
        return message == null || message.isBlank()
                ? error.getClass().getSimpleName() : message;
    }

    private static String truncate(String message) {
        if (message == null) {
            return null;
        }
        return message.length() <= TaskAutomationConstants.MAX_ERROR_LENGTH
                ? message : message.substring(0, TaskAutomationConstants.MAX_ERROR_LENGTH);
    }

    private static void sleep(long millis) {
        if (millis <= 0) {
            return;
        }
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
