package com.buukle.agent.device.service.event;

import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;

import java.io.Serializable;

/** Payload of {@code tool_authorization_changed}. */
public record ToolAuthorizationChangedPayload(
        DeviceToolAuthorization toolAuthorization
) implements Serializable {
}
