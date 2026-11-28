package com.buukle.agent.common.localtool;

/** Shared constants for desktop local tools. */
public final class LocalToolConstants {

    public static final String CAPABILITY_TYPE = "local_tool";
    public static final String LLM_PREFIX = "local_";

    public static final String RISK_READ = "READ";
    public static final String RISK_WRITE = "WRITE";
    public static final String RISK_CRITICAL = "CRITICAL";

    public static final String STATUS_QUEUED = "QUEUED";
    public static final String STATUS_RUNNING = "RUNNING";
    public static final String STATUS_SUCCEEDED = "SUCCEEDED";
    public static final String STATUS_FAILED = "FAILED";
    public static final String STATUS_CANCELLED = "CANCELLED";
    public static final String STATUS_ACTIVE = "ACTIVE";

    public static final String EVENT_CALL = "local_tool_call";
    public static final String EVENT_CANCEL = "local_tool_cancel";

    public static final String TOPIC_CALLBACK = "local:tool:callback";

    public static final String BINDING_TOOL_ID = "localToolId";
    public static final String BINDING_RUNTIME_ID = "runtimeId";
    public static final String BINDING_TOOL_NAME = "toolName";
    public static final String BINDING_VERSION = "version";

    public static final int DEFAULT_TIMEOUT_SECONDS = 60;
    public static final int MAX_TIMEOUT_SECONDS = 300;

    private LocalToolConstants() {
    }
}
