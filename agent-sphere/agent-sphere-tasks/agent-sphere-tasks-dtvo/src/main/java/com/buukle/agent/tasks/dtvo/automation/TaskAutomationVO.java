package com.buukle.agent.tasks.dtvo.automation;

import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Periodic automation view. */
@Data
public class TaskAutomationVO implements Serializable {

    private Long id;
    private Long tenantId;
    private Long sessionId;
    private Long instanceId;
    private String name;
    private String prompt;
    private String cron;
    private String timezone;
    private String status;
    private String misfirePolicy;
    private String blockPolicy;
    private Integer maxRuns;
    private Integer fireCount;
    private LocalDateTime endAt;
    private LocalDateTime nextFireAt;
    private LocalDateTime lastFireAt;
    private Long lastRunId;
    private String lastError;
    private Integer consecutiveFailures;
    private String remark;
    private String createdBy;
    private String updatedBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private List<LocalDateTime> nextFireTimes = new ArrayList<>();
}
