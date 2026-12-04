package com.buukle.agent.device.dtvo.enums;

/** Local task lifecycle status. */
public final class DeviceTaskStatus {

    public static final String PENDING = "PENDING";
    public static final String CLAIMED = "CLAIMED";
    public static final String RUNNING = "RUNNING";
    public static final String SUCCEEDED = "SUCCEEDED";
    public static final String FAILED = "FAILED";
    public static final String CANCELLED = "CANCELLED";
    public static final String EXPIRED = "EXPIRED";

    private DeviceTaskStatus() {
    }
}
