package com.buukle.agent.device.spi;

import java.util.List;

/** Generic task envelope accepted by the device context. */
public record DeviceTaskCommand(
        Long tenantId,
        Long sessionId,
        Long threadId,
        Long deviceId,
        Long connectionId,
        Long superAgentId,
        String businessType,
        Long businessId,
        String title,
        String payloadJson,
        Long lastSeq,
        long timeoutSeconds,
        String createdBy,
        List<Long> deliveryIds
) {
}
