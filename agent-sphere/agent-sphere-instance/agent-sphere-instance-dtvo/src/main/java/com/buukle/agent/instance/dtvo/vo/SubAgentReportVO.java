package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Internal view of a durable sub-agent report outbox row. */
@Data
public class SubAgentReportVO implements Serializable {
    private Long id;
    private String reportId;
    private Long parentSessionId;
    private Long parentRunId;
    private Long parentSubAgentRunId;
    private Long subAgentRunId;
    private String groupId;
    private String kind;
    private String status;
    private String payloadJson;
    private String deliveryStatus;
    private Integer attempts;
    private String lastError;
}
