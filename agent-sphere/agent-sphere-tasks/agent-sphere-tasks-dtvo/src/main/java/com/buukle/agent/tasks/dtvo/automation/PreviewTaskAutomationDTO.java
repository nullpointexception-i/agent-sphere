package com.buukle.agent.tasks.dtvo.automation;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

/** Preview the next fire times for a cron expression. */
@Data
public class PreviewTaskAutomationDTO implements Serializable {

    @NotBlank(message = "cron can't be blank")
    @Size(max = TaskAutomationConstants.MAX_CRON_LENGTH)
    private String cron;

    @Size(max = TaskAutomationConstants.MAX_TIMEZONE_LENGTH)
    private String timezone;

    @Min(1)
    @Max(10)
    private Integer count;
}
