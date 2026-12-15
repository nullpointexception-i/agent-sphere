package com.buukle.agent.tasks.dtvo.automation;

/** Frozen values for periodic task automations. */
public final class TaskAutomationConstants {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_PAUSED = "PAUSED";
    public static final String STATUS_CANCELLED = "CANCELLED";
    public static final String STATUS_COMPLETED = "COMPLETED";

    public static final String LOG_TRIGGERED = "TRIGGERED";
    public static final String LOG_SUCCEEDED = "SUCCEEDED";
    public static final String LOG_FAILED = "FAILED";
    public static final String LOG_SKIPPED = "SKIPPED";
    public static final String LOG_BLOCKED = "BLOCKED";

    public static final String MISFIRE_SKIP = "SKIP";
    public static final String MISFIRE_FIRE_ONCE = "FIRE_ONCE";

    public static final String BLOCK_SKIP = "SKIP";
    public static final String BLOCK_QUEUE = "QUEUE";

    public static final String ACTION_CREATE = "CREATE";
    public static final String ACTION_LIST = "LIST";
    public static final String ACTION_UPDATE = "UPDATE";
    public static final String ACTION_PAUSE = "PAUSE";
    public static final String ACTION_RESUME = "RESUME";
    public static final String ACTION_CANCEL = "CANCEL";

    public static final String DEFAULT_TIMEZONE = "Asia/Shanghai";
    public static final int MAX_NAME_LENGTH = 120;
    public static final int MAX_CRON_LENGTH = 120;
    public static final int MAX_PROMPT_LENGTH = 4000;
    public static final int MAX_TIMEZONE_LENGTH = 64;
    public static final int MAX_ERROR_LENGTH = 500;
    public static final int DEFAULT_NAME_MAX_LENGTH = 60;
    public static final int DEFAULT_PREVIEW_COUNT = 3;
    public static final int MAX_STATUS_LENGTH = 16;
    public static final int MAX_PREVIEW_COUNT = 10;

    private TaskAutomationConstants() {
    }
}
