package com.buukle.agent.tasks.dtvo.automation;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

/** Edit an existing automation. Null fields are left unchanged. */
@Data
public class UpdateTaskAutomationDTO implements Serializable {

    @Size(max = TaskAutomationConstants.MAX_NAME_LENGTH)
    private String name;

    @Size(max = TaskAutomationConstants.MAX_PROMPT_LENGTH)
    private String prompt;

    @Size(max = TaskAutomationConstants.MAX_CRON_LENGTH)
    private String cron;

    @Size(max = TaskAutomationConstants.MAX_TIMEZONE_LENGTH)
    private String timezone;

    @Min(1)
    private Integer maxRuns;

    private LocalDateTime endAt;

    private Boolean clearEndAt;

    private Boolean clearMaxRuns;
}
