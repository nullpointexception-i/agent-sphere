package com.buukle.agent.device.spi;

/** Lightweight connection reference for agent-side dispatch decisions. */
public record DeviceConnectionRef(
        Long connectionId,
        Long deviceId,
        Long ownerUserId,
        String connectionKind,
        String status
) {
}
