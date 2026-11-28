package com.buukle.agent.common.localtool;

import lombok.Data;

import java.io.Serializable;

/** Command sent to a desktop runtime over its local-runtime SSE stream. */
@Data
public class LocalToolCallDTO implements Serializable {

    private String commandId;
    private Long runId;
    private String callId;
    private Long runtimeId;
    /** Internal tool name, e.g. {@code shell}. */
    private String toolName;
    /** JSON arguments exactly as the model produced them, after backend validation. */
    private String argumentsJson;
    private Integer timeoutSec;
    private boolean async;
}
