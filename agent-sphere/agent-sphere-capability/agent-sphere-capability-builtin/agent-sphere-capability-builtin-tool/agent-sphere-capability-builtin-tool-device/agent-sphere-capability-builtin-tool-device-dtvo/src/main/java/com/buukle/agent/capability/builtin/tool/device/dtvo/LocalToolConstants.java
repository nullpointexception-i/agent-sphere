package com.buukle.agent.capability.builtin.tool.device.dtvo;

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

    public static final String ERROR_CONNECTION_NOT_BOUND = "device_connection_not_bound";
    public static final String ERROR_CONNECTION_DISABLED = "device_connection_disabled";
    public static final String ERROR_CONNECTION_OFFLINE = "device_connection_offline";
    public static final String ERROR_DRIVER_UNAVAILABLE = "device_driver_unavailable";

    public static final String EVENT_CALL = "local_tool_call";
    public static final String EVENT_CANCEL = "local_tool_cancel";
    public static final String EVENT_BACKGROUND = "local_tool_background";

    public static final String TOPIC_CALLBACK = "local:tool:callback";

    public static final String BINDING_TOOL_ID = "localToolId";
    public static final String BINDING_RUNTIME_ID = "runtimeId";
    public static final String BINDING_TOOL_NAME = "toolName";
    public static final String BINDING_TOOL_KEY = "toolKey";
    public static final String BINDING_VERSION = "version";

    public static final String TOOL_SHELL = "shell";
    public static final String TOOL_SHELL_BACKGROUND = "shell_background";
    public static final String TOOL_COMPUTER = "computer";

    private static final String SHELL_SCHEMA = """
            {"type":"object","properties":{"argv":{"type":"array","items":{"type":"string"},\
            "minItems":1,"maxItems":32,"description":"Command and arguments, never a shell string."},\
            "cwd":{"type":"string","description":"Optional working directory relative to the workspace."},\
            "timeoutSec":{"type":"integer","minimum":1,"maximum":300}},\
            "required":["argv"],"additionalProperties":false}""";

    private static final String COMPUTER_SCHEMA = """
            {"type":"object","properties":{"action":{"type":"string"},\
            "x":{"type":"integer"},"y":{"type":"integer"},"text":{"type":"string"}},\
            "required":["action"],"additionalProperties":false}""";

    /** Schema used before a device has registered the tool (keeps the tool callable). */
    public static String defaultSchema(String toolName) {
        if (TOOL_SHELL.equals(toolName) || TOOL_SHELL_BACKGROUND.equals(toolName)) {
            return SHELL_SCHEMA;
        }
        if (TOOL_COMPUTER.equals(toolName)) {
            return COMPUTER_SCHEMA;
        }
        return "{\"type\":\"object\"}";
    }

    public static final int DEFAULT_TIMEOUT_SECONDS = 60;
    public static final int MAX_TIMEOUT_SECONDS = 300;
    public static final int MAX_BACKGROUND_TIMEOUT_SECONDS = 24 * 60 * 60;

    private LocalToolConstants() {
    }
}
