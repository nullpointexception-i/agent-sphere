package com.buukle.agent.device.spi;

import java.util.Optional;

/** Superagent-facing task enqueue/cancel port. */
public interface DeviceTaskPort {

    Long enqueue(DeviceTaskCommand command);

    Optional<Long> findActiveByBusiness(String businessType, Long businessId);

    /** Latest active (PENDING/CLAIMED/RUNNING) device task for one agent thread, if any. */
    Optional<Long> findActiveByThread(Long threadId);

    /** Cancels all active device tasks of one agent thread and publishes stream cancellation. */
    void cancelActiveByThread(Long threadId);

    void cancelBySession(Long sessionId);
}
