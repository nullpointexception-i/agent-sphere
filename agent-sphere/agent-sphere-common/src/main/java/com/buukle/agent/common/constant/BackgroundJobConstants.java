package com.buukle.agent.common.constant;

/** Shared constants for callback correlation jobs (SYNC waits and BACKGROUND tasks) and their notifications. */
public final class BackgroundJobConstants {

    public static final String SOURCE_TYPE_BACKGROUND_JOB = "BACKGROUND_JOB";
    public static final String NOTIFICATION_PREFIX = "[Background job result]";
    public static final String RUNNING_TITLE = "Background task running";
    public static final String INTERRUPTED_MESSAGE = "Service restarted before the task completed";
    public static final String TIMEOUT_MESSAGE = "Background task timed out";
    public static final String CANCELLED_MESSAGE = "Background task stopped by user";
    public static final String UNKNOWN_ERROR = "BACKGROUND_JOB_ERROR";
    public static final String INTERRUPTED_CODE = "SERVICE_RESTARTED";
    public static final String TIMEOUT_CODE = "BACKGROUND_JOB_TIMEOUT";
    public static final String CANCELLED_CODE = "BACKGROUND_JOB_CANCELLED";
    public static final String TOOL_TIMEOUT_CODE = "tool_timeout";
    public static final String TOOL_CANCELLED_CODE = "tool_cancelled";
    public static final String TOOL_TIMEOUT_MESSAGE = "Tool execution timed out";
    public static final String TOOL_CANCELLED_MESSAGE = "Tool execution was cancelled";
    public static final long DEFAULT_TIMEOUT_SECONDS = 60L;
    /** Default deadline for a job after it is detached to background observation. */
    public static final long DETACHED_BACKGROUND_TIMEOUT_SECONDS = 24 * 60 * 60L;
    /** Explicit background tasks shown on the timeline and delivered once through a model notification. */
    public static final String DELIVERY_MODE_BACKGROUND = "BACKGROUND";
    /** Internal callback correlation rows used only by synchronous tool waits (no timeline, no notification). */
    public static final String DELIVERY_MODE_SYNC = "SYNC";
    /** Immediate tool receipt status when a callback-driven task has been dispatched or detached. */
    public static final String STATUS_RUNNING = "running";
    /** Model-facing receipt emitted when a running sync tool is moved to background observation. */
    public static final String DETACHED_RECEIPT_MESSAGE =
            "Task moved to background. The result will be delivered automatically; do not poll.";

    private BackgroundJobConstants() {
    }
}
