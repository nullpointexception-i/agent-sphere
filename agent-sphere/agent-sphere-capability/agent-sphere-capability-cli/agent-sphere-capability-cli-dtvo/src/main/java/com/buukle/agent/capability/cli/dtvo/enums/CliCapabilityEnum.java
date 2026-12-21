package com.buukle.agent.capability.cli.dtvo.enums;

public final class CliCapabilityEnum {
    public static final String STATUS_ENABLED = "ENABLED";
    public static final String STATUS_DISABLED = "DISABLED";

    private CliCapabilityEnum() {
    }

    public static void assertValidStatus(String status) {
        if (!STATUS_ENABLED.equals(status) && !STATUS_DISABLED.equals(status)) {
            throw new IllegalArgumentException("Invalid CLI status: " + status);
        }
    }
}
