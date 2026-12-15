package com.buukle.agent.common.constant;

/** Shared constants for asynchronous background jobs and their notifications. */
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
    public static final long DEFAULT_TIMEOUT_SECONDS = 60L;
    /** Immediate tool receipt status when a callback-driven task has been dispatched. */
    public static final String STATUS_RUNNING = "running";

    private BackgroundJobConstants() {
    }
}
