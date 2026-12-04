package com.buukle.agent.superagent.service;

import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.event.ApprovalDecidedPayload;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.device.service.impl.DesktopApprovalStreamNotifier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class DesktopApprovalStreamNotifierTest {

    @Mock
    private DeviceConnectionStreamService streamService;

    @Test
    void pushesDecisionToOwningDevice() {
        DesktopApprovalStreamNotifier notifier = new DesktopApprovalStreamNotifier(streamService);

        notifier.notifyDecided("dev-1", 42L, "APPROVED");

        ArgumentCaptor<DeviceConnectionStreamEvent> captor =
                ArgumentCaptor.forClass(DeviceConnectionStreamEvent.class);
        verify(streamService).publish(eq(42L), captor.capture());
        DeviceConnectionStreamEvent event = captor.getValue();
        assertEquals("approval_decided", event.getType());
        assertEquals("APPROVED", event.getStatus());
        assertEquals("dev-1",
                ((ApprovalDecidedPayload) event.getPayload()).getApprovalId());
    }

    @Test
    void ignoresApprovalWithoutDevice() {
        DesktopApprovalStreamNotifier notifier = new DesktopApprovalStreamNotifier(streamService);

        notifier.notifyDecided("dev-1", null, "DENIED");

        verifyNoInteractions(streamService);
    }
}
