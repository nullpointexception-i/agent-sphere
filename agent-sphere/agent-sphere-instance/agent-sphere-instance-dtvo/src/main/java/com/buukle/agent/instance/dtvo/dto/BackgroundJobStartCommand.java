package com.buukle.agent.instance.dtvo.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Input for creating a background job for a callback-driven tool. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BackgroundJobStartCommand {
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
    private String argumentsJson;
    private String recoveryJson;
    private Long timeoutSeconds;
    private String jobId;
    /** SYNC = internal callback correlation only; BACKGROUND = visible background task with one model notification. */
    private String deliveryMode;
}
