package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Public view of a background job. */
@Data
public class BackgroundJobVO implements Serializable {
    private String jobId;
    private Long sessionId;
    private Long runId;
    private String callId;
    private String toolName;
    private String displayNameCn;
    private String displayNameEn;
    private String channel;
    private Long connectionId;
    private Long deviceId;
    private Long toolId;
    private String status;
    private String deliveryMode;
    private String backgroundedAt;
    private String argumentsJson;
    private String recoveryJson;
    private String resultJson;
    private String resultSummary;
    private String errorCode;
    private String errorMessage;
    private Long timeoutSeconds;
    private String deadlineAt;
    private String startedAt;
    private Long startedAtMs;
    private String finishedAt;
    private Long finishedAtMs;
    private String createdAt;
    private boolean canStop;
}
