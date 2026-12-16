package com.buukle.agent.runtime.kernel.runner;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.CompletionProtocol;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.runtime.kernel.runner.compaction.CompactionTracker;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.ToolApprovalGrantSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.runtime.kernel.config.FallbackRouteExecutor;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.contract.CompactionOutcome;
import com.buukle.agent.runtime.kernel.contract.TurnResult;
import com.buukle.agent.runtime.kernel.loader.HistoryLoader;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.port.ChatAttachmentResolver;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.prompt.RunPromptBuilder;
import com.buukle.agent.runtime.kernel.runner.loop.LoopIteration;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import com.buukle.agent.runtime.kernel.service.ReasoningEffortResolver;
import com.buukle.agent.runtime.kernel.service.TitleService;
import com.buukle.agent.runtime.kernel.service.ToolApprovalService;
import com.buukle.agent.runtime.kernel.tool.ToolExecutor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RMapCache;
import org.redisson.api.RBucket;
import org.redisson.api.RSet;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Characterisation tests for the pieces extracted from {@code SessionRunner#runInternal}.
 */
@ExtendWith(MockitoExtension.class)
class SessionRunnerRunLoopTest {

    @Mock
    AgentRuntimeProperties properties;
    @Mock
    RunSpi runSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    KernelLlmService kernelLlmService;
    @Mock
    ApiKeySpi apiKeySpi;
    @Mock
    ApplicationEventPublisher eventPublisher;
    @Mock
    RouteListBuilder routeListBuilder;
    @Mock
    FallbackRouteExecutor fallbackRouteExecutor;
    @Mock
    HistoryLoader historyLoader;
    @Mock
    CompactionService compactionService;
    @Mock
    SessionInputManager inputManager;
    @Mock
    RunPromptBuilder runPromptBuilder;
    @Mock
    ToolExecutor toolExecutor;
    @Mock
    TitleService titleService;
    @Mock
    AgentToolCallRecordSpi toolCallRecordSpi;
    @Mock
    RedissonClient redissonClient;
    @Mock
    ChatAttachmentResolver attachmentResolver;
    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    RunSuspensionSpi runSuspensionSpi;
    @Mock
    RBucket<Long> pendingRunBucket;
    @Mock
    RBucket<Boolean> pendingRunExistsBucket;

    SessionRunner runner;
    RSet<Object> cancelSet;
    RMapCache<Long, KernelContext> ctxCache;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        lenient().when(properties.getRunner()).thenReturn(new AgentRuntimeProperties.RunnerConfig());
        cancelSet = mock(RSet.class);
        lenient().when(cancelSet.contains(any())).thenReturn(false);
        lenient().when(redissonClient.getSet(anyString())).thenReturn(cancelSet);
        @SuppressWarnings("unchecked")
        RMapCache<Long, KernelContext> cache = mock(RMapCache.class);
        ctxCache = cache;
        lenient().when(redissonClient.<Long, KernelContext>getMapCache(DistributedRuntimeConstants.KEY_CTX))
                .thenReturn(ctxCache);
        runner = new SessionRunner(properties, runSpi, sessionSpi, kernelLlmService, apiKeySpi,
                eventPublisher, routeListBuilder, fallbackRouteExecutor, historyLoader,
                compactionService, inputManager, runPromptBuilder, toolExecutor, titleService,
                toolCallRecordSpi, redissonClient, attachmentResolver,
                new LlmRequestConfigurer(mock(SystemConfigSpi.class)),
                mock(ToolApprovalGrantSpi.class), mock(ToolApprovalService.class),
                new ReasoningEffortResolver(new AgentRuntimeProperties()));
        ReflectionTestUtils.setField(runner, "pendingWaitSpi", pendingWaitSpi);
        ReflectionTestUtils.setField(runner, "runSuspensionSpi", runSuspensionSpi);
    }

    // ---------- beginLoopIteration ----------

    @Test
    void beginLoopIteration_requeuesPendingInputWhenContextIsMissing() throws Exception {
        SessionInputManager.InputMessage input = new SessionInputManager.InputMessage(
                "background-result", null, 0L, false, List.of());
        when(inputManager.promoteInput(7L)).thenReturn(input);

        LoopIteration iteration = invokeBeginLoop(11L, 0, 5);

        assertTrue(iteration.stop());
        assertNull(iteration.currentRun());
        verify(runSpi, never()).createRun(any());
        verify(inputManager).requeue(7L, input);
    }

    private LoopIteration invokeBeginLoop(Long currentRunId, int loopCount, int maxLoopCount)
            throws Exception {
        Method method = SessionRunner.class.getDeclaredMethod("beginLoopIteration",
                Long.class, Long.class, RunVO.class, int.class, int.class, boolean.class,
                List.class, int.class, int.class);
        method.setAccessible(true);
        return (LoopIteration) method.invoke(runner, 7L, currentRunId, null, loopCount,
                maxLoopCount, false, new ArrayList<ChatMessageDTO>(), -1, 0);
    }

    // ---------- CompactionTracker ----------

    @Test
    void compactionTracker_failureDisablesAfterLimit() {
        CompactionTracker tracker = new CompactionTracker(0);
        for (int i = 0; i < com.buukle.agent.runtime.kernel.constants.RunnerConstants
                .MAX_CONSECUTIVE_COMPACTION_FAILURES; i++) {
            assertFalse(tracker.onCompacted(CompactionOutcome.NO_PROGRESS, 1L));
        }
        assertTrue(tracker.disabled());
        assertTrue(tracker.skip());
        assertEquals(com.buukle.agent.runtime.kernel.constants.RunnerConstants
                .MAX_CONSECUTIVE_COMPACTION_FAILURES, tracker.consecutiveFailures());
    }

    @Test
    void compactionTracker_successResetsConsecutiveFailures() {
        CompactionTracker tracker = new CompactionTracker(0);
        tracker.onCompacted(CompactionOutcome.FAILED, 1L);
        assertTrue(tracker.onCompacted(CompactionOutcome.COMPLETED, 1L));
        assertEquals(0, tracker.consecutiveFailures());
    }

    @Test
    void compactionTracker_runCompactionUpdatesBudget() {
        CompactionTracker tracker = new CompactionTracker(2);
        tracker.onRunCompacted(7, 1L, 12);
        assertEquals(1, tracker.runAttempts());
        assertEquals(3, tracker.runCount());
        assertEquals(7, tracker.lastRunLoop());
    }

    @Test
    void compactionTracker_resumeWithCompletedRunCompactionSkipsOnlyCurrentLoop() {
        CompactionTracker tracker = new CompactionTracker(1, 3);
        assertTrue(tracker.runCompacted());
        assertTrue(tracker.shouldSkip(3));
        assertFalse(tracker.shouldSkip(4), "only the restored loop is skipped; later loops may compact again");
        tracker.resetForToolLoop();
        assertFalse(tracker.shouldSkip(4), "a tool loop must not permanently disable compaction");
    }

    @Test
    void compactionTracker_runCompactionBypassesOnlyTheCompactedLoop() {
        CompactionTracker tracker = new CompactionTracker(0);
        assertFalse(tracker.runCompacted());
        assertFalse(tracker.shouldSkip(6));
        tracker.onRunCompacted(7, 1L, 12);
        assertTrue(tracker.runCompacted());
        assertTrue(tracker.shouldSkip(7));
        tracker.resetForToolLoop();
        assertFalse(tracker.shouldSkip(8), "subsequent loops may compact again after context grows");
    }

    @Test
    void compactionTracker_toolLoopResetsRetriesAndKeepsDisabledSkip() {
        CompactionTracker tracker = new CompactionTracker(0);
        for (int i = 0; i < com.buukle.agent.runtime.kernel.constants.RunnerConstants
                .MAX_CONSECUTIVE_COMPACTION_FAILURES; i++) {
            tracker.onCompacted(CompactionOutcome.FAILED, 1L);
        }
        tracker.resetForToolLoop();
        assertEquals(0, tracker.retries());
        assertTrue(tracker.skip());
    }

    // ---------- handleAfterToolLoop ----------

    @Test
    void afterToolLoop_notLastLoopKeepsRunning() throws Exception {
        RunVO run = new RunVO();
        TurnResult turn = TurnResult.toolCalls(null, List.of(
                new com.buukle.agent.runtime.kernel.contract.TurnToolCall("c1", "tool", "{}")));

        boolean shouldBreak = invokeAfterToolLoop(run, turn, new ArrayList<>(), new StringBuilder(), false, 5);

        assertFalse(shouldBreak);
        verify(runSpi, never()).updateRun(any());
    }

    @Test
    void afterToolLoop_lastLoopCapsAndCompletes() throws Exception {
        RunVO run = new RunVO();
        TurnResult turn = TurnResult.toolCalls(null, List.of(
                new com.buukle.agent.runtime.kernel.contract.TurnToolCall("c1", "tool", "{}")));

        boolean shouldBreak = invokeAfterToolLoop(run, turn, new ArrayList<>(),
                new StringBuilder("partial"), true, 5);

        assertTrue(shouldBreak);
        assertTrue(run.getLoopCapped());
        assertEquals(RunStatus.COMPLETED.name(), run.getStatus());
        assertEquals("partial", run.getAssistantReply());
    }

    private boolean invokeAfterToolLoop(RunVO run, TurnResult turn, List<ChatMessageDTO> messages,
                                        StringBuilder allContent, boolean isLastLoop, int maxLoopCount)
            throws Exception {
        Method method = SessionRunner.class.getDeclaredMethod("handleAfterToolLoop",
                Long.class, Long.class, RunVO.class, TurnResult.class, List.class,
                StringBuilder.class, boolean.class, int.class);
        method.setAccessible(true);
        return (boolean) method.invoke(runner, 7L, 11L, run, turn, messages, allContent,
                isLastLoop, maxLoopCount);
    }

    // ---------- finalizeRun ----------

    @Test
    void finalizeRun_cancelledRunWritesCancelledTerminalState() throws Exception {
        RunVO run = new RunVO();
        run.setStatus(RunStatus.RUNNING.name());
        when(cancelSet.contains(any())).thenReturn(true);

        Method method = SessionRunner.class.getDeclaredMethod("finalizeRun",
                Long.class, Long.class, RunVO.class);
        method.setAccessible(true);
        method.invoke(runner, 7L, 11L, run);

        assertEquals(RunStatus.CANCELLED.name(), run.getStatus());
        verify(runSpi).updateRun(run);
    }

    @Test
    void finalizeRun_runningRunWithoutTerminalFails() throws Exception {
        RunVO run = new RunVO();
        run.setStatus(RunStatus.RUNNING.name());

        Method method = SessionRunner.class.getDeclaredMethod("finalizeRun",
                Long.class, Long.class, RunVO.class);
        method.setAccessible(true);
        method.invoke(runner, 7L, 11L, run);

        assertEquals(RunStatus.FAILED.name(), run.getStatus());
    }

    // ---------- handleFinishTurn ----------

    @Test
    void finishTurn_closesOtherCallsAndCompletesRun() throws Exception {
        RunVO run = new RunVO();
        TurnResult turn = TurnResult.toolCalls(null, List.of(
                new com.buukle.agent.runtime.kernel.contract.TurnToolCall("c1", "other_tool", "{}"),
                new com.buukle.agent.runtime.kernel.contract.TurnToolCall("c2",
                        com.buukle.agent.runtime.kernel.constants.FinishConstants.TOOL_NAME,
                        "{\"summary\":\"done\",\"status\":\"success\"}")));

        Method method = SessionRunner.class.getDeclaredMethod("handleFinishTurn",
                Long.class, Long.class, RunVO.class, TurnResult.class, List.class, StringBuilder.class);
        method.setAccessible(true);
        boolean handled = (boolean) method.invoke(runner, 7L, 11L, run, turn,
                List.of(), new StringBuilder("streamed"));

        assertTrue(handled);
        assertEquals(RunStatus.COMPLETED.name(), run.getStatus());
        assertEquals("done", run.getAssistantReply());
        assertEquals("success", run.getFinishStatus());
        verify(runSpi).updateRun(run);
        verify(eventPublisher, org.mockito.Mockito.atLeast(3)).publishEvent(any(Object.class));
    }

    // ---------- prepareFirstTurnMessages ----------

    @Test
    void prepareFirstTurn_assemblesSystemPromptHistoryAndUser() throws Exception {
        KernelContext ctx = KernelContext.builder().build();
        when(runPromptBuilder.buildSystemPrompt(ctx)).thenReturn("SYS");
        ChatMessageDTO historyUser = new ChatMessageDTO()
                .setRole(com.buukle.agent.common.constant.LlmRoles.USER)
                .setContent("old");
        when(historyLoader.loadResult(9L, 4L, false))
                .thenReturn(new HistoryLoader.HistoryResult(List.of(historyUser), 0));
        when(toolCallRecordSpi.getLatestBySessionAndToolName(anyLong(), anyString()))
                .thenReturn(null);

        List<ChatMessageDTO> messages = new ArrayList<>();
        SessionInputManager.InputMessage input =
                new SessionInputManager.InputMessage("hello", null, 0L, false, List.of());

        int start = invokePrepare(messages, 9L, 4L, ctx, input, -1);

        assertEquals(3, messages.size());
        assertEquals("SYS", messages.get(0).getContent());
        assertEquals("old", messages.get(1).getContent());
        assertEquals("hello", messages.get(2).getContent());
        // System prompt is index 0, history starts at 1, so the current run starts at 1.
        assertEquals(1, start);
        verify(titleService).generateIfNeeded(ctx, "hello", 9L, 4L);
    }

    private int invokePrepare(List<ChatMessageDTO> messages, Long sessionId, Long runId,
                              KernelContext ctx, SessionInputManager.InputMessage input,
                              int currentRunStart) throws Exception {
        Method method = SessionRunner.class.getDeclaredMethod("prepareFirstTurnMessages",
                Long.class, Long.class, KernelContext.class,
                SessionInputManager.InputMessage.class, List.class, int.class);
        method.setAccessible(true);
        return (int) method.invoke(runner, sessionId, runId, ctx, input, messages, currentRunStart);
    }

    // ---------- handleCompleteTurn ----------

    @Test
    void completeTurn_normalCompletionSetsReplyAndStatus() throws Exception {
        RunVO run = new RunVO();
        run.setCompletionProtocol(CompletionProtocol.STRICT_FINISH.name());
        TurnResult turn = TurnResult.complete("final answer");
        StringBuilder allContent = new StringBuilder("final answer");

        Object result = invokeComplete(run, turn, allContent, false, 0, 2);

        assertEquals("BREAK", actionOf(result));
        assertEquals(RunStatus.COMPLETED.name(), run.getStatus());
        assertEquals("final answer", run.getAssistantReply());
        verify(runSpi).updateRun(run);
    }

    @Test
    void completeTurn_silentTurnContinuesUntilLimit() throws Exception {
        RunVO run = new RunVO();
        TurnResult turn = TurnResult.complete("still thinking");

        Object result = invokeComplete(run, turn, new StringBuilder(), true, 0, 2);

        assertEquals("CONTINUE", actionOf(result));
        assertEquals(1, silentTurnsOf(result));
        verify(runSpi, never()).updateRun(any());
    }

    @Test
    void completeTurn_silentLimitFailsRun() throws Exception {
        RunVO run = new RunVO();
        TurnResult turn = TurnResult.complete("still thinking");

        Object result = invokeComplete(run, turn, new StringBuilder(), true, 2, 2);

        assertEquals("BREAK", actionOf(result));
        assertEquals(RunStatus.FAILED.name(), run.getStatus());
    }

    @Test
    void completeTurn_pendingInputContinuesWithInput() throws Exception {
        RunVO run = new RunVO();
        when(inputManager.hasPending(7L)).thenReturn(true);

        Object result = invokeComplete(run, TurnResult.complete("answer"), new StringBuilder(), false, 0, 2);

        assertEquals("CONTINUE_WITH_INPUT", actionOf(result));
    }

    @Test
    void completeTurn_cancellationWins() throws Exception {
        RunVO run = new RunVO();
        when(cancelSet.contains(any())).thenReturn(true);

        Object result = invokeComplete(run, TurnResult.complete("answer"), new StringBuilder(), false, 0, 2);

        assertEquals("BREAK", actionOf(result));
        verify(runSpi, never()).updateRun(any());
    }

    @Test
    void completeTurn_implicitTextCompletesAfterTools() throws Exception {
        RunVO run = new RunVO();
        run.setCompletionProtocol(CompletionProtocol.IMPLICIT_TEXT.name());
        TurnResult turn = TurnResult.complete("implicit answer");

        Object result = invokeComplete(run, turn, new StringBuilder("implicit answer"), true, 0, 2);

        assertEquals("BREAK", actionOf(result));
        assertEquals(RunStatus.COMPLETED.name(), run.getStatus());
    }

    private Object invokeComplete(RunVO run, TurnResult turn, StringBuilder allContent,
                                  boolean toolsEverExecuted, int silentTurns, int maxSilentTurns)
            throws Exception {
        Method method = SessionRunner.class.getDeclaredMethod("handleCompleteTurn",
                Long.class, Long.class, RunVO.class, TurnResult.class, StringBuilder.class,
                boolean.class, int.class, int.class);
        method.setAccessible(true);
        return method.invoke(runner, 7L, 11L, run, turn, allContent,
                toolsEverExecuted, silentTurns, maxSilentTurns);
    }

    private static String actionOf(Object completeResult) throws Exception {
        Method action = completeResult.getClass().getDeclaredMethod("action");
        action.setAccessible(true);
        return action.invoke(completeResult).toString();
    }

    private static int silentTurnsOf(Object completeResult) throws Exception {
        Method silent = completeResult.getClass().getDeclaredMethod("silentTurns");
        silent.setAccessible(true);
        return (int) silent.invoke(completeResult);
    }

    @Test
    void finalizeRun_staleFenceAndCompletedPhaseBranches() throws Exception {
        RunVO stale = new RunVO();
        stale.setId(11L);
        stale.setStatus(RunStatus.RUNNING.name());
        stale.setExecutionFence(1L);
        when(runSpi.isExecutionFenceCurrent(11L, 1L)).thenReturn(false);
        Method method = SessionRunner.class.getDeclaredMethod("finalizeRun", Long.class, Long.class, RunVO.class);
        method.setAccessible(true);
        method.invoke(runner, 7L, 11L, stale);
        assertEquals(RunStatus.RUNNING.name(), stale.getStatus());
        verify(runSpi, never()).updateRun(any());

        RunVO completed = new RunVO();
        completed.setId(11L);
        completed.setStatus(RunStatus.COMPLETED.name());
        completed.setExecutionFence(2L);
        when(runSpi.isExecutionFenceCurrent(11L, 2L)).thenReturn(true);
        method.invoke(runner, 7L, 11L, completed);
        assertEquals("TERMINAL", completed.getExecutionPhase());
        verify(runSpi).updateRun(completed);

        RunVO alreadyTerminal = new RunVO();
        alreadyTerminal.setId(11L);
        alreadyTerminal.setStatus(RunStatus.CANCELLED.name());
        alreadyTerminal.setExecutionPhase("TERMINAL");
        alreadyTerminal.setExecutionFence(2L);
        method.invoke(runner, 7L, 11L, alreadyTerminal);
        verify(runSpi, org.mockito.Mockito.times(1)).updateRun(completed);
    }

    @Test
    void retryLater_suspendsParksAndPublishesEvents() throws Exception {
        when(cancelSet.contains(any())).thenReturn(false);
        when(pendingWaitSpi.createRetry(eq(7L), eq(11L), eq(1), any(), eq("busy"), eq(503), eq("err")))
                .thenReturn(1L);
        RunVO run = new RunVO();
        run.setId(11L);
        run.setStatus(RunStatus.RUNNING.name());
        run.setExecutionFence(4L);
        when(runSpi.markWaitingForRetry(11L, 1, 4L)).thenReturn(true);
        when(runSuspensionSpi.markParked(7L, 11L, 2, RunStatus.WAITING.name())).thenReturn(99L);
        TurnResult turn = TurnResult.retryLater("err", 503, "busy", 1);

        Method method = SessionRunner.class.getDeclaredMethod("handleRetryLaterTurn",
                Long.class, Long.class, RunVO.class, TurnResult.class, int.class);
        method.setAccessible(true);
        method.invoke(runner, 7L, 11L, run, turn, 2);

        assertEquals(RunStatus.WAITING.name(), run.getStatus());
        assertEquals(com.buukle.agent.runtime.kernel.constants.WaitConstants.KIND_LLM_RETRY, run.getWaitKind());
        verify(runSuspensionSpi).markParked(7L, 11L, 2, RunStatus.WAITING.name());
        verify(eventPublisher, org.mockito.Mockito.atLeast(2)).publishEvent(any(Object.class));
    }

    @Test
    void retryLater_fallbackFailureAndCancellationRaces() throws Exception {
        RunVO run = new RunVO();
        run.setId(11L);
        run.setStatus(RunStatus.RUNNING.name());
        ReflectionTestUtils.setField(runner, "pendingWaitSpi", null);
        when(cancelSet.contains(any())).thenReturn(false);
        TurnResult turn = TurnResult.retryLater("err", 503, "busy", 1);
        Method method = SessionRunner.class.getDeclaredMethod("handleRetryLaterTurn",
                Long.class, Long.class, RunVO.class, TurnResult.class, int.class);
        method.setAccessible(true);
        method.invoke(runner, 7L, 11L, run, turn, 1);
        assertEquals(RunStatus.FAILED.name(), run.getStatus());
        verify(runSpi).updateRun(run);

        ReflectionTestUtils.setField(runner, "pendingWaitSpi", pendingWaitSpi);
        RunVO cancelledBefore = new RunVO();
        cancelledBefore.setId(11L);
        when(cancelSet.contains(any())).thenReturn(true);
        method.invoke(runner, 7L, 11L, cancelledBefore, turn, 1);
        verify(pendingWaitSpi, never()).createRetry(any(), any(), any(Integer.class), any(), any(), any(), any());

        when(cancelSet.contains(any())).thenReturn(false, false, true);
        RunVO cancelledAfter = new RunVO();
        cancelledAfter.setId(11L);
        method.invoke(runner, 7L, 11L, cancelledAfter, turn, 1);
        verify(pendingWaitSpi).cancelPendingByRunId(11L);
        verify(runSuspensionSpi).cancelOpenForRun(11L, "retry suspension cancelled");

        when(cancelSet.contains(any())).thenReturn(false);
        when(pendingWaitSpi.createRetry(any(), any(), any(Integer.class), any(), any(), any(), any())).thenReturn(2L);
        when(runSpi.markWaitingForRetry(11L, 1)).thenReturn(false);
        RunVO aborted = new RunVO();
        aborted.setId(11L);
        method.invoke(runner, 7L, 11L, aborted, turn, 1);
        verify(runSuspensionSpi).cancelOpenForRun(11L, "retry suspension aborted");
    }

    @Test
    void runInternal_ignoresTerminalRunAndStaleResumeFence() throws Exception {
        when(redissonClient.<Long>getBucket(anyString())).thenReturn(pendingRunBucket);
        when(pendingRunBucket.getAndDelete()).thenReturn(11L);
        RunVO terminal = new RunVO();
        terminal.setId(11L);
        terminal.setStatus(RunStatus.COMPLETED.name());
        when(runSpi.getRun(11L)).thenReturn(terminal);
        Method method = SessionRunner.class.getDeclaredMethod("runInternal", Long.class);
        method.setAccessible(true);
        assertEquals(true, method.invoke(runner, 7L));

        RunVO active = new RunVO();
        active.setId(11L);
        active.setStatus(RunStatus.RUNNING.name());
        active.setExecutionFence(2L);
        when(runSpi.getRun(11L)).thenReturn(active);
        KernelContext staleCtx = KernelContext.builder().resumeFence(1L).build();
        when(ctxCache.get(7L)).thenReturn(staleCtx);
        when(runSpi.isExecutionFenceCurrent(11L, 1L)).thenReturn(false);
        assertEquals(true, method.invoke(runner, 7L));
        verify(runSpi, never()).updateRun(active);
    }

    @Test
    void runInternal_abortsApprovalResumeWhenClaimLost() throws Exception {
        when(redissonClient.<Long>getBucket(anyString())).thenReturn(pendingRunBucket);
        when(pendingRunBucket.getAndDelete()).thenReturn(11L);
        RunVO active = new RunVO();
        active.setId(11L);
        active.setStatus(RunStatus.RUNNING.name());
        active.setExecutionFence(2L);
        when(runSpi.getRun(11L)).thenReturn(active);
        KernelContext ctx = KernelContext.builder()
                .approvalResumeId("a1").resumeSuspensionId(5L).resumeFence(2L).build();
        when(ctxCache.get(7L)).thenReturn(ctx);
        when(runSpi.isExecutionFenceCurrent(11L, 2L)).thenReturn(true);
        when(runSuspensionSpi.renewClaim(5L,
                com.buukle.agent.common.constant.RunSuspensionConstants.RESUME_LEASE_RENEW_MILLIS))
                .thenReturn(false);
        Method method = SessionRunner.class.getDeclaredMethod("runInternal", Long.class);
        method.setAccessible(true);
        assertEquals(true, method.invoke(runner, 7L));
        verify(runSpi, never()).updateRun(active);
    }

    @Test
    void retryLater_coversSessionCancelAndNullCollaboratorsAndNullParked() throws Exception {
        TurnResult turn = TurnResult.retryLater("err", 503, "busy", 1);
        Method method = SessionRunner.class.getDeclaredMethod("handleRetryLaterTurn",
                Long.class, Long.class, RunVO.class, TurnResult.class, int.class);
        method.setAccessible(true);

        org.redisson.api.RSet<Object> sessionCancel = mock(org.redisson.api.RSet.class);
        when(redissonClient.getSet(DistributedRuntimeConstants.sessionCancelKey(7L))).thenReturn(sessionCancel);
        when(sessionCancel.contains(any())).thenReturn(true);
        RunVO sessionCancelledRun = new RunVO();
        sessionCancelledRun.setId(11L);
        method.invoke(runner, 7L, 11L, sessionCancelledRun, turn, 1);
        verify(pendingWaitSpi, never()).createRetry(any(), any(), any(Integer.class), any(), any(), any(), any());

        when(redissonClient.getSet(DistributedRuntimeConstants.sessionCancelKey(7L))).thenReturn(cancelSet);
        when(cancelSet.contains(any())).thenReturn(false, false, true);
        ReflectionTestUtils.setField(runner, "runSuspensionSpi", null);
        RunVO cancelledAfterNoSuspension = new RunVO();
        cancelledAfterNoSuspension.setId(11L);
        method.invoke(runner, 7L, 11L, cancelledAfterNoSuspension, turn, 1);
        verify(pendingWaitSpi).cancelPendingByRunId(11L);

        when(cancelSet.contains(any())).thenReturn(false);
        when(pendingWaitSpi.createRetry(any(), any(), any(Integer.class), any(), any(), any(), any())).thenReturn(3L);
        when(runSpi.markWaitingForRetry(11L, 1)).thenReturn(true);
        RunVO noParked = new RunVO();
        noParked.setId(11L);
        method.invoke(runner, 7L, 11L, noParked, turn, 1);
        assertEquals(RunStatus.WAITING.name(), noParked.getStatus());

        ReflectionTestUtils.setField(runner, "runSuspensionSpi", runSuspensionSpi);
        when(runSuspensionSpi.markParked(7L, 11L, 1, RunStatus.WAITING.name())).thenReturn(null);
        RunVO nullParked = new RunVO();
        nullParked.setId(11L);
        when(pendingWaitSpi.createRetry(any(), any(), any(Integer.class), any(), any(), any(), any())).thenReturn(4L);
        method.invoke(runner, 7L, 11L, nullParked, turn, 1);
        assertEquals(RunStatus.WAITING.name(), nullParked.getStatus());

        // session cancellation after createRetry (run cancel remains false)
        org.redisson.api.RSet<Object> sessionCancelAfterRetry = mock(org.redisson.api.RSet.class);
        when(redissonClient.getSet(DistributedRuntimeConstants.runCancelKey(11L))).thenReturn(cancelSet);
        when(redissonClient.getSet(DistributedRuntimeConstants.sessionCancelKey(7L)))
                .thenReturn(sessionCancelAfterRetry);
        when(cancelSet.contains(any())).thenReturn(false);
        when(sessionCancelAfterRetry.contains(any())).thenReturn(false, true);
        RunVO sessionCancelledAfterRetry = new RunVO();
        sessionCancelledAfterRetry.setId(11L);
        method.invoke(runner, 7L, 11L, sessionCancelledAfterRetry, turn, 1);
        verify(pendingWaitSpi, org.mockito.Mockito.atLeast(2)).cancelPendingByRunId(11L);

        // markWaitingForRetry aborted without suspension SPI
        ReflectionTestUtils.setField(runner, "runSuspensionSpi", null);
        when(redissonClient.getSet(DistributedRuntimeConstants.sessionCancelKey(7L))).thenReturn(cancelSet);
        when(cancelSet.contains(any())).thenReturn(false);
        when(runSpi.markWaitingForRetry(11L, 1)).thenReturn(false);
        RunVO abortedNoSuspension = new RunVO();
        abortedNoSuspension.setId(11L);
        method.invoke(runner, 7L, 11L, abortedNoSuspension, turn, 1);
        verify(pendingWaitSpi, org.mockito.Mockito.atLeast(3)).cancelPendingByRunId(11L);
    }
}