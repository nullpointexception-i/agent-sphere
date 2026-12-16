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

    /** wait(jobId) accepted: the run suspends until the job settles or the optional timeout elapses. */
    public record WaitJob(String status, Integer waitMs, String jobId) {
    }

    /** wait(jobId) targeted a job that does not exist in this session. */
    public record JobWaitError(String error, String jobId) {
    }

    /** A settled job without a result payload (rare); report its terminal status to the model. */
    public record JobStatus(String status, String jobId) {
    }

    private ToolProtocolResultVO() {
    }
}
