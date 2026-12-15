package com.buukle.agent.capability.builtin.tool.automation.dtvo.vo;

import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.List;

/** Result of the automation builtin tool. */
@Data
@EqualsAndHashCode(callSuper = true)
public class AutomationToolResultVO extends ExecuteResult {

    private String action;
    private boolean success;
    private String message;
    private TaskAutomationVO automation;
    private List<TaskAutomationVO> automations;
}
