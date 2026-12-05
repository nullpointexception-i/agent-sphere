package com.buukle.agent.device.dtvo;

import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;

import java.time.LocalDateTime;

/** Shared presence thresholds for devices and connections. */
public final class DevicePresence {

    public static final int HEARTBEAT_INTERVAL_SECONDS = 20;
    public static final int ONLINE_TTL_SECONDS = 90;

    public static boolean online(String status, LocalDateTime lastSeenAt, LocalDateTime now) {
        return DeviceConnectionStatus.ACTIVE.equals(status)
                && lastSeenAt != null
                && lastSeenAt.isAfter(now.minusSeconds(ONLINE_TTL_SECONDS));
    }

    private DevicePresence() {
    }
}
