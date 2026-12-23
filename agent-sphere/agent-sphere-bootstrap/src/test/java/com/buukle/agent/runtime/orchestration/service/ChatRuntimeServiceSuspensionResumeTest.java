package com.buukle.agent.runtime.orchestration.service;

import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.repository.AgentPendingClarificationMapper;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.ToolCallStatus;
import com.buukle.agent.runtime.kernel.runner.SessionRunner;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.kernel.service.ToolApprovalService;
import com.buukle.agent.runtime.orchestration.handler.TimelineRecorder;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatRuntimeServiceSuspensionResumeTest {

    @Mock
    RuntimeOrchestrator orchestrator;
    @Mock
    RunSpi runSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    ApplicationEventPublisher eventPublisher;
    @Mock
    AgentPendingClarificationMapper clarificationMapper;
    @Mock
    SessionRunner sessionRunner;
    @Mock
    TimelineRecorder timelineRecorder;
    @Mock
    ChatAttachmentService chatAttachmentService;
    @Mock
    PendingWaitSpi pendingWaitSpi;

    ChatRuntimeService service;

    @BeforeEach
    void setUp() {
        service = new ChatRuntimeService(orchestrator, runSpi, sessionSpi,
                mock(com.buukle.agent.instance.spi.UserSpi.class), eventPublisher,
                clarificationMapper, sessionRunner, timelineRecorder, chatAttachmentService, pendingWaitSpi,
                mock(ToolApprovalService.class), mock(SessionInputManager.class),
                mock(com.buukle.agent.runtime.orchestration.pipeline.RuntimeValidator.class),
                mock(com.buukle.agent.runtime.kernel.service.ReasoningEffortResolver.class),
                mock(com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer.class),
                mock(com.buukle.agent.runtime.kernel.service.CompactionService.class),
                mock(com.buukle.agent.common.mcp.SessionUserTokenStore.class),
                mock(com.buukle.agent.instance.spi.BackgroundJobSpi.class),
                mock(com.buukle.agent.instance.spi.ActiveInputModeSpi.class));
        AuthContext.setSuperAdmin(true);
        SessionVO session = new SessionVO();
        session.setId(1L);
        session.setTenantId(1L);
        session.setCreatedBy("tester");
        session.setSessionType(SessionType.CONSOLE);
        lenient().when(sessionSpi.getSession(1L)).thenReturn(session);
    }

    @AfterEach
    void tearDown() {
        AuthContext.setSuperAdmin(false);
    }

    private static PendingWaitVO wait(long id, long runId, String callId, String kind) {
        PendingWaitVO w = new PendingWaitVO();
        w.setId(id);
        w.setSessionId(1L);
        w.setRunId(runId);
        w.setCallId(callId);
        w.setKind(kind);
        w.setWaitMs(1000);
        w.setStatus(WaitConstants.READY_STATUS);
        w.setReason("job/thing");
        return w;
    }

    @Test
    void allPolicy_fillsSiblingWaitResultWithItsOwnResolvedArtifact() {
        RunVO run = new RunVO();
        run.setId(7L);
        run.setSessionId(1L);
        run.setStatus(RunStatus.WAITING.name());
        run.setCreatedBy("tester");
        run.setModelRouteId(3L);
        when(runSpi.getRun(7L)).thenReturn(run);
        when(sessionRunner.isRunCancelled(7L)).thenReturn(false);
        when(sessionRunner.isSessionCancelled(1L)).thenReturn(false);

        RunSuspensionVO suspension = new RunSuspensionVO();
        suspension.setId(5L);
        suspension.setSessionId(1L);
        suspension.setRunId(7L);
        suspension.setJoinPolicy(RunSuspensionConstants.JOIN_ALL);
        suspension.setExecutionFence(4L);

        PendingWaitVO trigger = wait(1L, 7L, "call-trigger", WaitConstants.KIND_WAIT);
        PendingWaitVO sibling = wait(2L, 7L, "call-sibling", WaitConstants.KIND_WAIT);
        when(pendingWaitSpi.listBySuspension(5L)).thenReturn(List.of(trigger, sibling));

        service.applySuspensionResume(suspension, trigger);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, org.mockito.Mockito.times(2)).publishEvent(captor.capture());
        boolean siblingFilled = captor.getAllValues().stream()
                .filter(RuntimeEventVO.class::isInstance)
                .map(RuntimeEventVO.class::cast)
                .map(RuntimeEventVO::getData)
                .anyMatch(d -> d.getPublishId() != null && d.getPublishId().contains("call-sibling")
                        && d.getArtifact() != null && d.getArtifact().contains("elapsed_ms")
                        && Long.valueOf(4L).equals(d.getExecutionFence()));
        assertTrue(siblingFilled, "ALL policy must fill sibling wait result with its resolved elapsed artifact and fence");
        verify(orchestrator).asyncHandleSuspensionResume(eq(run), eq(1L), any(), eq(3L),
                anyBoolean(), any(), eq(5L), eq(4L));
    }

    @Test
    void anyPolicy_marksSiblingResultSuperseded() {
        RunVO run = new RunVO();
        run.setId(7L);
        run.setSessionId(1L);
        run.setStatus(RunStatus.WAITING.name());
        run.setCreatedBy("tester");
        run.setModelRouteId(3L);
        when(runSpi.getRun(7L)).thenReturn(run);
        when(sessionRunner.isRunCancelled(7L)).thenReturn(false);
        when(sessionRunner.isSessionCancelled(1L)).thenReturn(false);

        RunSuspensionVO suspension = new RunSuspensionVO();
        suspension.setId(5L);
        suspension.setSessionId(1L);
        suspension.setRunId(7L);
        suspension.setJoinPolicy(RunSuspensionConstants.JOIN_ANY);
        suspension.setExecutionFence(4L);

        PendingWaitVO trigger = wait(1L, 7L, "call-trigger", WaitConstants.KIND_WAIT);
        PendingWaitVO sibling = wait(2L, 7L, "call-sibling", WaitConstants.KIND_WAIT);
        when(pendingWaitSpi.listBySuspension(5L)).thenReturn(List.of(trigger, sibling));

        service.applySuspensionResume(suspension, trigger);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, org.mockito.Mockito.times(2)).publishEvent(captor.capture());
        boolean siblingSuperseded = captor.getAllValues().stream()
                .filter(RuntimeEventVO.class::isInstance)
                .map(RuntimeEventVO.class::cast)
                .map(RuntimeEventVO::getData)
                .anyMatch(d -> d.getPublishId() != null && d.getPublishId().contains("call-sibling")
                        && WaitConstants.SUPERSEDED_RESULT.equals(d.getArtifact()));
        assertTrue(siblingSuperseded);
    }
}
