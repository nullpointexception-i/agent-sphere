package com.buukle.agent.device.spi;

import java.util.Optional;

/** Superagent-facing device lookup/wake port; no device entities leak. */
public interface DeviceRuntimePort {

    Optional<DeviceConnectionRef> findOnlineForOwner(Long ownerUserId);

    Optional<DeviceConnectionRef> findById(Long connectionId);

    boolean isOnline(Long connectionId);

    void wake(Long connectionId);
}
