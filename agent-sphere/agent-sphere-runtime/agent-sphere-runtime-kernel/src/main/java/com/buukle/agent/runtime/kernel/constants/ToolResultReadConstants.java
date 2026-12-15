package com.buukle.agent.runtime.kernel.constants;

/** read_tool_result: page back through historical tool results omitted by the context budget, keyed by callId. */
public final class ToolResultReadConstants {
    public static final String INTERNAL_NAME = "read_tool_result";
    public static final String DISPLAY_NAME = "Read tool result";
    public static final String DISPLAY_NAME_CN = "回读工具结果";
    public static final String DESCRIPTION = """
            Read a previously omitted tool result by its callId, or by a background-job jobId when the
            result was produced asynchronously. Use it when a reference card replaced content you still need.
            If the job is still running it returns error=job_running (with status); do not retry immediately,
            the result is delivered automatically. Results are paginated: pass offset from nextOffset to
            continue. Default maxChars=4000, hard limit=8000.
            """;
    public static final String PARAM_SCHEMA = """
            {"type":"object","properties":{
              "callId":{"type":"string","description":"Tool call id from the omitted-result reference card, or a background job id"},
              "offset":{"type":"integer","minimum":0,"description":"Start character offset, default 0"},
              "maxChars":{"type":"integer","minimum":200,"maximum":8000,"description":"Chunk size, default 4000"}
            },"required":["callId"]}
            """;
    public static final int DEFAULT_MAX_CHARS = 4000;
    public static final int MIN_MAX_CHARS = 200;
    public static final int MAX_MAX_CHARS = 8000;
    public static final String ARG_CALL_ID = "callId";
    public static final String ARG_OFFSET = "offset";
    public static final String ARG_MAX_CHARS = "maxChars";

    private ToolResultReadConstants() {
    }
}
