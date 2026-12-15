package com.buukle.agent.runtime.kernel.constants;

/** Error codes returned by the read_tool_result protocol tool. */
public enum ToolResultReadErrorCode {
    CALL_ID_REQUIRED("callId_required"),
    ARTIFACT_NOT_FOUND("artifact_not_found"),
    ARTIFACT_EMPTY("artifact_empty"),
    /** The background job exists but has not settled yet; polling again immediately is pointless. */
    JOB_RUNNING("job_running"),
    READ_FAILED("read_failed");

    private final String code;

    ToolResultReadErrorCode(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }
}
