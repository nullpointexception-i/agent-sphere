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
    private LocalDateTime createdAt;
}
