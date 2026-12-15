package com.buukle.agent.tasks.dtvo.automation;

import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

/** One trigger attempt of a periodic automation. */
@Data
public class TaskAutomationLogVO implements Serializable {

    private Long id;
    private Long automationId;
    private Long sessionId;
    private LocalDateTime scheduledFireAt;
    private LocalDateTime actualFireAt;
    private String status;
    private Long runId;
    private String errorMessage;
    private Integer durationMs;
    /** Effective trigger input; null only for legacy rows without a snapshot. */
    private TaskAutomationInputVO input;
    /** Final assistant reply of the triggered run. */
    private String resultText;
    private LocalDateTime createdAt;
}
