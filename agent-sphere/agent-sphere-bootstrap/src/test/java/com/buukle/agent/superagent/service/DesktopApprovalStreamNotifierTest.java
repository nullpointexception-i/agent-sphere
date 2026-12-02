package com.buukle.agent.superagent.service;

import com.buukle.agent.superagent.service.event.ApprovalDecidedPayload;
import com.buukle.agent.superagent.service.event.LocalRuntimeStreamEvent;
import com.buukle.agent.superagent.service.impl.DesktopApprovalStreamNotifier;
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
    private LocalRuntimeStreamService streamService;

    @Test
    void pushesDecisionToOwningDevice() {
        DesktopApprovalStreamNotifier notifier = new DesktopApprovalStreamNotifier(streamService);

        notifier.notifyDecided("dev-1", 42L, "APPROVED");

        ArgumentCaptor<LocalRuntimeStreamEvent> captor =
                ArgumentCaptor.forClass(LocalRuntimeStreamEvent.class);
        verify(streamService).publish(eq(42L), captor.capture());
        LocalRuntimeStreamEvent event = captor.getValue();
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
