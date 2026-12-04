package com.buukle.agent.device.spi;

/**
 * Emitted after a device task completes. The device module owns transport/state;
 * superagent owns outbound-message and business semantics.
 */
public record DeviceTaskCompletedEvent(
        Long taskId,
        Long tenantId,
        Long deviceId,
        Long connectionId,
        Long sessionId,
        Long superAgentId,
        Long threadId,
        String businessType,
        Long businessId,
        String text,
        String payloadJson
) {
}
