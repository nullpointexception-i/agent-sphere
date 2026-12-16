package com.buukle.agent.instance.dtvo.enums;

import com.buukle.agent.common.constant.ActiveInputMode;

/** Persisted lifecycle of one active-run input message. */
public enum InputMessageStatus {
    /** Persisted and waiting for a consumption boundary or dispatch. */
    PENDING,
    /** Claimed by the runner or dispatcher (guarded by a claim lease). */
    DISPATCHING,
    /** Injected into a run or used to start a new run. */
    CONSUMED,
    /** Explicitly withdrawn by the user while still pending. */
    WITHDRAWN,
    /** Cancelled by a newer interrupt or an explicit session/run stop. */
    CANCELLED,
    /** Dispatch failed after retries. */
    FAILED;

    public boolean isTerminal() {
        return this == CONSUMED || this == WITHDRAWN || this == CANCELLED || this == FAILED;
    }

    public static InputMessageStatus from(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String normalized = value.trim().toUpperCase(java.util.Locale.ROOT);
        for (InputMessageStatus status : values()) {
            if (status.name().equals(normalized)) {
                return status;
            }
        }
        return null;
    }

    public static String modeValue(ActiveInputMode mode) {
        return mode != null ? mode.name() : ActiveInputMode.DEFAULT.name();
    }
}
