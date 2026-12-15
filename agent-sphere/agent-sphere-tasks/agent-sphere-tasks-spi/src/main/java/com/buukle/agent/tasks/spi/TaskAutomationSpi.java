package com.buukle.agent.tasks.spi;

import com.buukle.agent.tasks.dtvo.automation.CreateTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationLogVO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.dtvo.automation.UpdateTaskAutomationDTO;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Periodic session automations. When {@code sessionId} is non-null the operation is scoped to
 * that session (used by the builtin agent tool); a null session id still enforces ownership.
 */
public interface TaskAutomationSpi {

    TaskAutomationVO create(Long sessionId, CreateTaskAutomationDTO dto);

    List<TaskAutomationVO> list(Long sessionId, String status);

    TaskAutomationVO get(Long automationId);

    TaskAutomationVO update(Long sessionId, Long automationId, UpdateTaskAutomationDTO dto);

    TaskAutomationVO pause(Long sessionId, Long automationId);

    TaskAutomationVO resume(Long sessionId, Long automationId);

    TaskAutomationVO cancel(Long sessionId, Long automationId);

    List<TaskAutomationLogVO> listLogs(Long automationId, int limit);

    List<LocalDateTime> previewNextFires(String cron, String timezone, int count);
}
