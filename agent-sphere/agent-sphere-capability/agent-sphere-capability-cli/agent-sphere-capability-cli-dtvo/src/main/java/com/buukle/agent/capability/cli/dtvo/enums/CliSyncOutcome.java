package com.buukle.agent.capability.cli.dtvo.enums;

/** Outcome of one installed CLI copy in one auto-sync round. */
public enum CliSyncOutcome {
    UPDATED,
    SOURCE_GONE,
    VERSION_NOT_AHEAD,
    CONCURRENT_UPDATE
}
