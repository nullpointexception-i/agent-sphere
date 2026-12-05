package com.buukle.agent.device.dtvo.enums;

/** Local driver state reported by the desktop. */
public enum DeviceDriverState {
    MISSING,
    DETECTED,
    AUTH_REQUIRED,
    READY,
    VERSION_MISMATCH,
    ERROR,
    UNKNOWN;

    public static DeviceDriverState from(String value) {
        if (value == null || value.isBlank()) {
            return UNKNOWN;
        }
        try {
            return valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ignored) {
            return UNKNOWN;
        }
    }

    public static boolean usable(String value) {
        DeviceDriverState state = from(value);
        return state == READY || state == VERSION_MISMATCH;
    }
}
