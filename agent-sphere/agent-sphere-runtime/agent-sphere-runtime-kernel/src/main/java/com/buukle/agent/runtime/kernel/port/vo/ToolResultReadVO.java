package com.buukle.agent.runtime.kernel.port.vo;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Typed payloads for the read_tool_result protocol tool. */
public final class ToolResultReadVO {

    /** One page of a tool result artifact. */
    public record Chunk(String callId, String toolName, int totalChars, int offset,
                        Integer nextOffset, boolean truncated, String content) {
    }

    /** Failure returned to the model. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Error(String error, String callId, String toolName, String status) {
    }

    private ToolResultReadVO() {
    }
}
