package com.buukle.agent.tasks.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/**
 * Writes the terminal result of a triggered automation run into its log.
 *
 * <p>Kept independent from the trigger handler and ChatRuntimeService so log readers can
 * reconcile missed terminal events without creating a bean cycle through the builtin tools.
 */
@Component
@RequiredArgsConstructor
public class TaskAutomationTerminalLogWriter {

    private final AgentTaskAutomationMapper automationMapper;
    private final AgentTaskAutomationLogMapper logMapper;
    private final RunSpi runSpi;
    private final TaskAutomationSettings settings;

    /** Backfills a TRIGGERED log whose terminal event was missed (for example during a restart). */
    public void reconcile(AgentTaskAutomation automation, AgentTaskAutomationLog triggerLog) {
        if (automation == null || triggerLog == null || triggerLog.getRunId() == null
                || !TaskAutomationConstants.LOG_TRIGGERED.equals(triggerLog.getStatus())) {
            return;
        }
        RunVO run = runSpi.getRunMeta(triggerLog.getRunId());
        if (run == null) {
            return;
        }
        RunStatus status = parseRunStatus(run.getStatus());
        if (status == null || !isTerminal(status)) {
            return;
        }
        finalizeLog(automation, triggerLog, status, run, LocalDateTime.now());
    }

    public void finalizeLog(AgentTaskAutomation automation,
                            AgentTaskAutomationLog triggerLog,
                            RunStatus status, RunVO run, LocalDateTime now) {
        boolean success = status == RunStatus.COMPLETED;
        String reply = run == null ? null : run.getAssistantReply();
        String error = success ? null : truncate(runFailureMessage(run, status));
        int durationMs = triggerLog.getActualFireAt() == null ? 0
                : (int) Math.min(Integer.MAX_VALUE,
                java.time.Duration.between(triggerLog.getActualFireAt(), now).toMillis());
        int storedDuration = triggerLog.getDurationMs() == null
                ? durationMs : triggerLog.getDurationMs();
        String logStatus = success
                ? TaskAutomationConstants.LOG_SUCCEEDED
                : TaskAutomationConstants.LOG_FAILED;
        logMapper.update(null, new LambdaUpdateWrapper<AgentTaskAutomationLog>()
                .eq(AgentTaskAutomationLog::getId, triggerLog.getId())
                .set(AgentTaskAutomationLog::getStatus, logStatus)
                .set(AgentTaskAutomationLog::getErrorMessage, error)
                .set(AgentTaskAutomationLog::getResultText, reply)
                .set(AgentTaskAutomationLog::getDurationMs, storedDuration));
        triggerLog.setStatus(logStatus);
        triggerLog.setErrorMessage(error);
        triggerLog.setResultText(reply);
        triggerLog.setDurationMs(storedDuration);
        if (success) {
            automationMapper.update(null, new LambdaUpdateWrapper<AgentTaskAutomation>()
                    .eq(AgentTaskAutomation::getId, automation.getId())
                    .set(AgentTaskAutomation::getConsecutiveFailures, 0)
                    .set(AgentTaskAutomation::getLastError, null)
                    .set(AgentTaskAutomation::getUpdatedAt, now));
            return;
        }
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

    public static boolean isTerminal(RunStatus status) {
        return status == RunStatus.COMPLETED
                || status == RunStatus.FAILED
                || status == RunStatus.CANCELLED;
    }

    private static RunStatus parseRunStatus(String value) {
        if (value == null) {
            return null;
        }
        for (RunStatus status : RunStatus.values()) {
            if (status.name().equals(value)) {
                return status;
            }
        }
        return null;
    }

    private static String runFailureMessage(RunVO run, RunStatus status) {
        if (run != null && run.getErrorMessage() != null
                && !run.getErrorMessage().isBlank()) {
            return run.getErrorMessage();
        }
        return "run ended with status " + status;
    }

    private static String truncate(String message) {
        if (message == null) {
            return null;
        }
        return message.length() <= TaskAutomationConstants.MAX_ERROR_LENGTH
                ? message : message.substring(0, TaskAutomationConstants.MAX_ERROR_LENGTH);
    }
}
