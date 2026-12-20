package com.buukle.agent.runtime.kernel.runner;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.LlmRoles;
import com.buukle.agent.common.constant.ReasoningEffort;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.ToolApprovalGrantSpi;
import com.buukle.agent.model.dtvo.complete.FinishReason;
import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.runtime.kernel.config.FallbackRouteExecutor;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.contract.CompactionOutcome;
import com.buukle.agent.runtime.kernel.contract.TurnOutcome;
import com.buukle.agent.runtime.kernel.contract.TurnResult;
import com.buukle.agent.runtime.kernel.loader.HistoryLoader;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionMeta;
import com.buukle.agent.runtime.kernel.port.ChatAttachmentResolver;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.prompt.RunPromptBuilder;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import com.buukle.agent.runtime.kernel.service.ReasoningEffortResolver;
import com.buukle.agent.runtime.kernel.service.TitleService;
import com.buukle.agent.runtime.kernel.service.ToolApprovalService;
import com.buukle.agent.runtime.kernel.tool.ToolExecutor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RSet;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;

import java.lang.reflect.Method;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReasoningTruncationRecoveryTest {

    private static final String DEEPSEEK_WITH_NONE =
            "{\"reasoning\":{\"supported\":true,\"levels\":[\"none\",\"low\",\"high\",\"max\"]}}";
    private static final String DEEPSEEK_WITHOUT_NONE =
            "{\"reasoning\":{\"supported\":true,\"levels\":[\"low\",\"high\",\"max\"]}}";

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
    HistoryLoader historyLoader;
    @Mock
    CompactionService compactionService;
    @Mock
    SessionInputManager inputManager;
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

    private final RunPromptBuilder runPromptBuilder = new RunPromptBuilder();
    private SessionRunner runner;
    private ModelRouteFullVO route;
    private RSet<Object> cancelSet;
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final Deque<List<LLMEvent>> responses = new ArrayDeque<>();
    private final List<ChatCompletionRequestDTO> requests = new ArrayList<>();
    private final List<LlmInteractionMeta> metas = new ArrayList<>();
    private final AtomicInteger streamCalls = new AtomicInteger(0);
    private final AtomicReference<String> lastTurnReasoning = new AtomicReference<>();

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        lenient().when(properties.getRunner()).thenReturn(new AgentRuntimeProperties.RunnerConfig());
        cancelSet = org.mockito.Mockito.mock(RSet.class);
        lenient().when(cancelSet.contains(any())).thenAnswer(inv -> cancelled.get());
        lenient().when(redissonClient.getSet(anyString())).thenReturn(cancelSet);
        lenient().when(compactionService.resolveNominalChatMaxOutput(any(), any())).thenReturn(16_000);
        lenient().when(compactionService.resolveRequestMaxOutput(anyLong(), anyLong(), anyInt()))
                .thenReturn(16_000);
        runner = new SessionRunner(properties, runSpi, sessionSpi, kernelLlmService, apiKeySpi,
                eventPublisher, routeListBuilder, new FallbackRouteExecutor(), historyLoader,
                compactionService, inputManager, runPromptBuilder, toolExecutor, titleService,
                toolCallRecordSpi, redissonClient, attachmentResolver,
                new LlmRequestConfigurer(org.mockito.Mockito.mock(SystemConfigSpi.class)),
                org.mockito.Mockito.mock(ToolApprovalGrantSpi.class),
                org.mockito.Mockito.mock(ToolApprovalService.class),
                new ReasoningEffortResolver(new AgentRuntimeProperties()));
    }

    private void routeWithLevels(String configJson) {
        route = new ModelRouteFullVO();
        route.setId(4L);
        route.setCompany("deepseek");
        route.setBaseUrl("http://fixture.local");
        route.setModelName("deepseek-flash");
        route.setConfig(configJson);
        lenient().when(routeListBuilder.fromContext(any())).thenReturn(List.of(route));
    }

    @SafeVarargs
    private void mockStreams(List<LLMEvent>... streamResponses) {
        for (List<LLMEvent> response : streamResponses) {
            responses.add(response);
        }
        when(kernelLlmService.stream(anyString(), anyString(), any(), anyString(), any(),
                any(), any())).thenAnswer(inv -> {
            int call = streamCalls.getAndIncrement();
            requests.add(inv.getArgument(4));
            metas.add(inv.getArgument(6));
            @SuppressWarnings("unchecked")
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            List<LLMEvent> events = responses.isEmpty() ? List.of() : responses.removeFirst();
            for (LLMEvent event : events) {
                onEvent.accept(event);
            }
            if (call == 0 && Boolean.TRUE.equals(cancelAfterFirst)) {
                cancelled.set(true);
            }
            CompletableFuture<Void> done = new CompletableFuture<>();
            done.complete(null);
            return done;
        });
    }

    private Boolean cancelAfterFirst = Boolean.FALSE;

    private TurnResult runTurn() throws Exception {
        List<ChatMessageDTO> messages = new ArrayList<>();
        messages.add(new ChatMessageDTO().setRole(LlmRoles.USER).setContent("build the app"));
        Method m = SessionRunner.class.getDeclaredMethod(
                "runTurn", Long.class, Long.class, List.class, List.class, List.class,
                KernelContext.class, AtomicReference.class, boolean.class,
                int.class, int.class, int.class, int.class, int.class, int.class);
        m.setAccessible(true);
        return (TurnResult) m.invoke(runner, 1L, 2L, messages, List.of(), List.of(),
                KernelContext.builder().modelRoute(route).build(), lastTurnReasoning,
                false, 0, 0, 0, -1000, 0, 0);
    }

    private static List<LLMEvent> reasoningOnly(String reasoning) {
        return List.of(new LLMEvent.ReasoningDelta(reasoning),
                new LLMEvent.Finish(FinishReason.LENGTH, null));
    }

    @Test
    void reasoningOnlyLength_retriesWithReasoningDisabled_andCompletes() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        mockStreams(
                reasoningOnly("long hidden reasoning"),
                List.of(new LLMEvent.TextDelta("final answer"), new LLMEvent.Finish(FinishReason.STOP, null)));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.COMPLETE, result.outcome());
        assertEquals("final answer", result.content());
        assertEquals(FinishReason.STOP, result.finishReason());
        assertEquals(2, streamCalls.get());
        ChatCompletionRequestDTO first = requests.get(0);
        ChatCompletionRequestDTO retry = requests.get(1);
        assertEquals(ReasoningEffort.LOW, first.getReasoningEffort());
        assertEquals(16_000, first.getMaxTokens());
        assertEquals(ReasoningEffort.NONE, retry.getReasoningEffort());
        assertNotNull(retry.getThinking());
        assertEquals("disabled", retry.getThinking().getType());
        assertEquals(Boolean.FALSE, retry.getEnableThinking());
        assertEquals(16_000, retry.getMaxTokens());
        assertEquals(first.getMessages().size(), retry.getMessages().size());
        assertEquals(0, metas.get(0).getTurnNo());
        assertEquals(0, metas.get(1).getTurnNo());
        assertEquals(null, metas.get(0).getRetryAttempt());
        assertEquals(null, metas.get(1).getRetryAttempt());
    }

    @Test
    void reasoningOnlyLength_retryCanProduceToolCalls() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        mockStreams(
                reasoningOnly("planning the tool call"),
                List.of(new LLMEvent.ToolCall("call-1", "builtin_5", "{}"),
                        new LLMEvent.Finish(FinishReason.TOOL_CALLS, null)));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.TOOL_CALLS, result.outcome());
        assertEquals(1, result.toolCalls().size());
        assertEquals("call-1", result.toolCalls().get(0).id());
        assertEquals(2, streamCalls.get());
        assertEquals(ReasoningEffort.NONE, requests.get(1).getReasoningEffort());
        assertEquals("", lastTurnReasoning.get(),
                "failed reasoning-only attempt reasoning must not leak into the successful retry message");
    }

    @Test
    void outputExhaustedOnPrimary_compactionNoProgress_fallsBackToNextRoute() throws Exception {
        ModelRouteFullVO primary = new ModelRouteFullVO();
        primary.setId(4L);
        primary.setCompany("deepseek");
        primary.setBaseUrl("http://fixture.local");
        primary.setModelName("deepseek-flash");
        primary.setMaxInputTokens(64_000L);
        primary.setMaxOutputTokens(16_000L);
        ModelRouteFullVO fallback = new ModelRouteFullVO();
        fallback.setId(3L);
        fallback.setCompany("deepseek");
        fallback.setBaseUrl("http://fixture.local");
        fallback.setModelName("deepseek-v4-pro");
        fallback.setMaxInputTokens(1_000_000L);
        fallback.setMaxOutputTokens(384_000L);
        route = primary;
        when(routeListBuilder.fromContext(any())).thenReturn(List.of(primary, fallback));
        when(compactionService.resolveNominalChatMaxOutput(any(), any())).thenReturn(16_000);
        when(compactionService.resolveRequestMaxOutput(anyLong(), anyLong(), anyInt()))
                .thenAnswer(inv -> ((Long) inv.getArgument(0)) < 100_000L ? 0 : 16_000);
        when(compactionService.evaluate(any(), any(), any())).thenAnswer(inv -> {
            ModelRouteFullVO r = inv.getArgument(1);
            long maxInput = r.getMaxInputTokens() == null ? 0 : r.getMaxInputTokens();
            boolean exhaustedRoute = maxInput < 100_000L;
            return new CompactionService.CompactionDecision(exhaustedRoute, 0, 0, 0,
                    exhaustedRoute ? 70_000 : 1_000, 50_000, maxInput);
        });
        when(compactionService.compact(any(), any(), any())).thenReturn(CompactionOutcome.NO_PROGRESS);
        when(compactionService.compactRun(any(), any(), any(), any(), anyInt(), any()))
                .thenReturn(new CompactionService.RunCompactionResult(
                        CompactionOutcome.NO_PROGRESS, List.of(), 0, null, 0, 0));
        when(compactionService.reclaimOversizedContext(any(), any(), any(), any(), anyInt(), any()))
                .thenReturn(new CompactionService.RunCompactionResult(
                        CompactionOutcome.NO_PROGRESS, List.of(), 0, null, 0, 0));
        mockStreams(List.of(new LLMEvent.TextDelta("fallback ok"),
                new LLMEvent.Finish(FinishReason.STOP, null)));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.COMPLETE, result.outcome());
        assertEquals("fallback ok", result.content());
        assertEquals(1, streamCalls.get(), "primary route must be skipped without a stream call");
        assertEquals("deepseek-v4-pro", requests.get(0).getModel());
    }

    @Test
    void contentTruncation_doesNotTriggerReasoningRecovery() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        mockStreams(List.of(new LLMEvent.TextDelta("partial answer"),
                new LLMEvent.Finish(FinishReason.LENGTH, null)));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.ERROR, result.outcome());
        assertTrue(result.errorMessage().contains("output truncated by max_tokens (finish_reason=length)"),
                result.errorMessage());
        assertEquals(1, streamCalls.get());
    }

    @Test
    void emptyLengthWithoutReasoning_doesNotTriggerReasoningRecovery() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        mockStreams(List.of(new LLMEvent.Finish(FinishReason.LENGTH, null)));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.ERROR, result.outcome());
        assertTrue(result.errorMessage().contains("output truncated by max_tokens (finish_reason=length)"),
                result.errorMessage());
        assertEquals(1, streamCalls.get());
    }

    @Test
    void reasoningOnlyLength_withoutNoneSupport_failsWithoutRetry() throws Exception {
        routeWithLevels(DEEPSEEK_WITHOUT_NONE);
        mockStreams(reasoningOnly("no feasible none level"));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.ERROR, result.outcome());
        assertEquals(RunnerConstants.RUN_REASONING_TRUNCATED_MSG, result.errorMessage());
        assertEquals(1, streamCalls.get());
    }

    @Test
    void reasoningOnlyLength_retryStillReasoningOnly_stopsAfterOneRetry() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        mockStreams(reasoningOnly("first reasoning"), reasoningOnly("second reasoning"));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.ERROR, result.outcome());
        assertEquals(RunnerConstants.RUN_REASONING_TRUNCATED_MSG, result.errorMessage());
        assertEquals(FinishReason.LENGTH, result.finishReason());
        assertEquals(2, streamCalls.get());
        assertEquals(ReasoningEffort.NONE, requests.get(1).getReasoningEffort());
    }

    @Test
    void cancellationAfterFirstStream_doesNotStartReasoningRecovery() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        cancelAfterFirst = Boolean.TRUE;
        mockStreams(reasoningOnly("about to cancel"));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.CANCELLED, result.outcome());
        assertEquals(1, streamCalls.get());
        verify(kernelLlmService, times(1)).stream(anyString(), anyString(), any(), anyString(), any(),
                any(), any());
    }

    @Test
    void reasoningRecoveryDisabled_doesNotRetry() throws Exception {
        routeWithLevels(DEEPSEEK_WITH_NONE);
        AgentRuntimeProperties.RunnerConfig cfg = new AgentRuntimeProperties.RunnerConfig();
        cfg.getReasoningTruncation().setEnabled(false);
        when(properties.getRunner()).thenReturn(cfg);
        mockStreams(reasoningOnly("disabled recovery"));

        TurnResult result = runTurn();

        assertEquals(TurnOutcome.ERROR, result.outcome());
        assertEquals(RunnerConstants.RUN_REASONING_TRUNCATED_MSG, result.errorMessage());
        assertEquals(1, streamCalls.get());
    }
}
