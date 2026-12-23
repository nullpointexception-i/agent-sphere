package com.buukle.agent.tasks.service;

import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.tasks.dtvo.automation.CreateTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationLogVO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.dtvo.automation.UpdateTaskAutomationDTO;
import com.buukle.agent.tasks.spi.TaskAutomationSpi;

import java.time.LocalDateTime;
import java.util.List;

/** Periodic automation service exposed to controllers and the builtin tool SPI. */
public interface TaskAutomationService extends TaskAutomationSpi {

    /** Current-user paginated automation list with optional session/instance/keyword filters. */
    PageResult<TaskAutomationVO> page(Long sessionId, String status, Long instanceId,
                                      String keyword, int page, int size);
}
