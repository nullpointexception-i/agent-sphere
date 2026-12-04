package com.buukle.agent.capability.builtin.tool.device.dtvo;

import lombok.Data;

import java.io.Serializable;

/** Command sent to a desktop over its device-connection SSE stream. */
@Data
public class LocalToolCallDTO implements Serializable {

    private String commandId;
    /** Local tool run row id used for callbacks. */
    private Long runId;
    /** Agent run id used for approvals/timeline. */
    private Long agentRunId;
    private Long sessionId;
    private String callId;
    private Long connectionId;
    /** Internal tool name, e.g. {@code shell}. */
    private String toolName;
    /** JSON arguments exactly as the model produced them, after backend validation. */
    private String argumentsJson;
    private Integer timeoutSec;
    private boolean async;
}
