package com.buukle.agent.runtime.orchestration.service;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentPendingClarification;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.repository.AgentPendingClarificationMapper;
import com.buukle.agent.instance.spi.ActiveInputModeSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.common.mcp.SessionUserTokenStore;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.runner.SessionRunner;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import com.buukle.agent.runtime.kernel.service.ReasoningEffortResolver;
import com.buukle.agent.runtime.kernel.service.ToolApprovalService;
import com.buukle.agent.runtime.orchestration.handler.TimelineRecorder;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.runtime.orchestration.pipeline.RuntimeValidator;
import com.buukle.agent.instance.dtvo.dto.ResolveClarificationsDTO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatRuntimeServiceStateTest {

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
    @Mock
    ToolApprovalService toolApprovalService;
    @Mock
    SessionInputManager inputManager;
    @Mock
    BackgroundJobSpi backgroundJobSpi;
    @Mock
    RunSuspensionSpi runSuspensionSpi;

    ChatRuntimeService service;

    @BeforeEach
    void setUp() {
        service = new ChatRuntimeService(orchestrator, runSpi, sessionSpi,
                mock(com.buukle.agent.instance.spi.UserSpi.class), eventPublisher,
                clarificationMapper, sessionRunner, timelineRecorder, chatAttachmentService, pendingWaitSpi,
                toolApprovalService, inputManager, mock(RuntimeValidator.class),
                mock(ReasoningEffortResolver.class), mock(LlmRequestConfigurer.class),
                mock(CompactionService.class), mock(SessionUserTokenStore.class),
                backgroundJobSpi, mock(ActiveInputModeSpi.class));
        ReflectionTestUtils.setField(service, "runSuspensionSpi", runSuspensionSpi);
        AuthContext.setSuperAdmin(true);
        SessionVO session = new SessionVO();
        session.setId(1L);
        session.setTenantId(1L);
        session.setCreatedBy("tester");
        session.setSessionType(SessionType.CONSOLE);
        lenient().when(sessionSpi.getSession(1L)).thenReturn(session);
        lenient().when(clarificationMapper.selectList(any())).thenReturn(List.of());
    }

    @AfterEach
    void tearDown() {
        AuthContext.setSuperAdmin(false);
    }

    private static RunVO run(long id, String status) {
        RunVO run = new RunVO();
        run.setId(id);
        run.setSessionId(1L);
        run.setStatus(status);
        run.setCreatedBy("tester");
        run.setModelRouteId(3L);
        return run;
    }

    private static AgentPendingClarification clarification(String id, String runId) {
        AgentPendingClarification c = new AgentPendingClarification();
        c.setClarificationId(id);
        c.setRunId(runId == null ? null : Long.valueOf(runId));
        c.setSessionId(1L);
        c.setTitle("Question");
        c.setType("input");
        return c;
    }

    @Test
    void applySuspensionResume_guardsAndJobWaitAndRetryPaths() {
        assertThrows(IllegalArgumentException.class, () -> service.applySuspensionResume(null, null));
        PendingWaitVO wait = new PendingWaitVO();
        wait.setId(1L);
        wait.setKind(WaitConstants.KIND_WAIT);
        RunSuspensionVO suspension = new RunSuspensionVO();
        suspension.setId(5L);
        suspension.setSessionId(1L);
        suspension.setRunId(7L);
        suspension.setExecutionFence(4L);

        when(sessionRunner.isRunCancelled(7L)).thenReturn(true);
        assertThrows(IllegalStateException.class, () -> service.applySuspensionResume(suspension, wait));
        verify(runSuspensionSpi).cancelOpenForRun(7L, "cancelled before resume");

        when(sessionRunner.isRunCancelled(7L)).thenReturn(false);
        when(sessionRunner.isSessionCancelled(1L)).thenReturn(false);
        when(runSpi.getRun(7L)).thenReturn(null);
        assertThrows(IllegalStateException.class, () -> service.applySuspensionResume(suspension, wait));

        RunVO run = run(7L, "WAITING");
        when(runSpi.getRun(7L)).thenReturn(run);
        when(pendingWaitSpi.listBySuspension(5L)).thenReturn(List.of());
        wait.setRunId(7L);
        wait.setCallId("call-wait");
        wait.setWaitMs(1000);
        service.applySuspensionResume(suspension, wait);
        verify(orchestrator).asyncHandleSuspensionResume(eq(run), eq(1L), anyString(), eq(3L),
                eq(true), any(), eq(5L), eq(4L));
        verify(sessionSpi).touchSession(1L);
    }

    @Test
    void applySuspensionResume_clarificationAndApprovalAndRetry() {
        when(sessionRunner.isRunCancelled(7L)).thenReturn(false);
        when(sessionRunner.isSessionCancelled(1L)).thenReturn(false);
        RunVO run = run(7L, "RUNNING");
        when(runSpi.getRun(7L)).thenReturn(run);
        RunSuspensionVO suspension = new RunSuspensionVO();
        suspension.setId(5L);
        suspension.setSessionId(1L);
        suspension.setRunId(7L);
        suspension.setExecutionFence(4L);

        PendingWaitVO clarification = new PendingWaitVO();
        clarification.setId(1L);
        clarification.setKind(WaitConstants.KIND_CLARIFICATION);
        clarification.setResultJson(null);
        when(pendingWaitSpi.listBySuspension(5L)).thenReturn(List.of());
        service.applySuspensionResume(suspension, clarification);
        verify(orchestrator).asyncHandleSuspensionResume(eq(run), eq(1L), anyString(), eq(3L),
                eq(true), any(), eq(5L), eq(4L));

        PendingWaitVO approval = new PendingWaitVO();
        approval.setId(2L);
        approval.setKind(WaitConstants.KIND_TOOL_APPROVAL);
        approval.setReason("approval-1");
        service.applySuspensionResume(suspension, approval);
        verify(orchestrator).asyncResumeToolApproval(run, 1L, "approval-1", 5L, 4L);

        PendingWaitVO retry = new PendingWaitVO();
        retry.setId(3L);
        retry.setKind(WaitConstants.KIND_LLM_RETRY);
        when(timelineRecorder.markRetryResumed(1L, 7L))
                .thenReturn(new TimelineRecorder.RunStatusRow(9L, "resumed"));
        service.applySuspensionResume(suspension, retry);
        verify(orchestrator).asyncResumeForRetry(run, 1L, 5L, 4L);
        verify(eventPublisher, org.mockito.Mockito.atLeastOnce()).publishEvent(any(RuntimeEventVO.class));

        when(timelineRecorder.markRetryResumed(1L, 7L)).thenReturn(null);
        service.applySuspensionResume(suspension, retry);
    }

    @Test
    void resumeFromClarification_idempotentAndNotFoundAndActiveSuspension() {
        AgentPendingClarification answered = clarification("c1", "7");
        answered.setUserResponse("yes");
        when(clarificationMapper.selectOne(any())).thenReturn(null, answered);
        ChatMessageResponseVO idem = service.resumeFromClarification(1L, 7L, "yes", null);
        assertEquals(7L, idem.getRunId());

        when(clarificationMapper.selectOne(any())).thenReturn(null, (AgentPendingClarification) null);
        assertThrows(BizException.class, () -> service.resumeFromClarification(1L, 7L, "yes", "c1"));

        AgentPendingClarification pending = clarification("c2", "7");
        when(clarificationMapper.selectOne(any())).thenReturn(pending);
        RunVO awaiting = run(7L, "AWAITING_USER");
        when(runSpi.getRun(7L)).thenReturn(awaiting);
        RunSuspensionVO susp = new RunSuspensionVO();
        susp.setId(5L);
        susp.setKind(RunSuspensionConstants.KIND_CLARIFICATION);
        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(susp);
        when(pendingWaitSpi.triggerClarificationReady(5L, "c2", "yes")).thenReturn(true);
        ChatMessageResponseVO ok = service.resumeFromClarification(1L, 7L, "yes", "c2");
        assertEquals(7L, ok.getRunId());
        verify(runSpi, never()).updateRun(any());
        verify(eventPublisher, org.mockito.Mockito.atLeastOnce()).publishEvent(any(Object.class));

        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(null);
        ChatMessageResponseVO fallback = service.resumeFromClarification(1L, 7L, "yes", "c2");
        assertEquals(7L, fallback.getRunId());
        verify(runSpi).updateRun(awaiting);
        verify(orchestrator).asyncHandleUserMessage(eq(awaiting), eq(1L), anyString(), eq(3L), eq(true));
    }

    @Test
    void resumeFromClarification_forkWhenRunNotAwaiting() {
        when(clarificationMapper.selectOne(any())).thenReturn(clarification("c1", "7"));
        when(runSpi.getRun(7L)).thenReturn(run(7L, "COMPLETED"));
        RunVO created = run(8L, "PENDING");
        when(runSpi.createRun(any())).thenReturn(created);
        ChatMessageResponseVO response = service.resumeFromClarification(1L, 7L, "yes", "c1");
        assertEquals(8L, response.getRunId());
        verify(orchestrator).asyncHandleUserMessage(eq(created), eq(1L), anyString(), eq(null), eq(true));
    }

    @Test
    void resolveClarifications_validationAndTerminalOrphanCleanupAndFallbackResume() {
        when(clarificationMapper.selectList(any())).thenReturn(List.of());
        assertEquals(7L, service.resolveClarifications(1L, 7L, null).getRunId());

        AgentPendingClarification row = clarification("c1", "7");
        when(clarificationMapper.selectList(any())).thenReturn(List.of(row));
        when(runSpi.getRun(7L)).thenReturn(run(7L, "AWAITING_USER"));
        assertThrows(BizException.class, () -> service.resolveClarifications(1L, 7L, null));
        ResolveClarificationsDTO empty = new ResolveClarificationsDTO();
        assertThrows(BizException.class, () -> service.resolveClarifications(1L, 7L, empty));
        ResolveClarificationsDTO blankAnswer = new ResolveClarificationsDTO();
        ResolveClarificationsDTO.Answer blank = new ResolveClarificationsDTO.Answer();
        blank.setClarificationId("c1");
        blank.setText("  ");
        blankAnswer.setAnswers(List.of(blank));
        assertThrows(BizException.class, () -> service.resolveClarifications(1L, 7L, blankAnswer));

        ResolveClarificationsDTO selected = new ResolveClarificationsDTO();
        ResolveClarificationsDTO.Answer a1 = new ResolveClarificationsDTO.Answer();
        a1.setClarificationId("c1");
        a1.setSelected(List.of("A"));
        ResolveClarificationsDTO.Answer a2 = new ResolveClarificationsDTO.Answer();
        a2.setClarificationId("c1");
        a2.setText("free");
        selected.setAnswers(List.of(a1, a2));

        // Terminal run + orphan row: dismiss it and never create a new run from stale UI state.
        when(runSpi.getRun(7L)).thenReturn(run(7L, "COMPLETED"));
        assertEquals(7L, service.resolveClarifications(1L, 7L, selected).getRunId());
        assertEquals(com.buukle.agent.runtime.kernel.constants.ChatClarification
                .CLARIFICATION_RESPONSE_DISMISSED, row.getUserResponse());
        verify(runSpi, never()).createRun(any());

        // Active run without a suspension condition: fallback direct resume still works.
        AgentPendingClarification row2 = clarification("c2", "7");
        when(clarificationMapper.selectList(any())).thenReturn(List.of(row, row2));
        ResolveClarificationsDTO.Answer b = new ResolveClarificationsDTO.Answer();
        b.setClarificationId("c2");
        b.setText("only-text");
        ResolveClarificationsDTO.Answer c = new ResolveClarificationsDTO.Answer();
        c.setClarificationId("c1");
        c.setSelected(List.of());
        c.setText("both");
        ResolveClarificationsDTO multi = new ResolveClarificationsDTO();
        multi.setAnswers(List.of(c, b));
        when(runSpi.getRun(7L)).thenReturn(run(7L, "AWAITING_USER"));
        assertEquals(7L, service.resolveClarifications(1L, 7L, multi).getRunId());
        verify(orchestrator, org.mockito.Mockito.atLeastOnce())
                .asyncHandleUserMessage(any(RunVO.class), eq(1L), anyString(), any(), eq(true));
    }

    @Test
    void resolveClarifications_withOpenSuspensionTriggersAllWaitConditionsAndPublishesReady() {
        AgentPendingClarification row1 = clarification("c1", "7");
        row1.setTitle("Q1");
        AgentPendingClarification row2 = clarification("c2", "7");
        row2.setTitle("Q2");
        when(clarificationMapper.selectList(any())).thenReturn(List.of(row1, row2));
        when(runSpi.getRun(7L)).thenReturn(run(7L, "AWAITING_USER"));
        RunSuspensionVO suspension = new RunSuspensionVO();
        suspension.setId(5L);
        suspension.setKind(RunSuspensionConstants.KIND_CLARIFICATION);
        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(suspension);
        when(pendingWaitSpi.triggerClarificationReady(eq(5L), eq("c1"), anyString())).thenReturn(true);
        when(pendingWaitSpi.triggerClarificationReady(eq(5L), eq("c2"), anyString())).thenReturn(true);

        ResolveClarificationsDTO dto = new ResolveClarificationsDTO();
        ResolveClarificationsDTO.Answer a1 = new ResolveClarificationsDTO.Answer();
        a1.setClarificationId("c1");
        a1.setSelected(List.of("A"));
        ResolveClarificationsDTO.Answer a2 = new ResolveClarificationsDTO.Answer();
        a2.setClarificationId("c2");
        a2.setText("free");
        dto.setAnswers(List.of(a1, a2));

        assertEquals(7L, service.resolveClarifications(1L, 7L, dto).getRunId());

        org.mockito.ArgumentCaptor<String> combined = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(pendingWaitSpi).triggerClarificationReady(eq(5L), eq("c1"), combined.capture());
        verify(pendingWaitSpi).triggerClarificationReady(eq(5L), eq("c2"), anyString());
        assertTrue(combined.getValue().contains("Q: Q1"));
        assertTrue(combined.getValue().contains("A: A"));
        assertTrue(combined.getValue().contains("Q: Q2"));
        assertTrue(combined.getValue().contains("A: free"));
        verify(eventPublisher).publishEvent(any(com.buukle.agent.common.event.SuspensionReadyEvent.class));
        verify(orchestrator, never()).asyncHandleUserMessage(any(), anyLong(), anyString(), any(), anyBoolean());
        verify(runSpi, never()).updateRun(any());
    }

    @Test
    void pendingClarifications_returnsEmptyWithoutActiveRun() {
        when(runSpi.findActiveRun(1L)).thenReturn(null);
        assertTrue(service.pendingClarifications(1L).isEmpty());
        verify(clarificationMapper, never()).selectList(any());
    }

    @Test
    void resolveToolApproval_validationAndSuspensionAndFallback() {
        assertThrows(BizException.class, () -> service.resolveToolApproval(1L, 7L, "a", List.of()));
        ToolApprovalVO approval = new ToolApprovalVO();
        approval.setApprovalId("a1");
        approval.setRunId(7L);
        approval.setSessionId(1L);
        approval.setStatus(ToolApprovalState.PENDING);
        when(toolApprovalService.getByApprovalId("a1")).thenReturn(approval);
        when(toolApprovalService.resolve(1L, 7L, "a1", List.of(), "tester")).thenReturn(false);
        assertThrows(BizException.class, () -> service.resolveToolApproval(1L, 7L, "a1", List.of(), "tester"));
        when(toolApprovalService.resolve(1L, 7L, "a1", List.of(), "tester")).thenReturn(true);
        RunVO awaiting = run(7L, "AWAITING_USER");
        when(runSpi.getRun(7L)).thenReturn(awaiting);
        RunSuspensionVO susp = new RunSuspensionVO();
        susp.setId(5L);
        susp.setKind(RunSuspensionConstants.KIND_TOOL_APPROVAL);
        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(susp);
        when(pendingWaitSpi.triggerApprovalReady(5L, "a1", WaitConstants.OUTCOME_APPROVED, "a1"))
                .thenReturn(true);
        service.resolveToolApproval(1L, 7L, "a1", List.of(), "tester");
        verify(runSpi, never()).updateRun(any());

        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(null);
        service.resolveToolApproval(1L, 7L, "a1", List.of(), "tester");
        assertEquals(RunStatus.RUNNING.name(), awaiting.getStatus());
        verify(orchestrator).asyncResumeToolApproval(awaiting, 1L, "a1");

        approval.setStatus(ToolApprovalState.APPROVED);
        when(runSpi.getRun(7L)).thenReturn(null);
        service.resolveToolApproval(1L, 7L, "a1", List.of(), "tester");

        approval.setStatus(ToolApprovalState.DENIED);
        assertThrows(BizException.class, () -> service.resolveToolApproval(1L, 7L, "a1", List.of(), "tester"));
    }

    @Test
    void stopRun_branchesForMissingParkedFalseRunningCancellingAndFallback() {
        service.stopRun(1L, 99L);
        when(runSpi.getRun(99L)).thenReturn(null);
        service.stopRun(1L, 99L);

        RunVO waiting = run(7L, "WAITING");
        when(runSpi.getRun(7L)).thenReturn(waiting);
        when(runSpi.cancelIfActive(7L)).thenReturn(false);
        service.stopRun(1L, 7L);
        verify(toolApprovalService).cancelByRunId(7L);
        verify(eventPublisher, never()).publishEvent(any());

        AgentPendingClarification pending = clarification("c1", "7");
        when(runSpi.cancelIfActive(7L)).thenReturn(true);
        when(clarificationMapper.selectList(any())).thenReturn(List.of(pending));
        when(pendingWaitSpi.cancelPendingByRunId(7L)).thenReturn(2);
        service.stopRun(1L, 7L);
        verify(runSuspensionSpi).cancelOpenForRun(7L, "USER_STOP");
        verify(eventPublisher, org.mockito.Mockito.atLeastOnce()).publishEvent(any(RuntimeEventVO.class));
        assertEquals(com.buukle.agent.runtime.kernel.constants.ChatClarification
                .CLARIFICATION_RESPONSE_DISMISSED, pending.getUserResponse());

        RunVO running = run(8L, "RUNNING");
        when(runSpi.getRun(8L)).thenReturn(running);
        when(runSpi.markCancelling(8L)).thenReturn(true);
        service.stopRun(1L, 8L);
        verify(runSpi, never()).cancelIfActive(8L);
        verify(runSuspensionSpi).cancelOpenForRun(8L, "USER_STOP");

        RunVO pendingRun = run(9L, "PENDING");
        when(runSpi.getRun(9L)).thenReturn(pendingRun);
        when(runSpi.markCancelling(9L)).thenReturn(false);
        when(runSpi.cancelIfActive(9L)).thenReturn(true);
        service.stopRun(1L, 9L);
        verify(eventPublisher, org.mockito.Mockito.atLeastOnce()).publishEvent(any(RuntimeEventVO.class));
    }

    @Test
    void stopSession_branches() {
        when(backgroundJobSpi.listRunningForegroundBySession(1L)).thenReturn(List.of(new BackgroundJobVO()));
        when(runSpi.findActiveRun(1L)).thenReturn(null);
        when(clarificationMapper.selectList(any())).thenReturn(List.of(clarification("c1", "7")));
        service.stopSession(1L);
        verify(sessionRunner, org.mockito.Mockito.atLeastOnce()).clearSessionCancelled(1L);
        verify(eventPublisher, org.mockito.Mockito.atLeastOnce()).publishEvent(any(Object.class));

        when(backgroundJobSpi.listRunningForegroundBySession(1L)).thenThrow(new IllegalStateException("fail"));
        verify(backgroundJobSpi, never()).listRunningBySession(1L);
        RunVO awaiting = run(7L, "AWAITING_USER");
        when(runSpi.findActiveRun(1L)).thenReturn(awaiting);
        when(runSpi.getRun(7L)).thenReturn(awaiting);
        when(runSpi.cancelIfActive(7L)).thenReturn(false);
        service.stopSession(1L);
        verify(sessionRunner, org.mockito.Mockito.atLeastOnce()).clearSessionCancelled(1L);

        RunVO running = run(8L, "RUNNING");
        when(runSpi.findActiveRun(1L)).thenReturn(running);
        when(runSpi.getRun(8L)).thenReturn(running);
        when(runSpi.markCancelling(8L)).thenReturn(true);
        service.stopSession(1L);
        verify(sessionRunner, org.mockito.Mockito.atLeastOnce()).cancelSession(1L);
        verify(sessionRunner, org.mockito.Mockito.atLeastOnce()).clearSessionCancelled(1L);
    }

    @Test
    void applySuspensionResume_siblingWaitBranchesAndEventFailures() {
        when(sessionRunner.isRunCancelled(7L)).thenReturn(false);
        when(sessionRunner.isSessionCancelled(1L)).thenReturn(false);
        RunVO run = run(7L, "WAITING");
        when(runSpi.getRun(7L)).thenReturn(run);
        RunSuspensionVO suspension = new RunSuspensionVO();
        suspension.setId(5L);
        suspension.setSessionId(1L);
        suspension.setRunId(7L);
        suspension.setExecutionFence(4L);
        suspension.setJoinPolicy(RunSuspensionConstants.JOIN_ALL);

        PendingWaitVO trigger = new PendingWaitVO();
        trigger.setId(1L);
        trigger.setKind(WaitConstants.KIND_WAIT);
        trigger.setCallId("call-trigger");
        PendingWaitVO sibling = new PendingWaitVO();
        sibling.setId(2L);
        sibling.setKind(WaitConstants.KIND_WAIT);
        sibling.setCallId("call-sibling");
        sibling.setStatus(WaitConstants.WAITING_STATUS);
        PendingWaitVO clr = new PendingWaitVO();
        clr.setId(3L);
        clr.setKind(WaitConstants.KIND_CLARIFICATION);
        PendingWaitVO blankCall = new PendingWaitVO();
        blankCall.setId(4L);
        blankCall.setKind(WaitConstants.KIND_WAIT);
        blankCall.setCallId(" ");
        PendingWaitVO sameCall = new PendingWaitVO();
        sameCall.setId(5L);
        sameCall.setKind(WaitConstants.KIND_WAIT);
        sameCall.setCallId("call-trigger");
        when(pendingWaitSpi.listBySuspension(5L)).thenReturn(java.util.Arrays.asList(
                null, trigger, sibling, clr, blankCall, sameCall));

        service.applySuspensionResume(suspension, trigger);
        verify(eventPublisher, org.mockito.Mockito.atLeast(2)).publishEvent(any(Object.class));

        when(pendingWaitSpi.listBySuspension(5L)).thenThrow(new IllegalStateException("list fail"));
        service.applySuspensionResume(suspension, trigger);

        org.mockito.Mockito.doReturn(List.of(trigger, sibling))
                .when(pendingWaitSpi).listBySuspension(5L);
        org.mockito.Mockito.doThrow(new IllegalStateException("publish fail"))
                .when(eventPublisher).publishEvent(any(Object.class));
        service.applySuspensionResume(suspension, trigger);
        verify(orchestrator, org.mockito.Mockito.atLeastOnce()).asyncHandleSuspensionResume(any(), eq(1L),
                anyString(), any(), eq(true), any(), eq(5L), eq(4L));
    }

    @Test
    void resolveToolApproval_fourArgOverloadAndMismatchAndSuspensionFallbacks() {
        ToolApprovalVO approval = new ToolApprovalVO();
        approval.setApprovalId("a2");
        approval.setRunId(7L);
        approval.setSessionId(1L);
        approval.setStatus(com.buukle.agent.instance.dtvo.enums.ToolApprovalState.APPROVED);
        when(toolApprovalService.getByApprovalId("a2")).thenReturn(approval);
        when(runSpi.getRun(7L)).thenReturn(null);
        service.resolveToolApproval(1L, 7L, "a2", List.of());
        verify(toolApprovalService, never()).resolve(anyLong(), anyLong(), anyString(), any(), anyString());

        assertThrows(BizException.class, () -> service.resolveToolApproval(1L, 7L, "missing", List.of()));
        ToolApprovalVO wrongRun = new ToolApprovalVO();
        wrongRun.setApprovalId("wr");
        wrongRun.setRunId(8L);
        wrongRun.setSessionId(1L);
        when(toolApprovalService.getByApprovalId("wr")).thenReturn(wrongRun);
        assertThrows(BizException.class, () -> service.resolveToolApproval(1L, 7L, "wr", List.of()));
        ToolApprovalVO wrongSession = new ToolApprovalVO();
        wrongSession.setApprovalId("ws");
        wrongSession.setRunId(7L);
        wrongSession.setSessionId(2L);
        when(toolApprovalService.getByApprovalId("ws")).thenReturn(wrongSession);
        assertThrows(BizException.class, () -> service.resolveToolApproval(1L, 7L, "ws", List.of()));

        RunVO awaiting = run(7L, "AWAITING_USER");
        when(runSpi.getRun(7L)).thenReturn(awaiting);
        ReflectionTestUtils.setField(service, "runSuspensionSpi", null);
        service.resolveToolApproval(1L, 7L, "a2", List.of());
        verify(orchestrator).asyncResumeToolApproval(awaiting, 1L, "a2");

        ReflectionTestUtils.setField(service, "runSuspensionSpi", runSuspensionSpi);
        awaiting.setStatus(RunStatus.AWAITING_USER.name());
        RunSuspensionVO wrongKind = new RunSuspensionVO();
        wrongKind.setId(5L);
        wrongKind.setKind(RunSuspensionConstants.KIND_WAIT);
        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(wrongKind);
        service.resolveToolApproval(1L, 7L, "a2", List.of());
        verify(orchestrator, org.mockito.Mockito.atLeast(2)).asyncResumeToolApproval(any(), eq(1L), eq("a2"));

        awaiting.setStatus(RunStatus.AWAITING_USER.name());
        RunSuspensionVO rightKind = new RunSuspensionVO();
        rightKind.setId(5L);
        rightKind.setKind(RunSuspensionConstants.KIND_TOOL_APPROVAL);
        when(runSuspensionSpi.findOpenByRunId(7L)).thenReturn(rightKind);
        when(pendingWaitSpi.triggerApprovalReady(5L, "a2", WaitConstants.OUTCOME_APPROVED, "a2"))
                .thenReturn(false);
        service.resolveToolApproval(1L, 7L, "a2", List.of());
        verify(orchestrator, org.mockito.Mockito.atLeast(3)).asyncResumeToolApproval(any(), eq(1L), eq("a2"));

        awaiting.setStatus(RunStatus.COMPLETED.name());
        service.resolveToolApproval(1L, 7L, "a2", List.of());
    }
}