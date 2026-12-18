package com.buukle.agent.instance.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** One persisted chat message of a sub-agent conversation. */
@Data
public class SubAgentMessageDTO implements Serializable {
    private String role;
    private String content;
    private String toolCallsPayload;
    private String toolCallId;
    private String reasoningContent;
}
