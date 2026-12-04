package com.buukle.agent.im.service;

import com.buukle.agent.common.approval.ToolApprovalSource;
import com.buukle.agent.im.dtvo.enums.ImStreamEventType;
import com.buukle.agent.im.dtvo.vo.ImStreamEvent;
import com.buukle.agent.im.service.impl.ImApprovalChangedPublisher;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ImApprovalChangedPublisherTest {

    @Mock
    private ImStreamService streamService;
    @Mock
    private ImConversationService conversationService;

    @Test
    void publishesApprovalChangeOnUserStream() {
        ImApprovalChangedPublisher publisher = new ImApprovalChangedPublisher(streamService, conversationService);
        when(conversationService.findConversationIdByThread(19L)).thenReturn(88L);

        publisher.publishApprovalChanged(7L, "dev-1", "APPROVED",
                ToolApprovalSource.DESKTOP.name(), 11L, "ROUTER", 19L);

        ArgumentCaptor<ImStreamEvent> captor = ArgumentCaptor.forClass(ImStreamEvent.class);
        verify(streamService).publish(eq(7L), captor.capture());
        ImStreamEvent event = captor.getValue();
        assertEquals(ImStreamEventType.APPROVAL_CHANGED, event.getType());
        assertEquals("dev-1", event.getResourceId());
        assertEquals("APPROVED", event.getResourceStatus());
        assertEquals(ToolApprovalSource.DESKTOP.name(), event.getSource());
        assertEquals("CONVERSATION", event.getTargetType());
        assertEquals(88L, event.getTargetId());
    }

    @Test
    void ignoresMissingUser() {
        ImApprovalChangedPublisher publisher = new ImApprovalChangedPublisher(streamService, conversationService);

        publisher.publishApprovalChanged(null, "dev-1", "PENDING",
                ToolApprovalSource.CLOUD.name(), 11L, "CONSOLE", null);

        verifyNoInteractions(streamService);
    }
}
