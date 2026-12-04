package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

/** Console view of one local tool execution (no video bytes, no local path). */
@Data
public class DeviceToolRunVO implements Serializable {

    private Long id;
    private Long connectionId;
    private Long toolId;
    private String toolName;
    private Long sessionId;
    private Long runId;
    private String callId;
    private String status;
    private String summary;
    private String errorCode;
    private String errorMessage;
    private String jobId;
    private Integer progress;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
    private LocalDateTime createdAt;
}
