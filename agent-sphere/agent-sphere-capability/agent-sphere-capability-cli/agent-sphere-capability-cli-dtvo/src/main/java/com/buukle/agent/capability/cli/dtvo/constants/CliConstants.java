package com.buukle.agent.capability.cli.dtvo.constants;

public final class CliConstants {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String AUTO_UPDATE_OPERATOR = "cli-auto-update";
    public static final String CONFIG_CLI_AUTO_UPDATE_ENABLED = "cli.auto-update-enabled";
    public static final String CONFIG_CLI_SYNC_LOG_RETENTION_DAYS = "cli.sync-log-retention-days";
    public static final String CONFIG_TRUE = "true";
    public static final int DEFAULT_SYNC_LOG_RETENTION_DAYS = 30;
    public static final int DEFAULT_SYNC_BATCH_SIZE = 100;
    public static final int MAX_SKIP_DETAIL_ITEMS = 100;
    public static final int MAX_SYNC_RUN_RECORDS = 200;

    private CliConstants() {
    }
}
