package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** View of one persisted active-run input message (inbox item or consumed record). */
@Data
public class SessionInputMessageVO implements Serializable {
    private Long id;
    private String messageId;
    private Long sessionId;
    private Long anchorRunId;
    private Long consumedRunId;
    private String source;
    /** APPEND / INTERRUPT. */
    private String mode;
    /** PENDING / DISPATCHING / CONSUMED / WITHDRAWN / CANCELLED / FAILED. */
    private String status;
    private Long enqueuedSeq;
    private String text;
    private List<RunAttachment> attachments;
    private Long modelRouteId;
    private String reasoningEffort;
    private String runMode;
    private Long deviceConnectionId;
    private Boolean noClarification;
    private Long timelineSeq;
    private Long consumedBoundary;
    private String errorMessage;
    private String createdAt;
}
