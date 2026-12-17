package com.buukle.agent.im.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Active-run snapshot of one IM conversation; drives the composer's stop control. */
@Data
public class ImConversationRunStateVO implements Serializable {
    private Boolean active;
    private Long sessionId;
    private Long runId;
    private Long agentId;
    private Long taskId;
}
