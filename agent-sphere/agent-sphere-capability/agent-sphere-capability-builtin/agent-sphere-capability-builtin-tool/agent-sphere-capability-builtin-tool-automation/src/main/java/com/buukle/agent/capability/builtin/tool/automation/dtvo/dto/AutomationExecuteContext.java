package com.buukle.agent.capability.builtin.tool.automation.dtvo.dto;

import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteContext;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Builtin automation tool arguments. */
@Data
@EqualsAndHashCode(callSuper = true)
public class AutomationExecuteContext extends ExecuteContext {

    @NotBlank
    private String action;

    private Long automationId;
    private String prompt;
    private String cron;
    private String timezone;
    private String name;
    private Integer maxRuns;
    private String endAt;
    private Boolean clearEndAt;
    private Boolean clearMaxRuns;
}
