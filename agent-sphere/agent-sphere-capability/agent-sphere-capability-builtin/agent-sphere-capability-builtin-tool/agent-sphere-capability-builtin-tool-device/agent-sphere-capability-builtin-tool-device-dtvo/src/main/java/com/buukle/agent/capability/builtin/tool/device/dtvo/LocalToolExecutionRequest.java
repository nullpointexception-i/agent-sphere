package com.buukle.agent.capability.builtin.tool.device.dtvo;

import lombok.Builder;
import lombok.Data;

import java.io.Serializable;

/** One local tool invocation routed from the runtime kernel. */
@Data
@Builder
public class LocalToolExecutionRequest implements Serializable {

    private Long sessionId;
    private Long runId;
    private String callId;
    private Long toolId;
    /** Preferred desktop device; null resolves the owner's device at execution time. */
    private Long connectionId;
    /** Logical tool key (shell / computer / tts ...). */
    private String toolKey;
    /** Internal tool name, e.g. {@code shell}. */
    private String toolName;
    private String argumentsJson;
    private String runMode;
    private Long userId;
    /** Owner username used to resolve the desktop device. */
    private String username;
}
