package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobNotificationPayload;
import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.kernel.port.vo.PreparedAttachment;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.util.json.JsonUtils;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** The notification must carry the screenshot image (by fileKey) so the model sees it. */
class BackgroundNotificationDeliveryServiceTest {

    @Test
    void attachesScreenshotFileFromTheJobResult() {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .resultJson("{\"success\":true,\"data\":{\"screenshot\":"
                        + "{\"fileKey\":\"shot-1\",\"contentType\":\"image/png\"}}}")
                .build();

        List<PreparedAttachment> attachments =
                BackgroundNotificationDeliveryService.screenshotAttachments(payload);

        assertEquals(List.of(new PreparedAttachment("shot-1", "image/png")), attachments);
    }

    @Test
    void ignoresResultsWithoutAScreenshot() {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .resultJson("{\"success\":true,\"data\":{\"url\":\"https://example.com/\"}}")
                .build();

        assertTrue(BackgroundNotificationDeliveryService.screenshotAttachments(payload).isEmpty());
    }

    @Test
    void ignoresMalformedResults() {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .resultJson("not-json")
                .build();

        assertTrue(BackgroundNotificationDeliveryService.screenshotAttachments(payload).isEmpty());
    }

    @Test
    void idleDeliveryStartsRunWithBackgroundPromptSource() {
        RunSpi runSpi = mock(RunSpi.class);
        SessionSpi sessionSpi = mock(SessionSpi.class);
        SessionInputManager inputManager = mock(SessionInputManager.class);
        RuntimeOrchestrator orchestrator = mock(RuntimeOrchestrator.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        BackgroundNotificationDeliveryService service = new BackgroundNotificationDeliveryService(
                runSpi, sessionSpi, inputManager, orchestrator, publisher,
                mock(com.buukle.agent.instance.spi.UserSpi.class));

        SessionVO session = new SessionVO();
        session.setId(1L);
        session.setTenantId(7L);
        session.setCreatedBy("user-1");
        session.setRunMode("WRITE");
        when(sessionSpi.getSession(1L)).thenReturn(session);
        when(runSpi.findActiveRun(1L)).thenReturn(null);
        RunVO created = new RunVO();
        created.setId(99L);
        when(runSpi.createRun(any())).thenReturn(created);

        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .sessionId(1L)
                .toolName("video_generate")
                .status("SUCCEEDED")
                .resultJson("{\"ok\":true}")
                .build();
        SessionNotificationVO notification = new SessionNotificationVO();
        notification.setNotificationId("n-1");
        notification.setSessionId(1L);
        notification.setPayloadJson(JsonUtils.toJson(payload));

        service.deliver(notification);

        ArgumentCaptor<CreateRunDTO> dto = ArgumentCaptor.forClass(CreateRunDTO.class);
        verify(runSpi).createRun(dto.capture());
        assertEquals("BACKGROUND", dto.getValue().getPromptSource());
        assertTrue(dto.getValue().getUserMessage().contains("job-1"));
        verify(orchestrator).asyncHandleUserMessage(eq(created), eq(1L), any(), any(), eq(false), any());
        // Leave tenant context clean for other tests.
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
    }

    @Test
    void idleCancellationStartsBackgroundRunToNotifySession() {
        RunSpi runSpi = mock(RunSpi.class);
        SessionSpi sessionSpi = mock(SessionSpi.class);
        SessionInputManager inputManager = mock(SessionInputManager.class);
        RuntimeOrchestrator orchestrator = mock(RuntimeOrchestrator.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        BackgroundNotificationDeliveryService service = new BackgroundNotificationDeliveryService(
                runSpi, sessionSpi, inputManager, orchestrator, publisher,
                mock(com.buukle.agent.instance.spi.UserSpi.class));
        SessionVO session = new SessionVO();
        session.setId(1L);
        session.setTenantId(7L);
        session.setCreatedBy("user-1");
        session.setRunMode("WRITE");
        when(sessionSpi.getSession(1L)).thenReturn(session);
        when(runSpi.findActiveRun(1L)).thenReturn(null);
        RunVO created = new RunVO();
        created.setId(98L);
        when(runSpi.createRun(any())).thenReturn(created);

        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .sessionId(1L)
                .toolName("video_generate")
                .status("CANCELLED")
                .resultSummary("Background task stopped by user")
                .build();
        SessionNotificationVO notification = new SessionNotificationVO();
        notification.setNotificationId("n-cancel");
        notification.setSessionId(1L);
        notification.setPayloadJson(JsonUtils.toJson(payload));

        service.deliver(notification);

        ArgumentCaptor<CreateRunDTO> dto = ArgumentCaptor.forClass(CreateRunDTO.class);
        verify(runSpi).createRun(dto.capture());
        assertEquals("BACKGROUND", dto.getValue().getPromptSource());
        assertTrue(dto.getValue().getUserMessage().contains("job-1"));
        assertTrue(dto.getValue().getUserMessage().contains("CANCELLED"));
        verify(orchestrator).asyncHandleUserMessage(eq(created), eq(1L), any(), any(), eq(false), any());
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
    }

    @Test
    void activeRunCancellationQueuesIntoActiveInbox() {
        RunSpi runSpi = mock(RunSpi.class);
        SessionSpi sessionSpi = mock(SessionSpi.class);
        SessionInputManager inputManager = mock(SessionInputManager.class);
        RuntimeOrchestrator orchestrator = mock(RuntimeOrchestrator.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        BackgroundNotificationDeliveryService service = new BackgroundNotificationDeliveryService(
                runSpi, sessionSpi, inputManager, orchestrator, publisher,
                mock(com.buukle.agent.instance.spi.UserSpi.class));
        SessionVO session = new SessionVO();
        session.setId(1L);
        session.setTenantId(7L);
        session.setCreatedBy("user-1");
        when(sessionSpi.getSessionShared(1L)).thenReturn(session);
        RunVO active = new RunVO();
        active.setId(5L);
        when(runSpi.findActiveRun(1L)).thenReturn(active);

        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .sessionId(1L)
                .toolName("video_generate")
                .status("CANCELLED")
                .resultSummary("Background task stopped by user")
                .build();
        SessionNotificationVO notification = new SessionNotificationVO();
        notification.setNotificationId("n-cancel-active");
        notification.setSessionId(1L);
        notification.setPayloadJson(JsonUtils.toJson(payload));

        service.deliver(notification);

        verify(inputManager).queue(eq(1L), contains("job-1"), isNull(), eq(false), any(), isNull());
        verify(runSpi, never()).createRun(any());
        verify(orchestrator, never()).asyncHandleUserMessage(any(), any(), any(), any(), anyBoolean());
        verify(orchestrator, never()).asyncHandleUserMessage(any(), any(), any(), any(), anyBoolean(), any());
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
    }
}
