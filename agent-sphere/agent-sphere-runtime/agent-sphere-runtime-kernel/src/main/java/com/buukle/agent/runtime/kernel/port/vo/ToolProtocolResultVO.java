package com.buukle.agent.runtime.kernel.port.vo;

/** Typed results for runtime protocol tools (clarification / finish / progress / wait). */
public final class ToolProtocolResultVO {

    public record Clarify(String status, String clarificationId) {
    }

    public record Finish(String status, String finishStatus, String summary) {
    }

    public record Progress(String status, String summary) {
    }

    public record Wait(String status, Integer waitMs) {
    }

    private ToolProtocolResultVO() {
    }
}
