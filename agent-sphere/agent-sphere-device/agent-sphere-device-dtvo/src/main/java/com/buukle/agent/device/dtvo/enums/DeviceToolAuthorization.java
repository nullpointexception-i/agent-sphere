package com.buukle.agent.device.dtvo.enums;

/** Whether local tools on a device still require per-call approval. */
public enum DeviceToolAuthorization {
    PROMPT,
    ALLOW_ALL;

    public static DeviceToolAuthorization from(String value) {
        if (value == null || value.isBlank()) {
            return PROMPT;
        }
        try {
            return valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ignored) {
            return PROMPT;
        }
    }
}
