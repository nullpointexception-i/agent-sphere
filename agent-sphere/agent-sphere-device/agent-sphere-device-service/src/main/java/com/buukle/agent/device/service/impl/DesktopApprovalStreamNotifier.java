package com.buukle.agent.device.service.impl;

import com.buukle.agent.instance.spi.ApprovalNotificationPort;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.event.ApprovalDecidedPayload;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/** Pushes desktop approval decisions over the device SSE channel. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DesktopApprovalStreamNotifier implements ApprovalNotificationPort {

    static final String EVENT_DECIDED = "approval_decided";

    private final DeviceConnectionStreamService streamService;

    @Override
    public void notifyDecided(String approvalId, Long connectionId, String status) {
        if (approvalId == null || connectionId == null) {
            return;
        }
        streamService.publish(connectionId,
                new DeviceConnectionStreamEvent(EVENT_DECIDED, null, status,
                        new ApprovalDecidedPayload(approvalId, status)));
        log.debug("Desktop approval decision pushed: approval={}, connection={}, status={}",
                approvalId, connectionId, status);
    }
}
