package com.buukle.agent.tasks.dtvo.automation;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

/** Create a periodic automation bound to the current chat session. */
@Data
public class CreateTaskAutomationDTO implements Serializable {

    @Size(max = TaskAutomationConstants.MAX_NAME_LENGTH)
    private String name;

    @NotBlank(message = "prompt can't be blank")
    @Size(max = TaskAutomationConstants.MAX_PROMPT_LENGTH)
    private String prompt;

    @NotBlank(message = "cron can't be blank")
    @Size(max = TaskAutomationConstants.MAX_CRON_LENGTH)
    private String cron;

    @Size(max = TaskAutomationConstants.MAX_TIMEZONE_LENGTH)
    private String timezone;

    @Min(1)
    private Integer maxRuns;

    private LocalDateTime endAt;
}
