package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.instance.spi.ApprovalNotificationPort;
import com.buukle.agent.superagent.service.LocalRuntimeStreamService;
import com.buukle.agent.superagent.service.event.ApprovalDecidedPayload;
import com.buukle.agent.superagent.service.event.LocalRuntimeStreamEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/** Pushes desktop approval decisions over the device SSE channel. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DesktopApprovalStreamNotifier implements ApprovalNotificationPort {

    static final String EVENT_DECIDED = "approval_decided";

    private final LocalRuntimeStreamService streamService;

    @Override
    public void notifyDecided(String approvalId, Long deviceId, String status) {
        if (approvalId == null || deviceId == null) {
            return;
        }
        streamService.publish(deviceId,
                new LocalRuntimeStreamEvent(EVENT_DECIDED, null, status,
                        new ApprovalDecidedPayload(approvalId, status)));
        log.debug("Desktop approval decision pushed: approval={}, device={}, status={}",
                approvalId, deviceId, status);
    }
}
