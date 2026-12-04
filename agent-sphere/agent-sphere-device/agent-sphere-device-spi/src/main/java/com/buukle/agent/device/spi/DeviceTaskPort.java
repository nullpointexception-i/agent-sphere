package com.buukle.agent.device.spi;

import java.util.Optional;

/** Superagent-facing task enqueue/cancel port. */
public interface DeviceTaskPort {

    Long enqueue(DeviceTaskCommand command);

    Optional<Long> findActiveByBusiness(String businessType, Long businessId);

    void cancelBySession(Long sessionId);
}
