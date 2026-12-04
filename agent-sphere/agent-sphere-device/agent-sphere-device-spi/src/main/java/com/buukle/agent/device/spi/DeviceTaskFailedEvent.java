package com.buukle.agent.device.spi;

/** Emitted after a device task fails or is cancelled. */
public record DeviceTaskFailedEvent(
        Long taskId,
        Long tenantId,
        Long deviceId,
        Long connectionId,
        Long sessionId,
        Long superAgentId,
        Long threadId,
        String businessType,
        Long businessId,
        String errorCode,
        String errorMessage
) {
}
