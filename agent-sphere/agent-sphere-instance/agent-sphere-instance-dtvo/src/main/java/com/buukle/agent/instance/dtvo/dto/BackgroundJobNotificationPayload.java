package com.buukle.agent.instance.dtvo.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Typed payload persisted for a background job result notification and fed back to the model. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BackgroundJobNotificationPayload implements Serializable {
    private String jobId;
    private Long sessionId;
    private Long runId;
    private String callId;
    private String toolName;
    private String displayNameCn;
    private String displayNameEn;
    private String status;
    private String resultSummary;
    private String resultJson;
    private String errorCode;
    private String errorMessage;
    private Long startedAt;
    private Long finishedAt;
}
