package com.buukle.agent.instance.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Durable parent notification input for a settled sub-agent run or DAG group. */
@Data
public class SubAgentReportDTO implements Serializable {
    private String reportId;
    private Long parentSessionId;
    private Long parentRunId;
    private Long parentSubAgentRunId;
    private Long subAgentRunId;
    private String groupId;
    private String kind;
    private String status;
    private String payloadJson;
}
