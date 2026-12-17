package com.buukle.agent.instance.dtvo.enums;

/** Persisted lifecycle of an asynchronous background job. */
public enum BackgroundJobStatus {
    RUNNING,
    SUCCEEDED,
    FAILED,
    TIMED_OUT,
    CANCELLED,
    INTERRUPTED;

    public boolean isTerminal() {
        return this != RUNNING;
    }

    public boolean notifiesModel() {
        return this == SUCCEEDED || this == FAILED || this == TIMED_OUT || this == CANCELLED;
    }

    public static boolean isTerminalCode(String code) {
        return code != null && !RUNNING.name().equals(code);
    }
}
