package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.instance.dtvo.vo.AgentCompactRecordVO;
import com.buukle.agent.instance.dtvo.vo.SessionContextVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.AgentCompactRecordSpi;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionContextSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.dto.complete.FunctionDefinitionDTO;
import com.buukle.agent.model.dtvo.dto.complete.ToolCallDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.runtime.kernel.config.FallbackRouteExecutor;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.contract.CompactionOutcome;
import com.buukle.agent.runtime.kernel.loader.HistoryLoader;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.port.ChatAttachmentResolver;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.lang.reflect.Field;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SessionContextServiceTest {

    private static final long SESSION_ID = 700L;
    private static final long RUN1 = 1001L;
    private static final long RUN2 = 1002L;

    /** Minimal CAS-capable in-memory SPI. */
    private static final class FakeSpi implements SessionContextSpi {
        private final Map<Long, SessionContextVO> rows = new HashMap<>();
        private int failUpdates = 0;

        void failNextUpdates(int count) {
            this.failUpdates = count;
        }

        @Override
        public SessionContextVO get(Long sessionId) {
            SessionContextVO v = rows.get(sessionId);
            if (v == null) return null;
            SessionContextVO copy = new SessionContextVO();
            copy.setSessionId(v.getSessionId());
            copy.setSummary(v.getSummary());
            copy.setTailJson(v.getTailJson());
            copy.setAnchorIndex(v.getAnchorIndex());
            copy.setAnchorRunId(v.getAnchorRunId());
            copy.setVersion(v.getVersion());
            return copy;
        }

        @Override
        public SessionContextVO createIfAbsent(Long sessionId) {
            SessionContextVO v = new SessionContextVO();
            v.setSessionId(sessionId);
            v.setAnchorIndex(0);
            v.setVersion(0L);
            rows.put(sessionId, v);
            return get(sessionId);
        }

        @Override
        public boolean update(Long sessionId, String summary, String tailJson, int anchorIndex,
                              Long anchorRunId, long expectedVersion) {
            if (failUpdates > 0) {
                failUpdates--;
                return false;
            }
            SessionContextVO v = rows.get(sessionId);
            if (v == null || v.getVersion() != expectedVersion) return false;
            v.setSummary(summary);
            v.setTailJson(tailJson);
            v.setAnchorIndex(anchorIndex);
            v.setAnchorRunId(anchorRunId);
            v.setVersion(expectedVersion + 1);
            return true;
        }
    }

    private static ChatMessageDTO msg(String role, String content) {
        return new ChatMessageDTO().setRole(role).setContent(content);
    }

    private static void inject(Object target, String fieldName, Object value) throws Exception {
        Field f = target.getClass().getDeclaredField(fieldName);
        f.setAccessible(true);
        f.set(target, value);
    }

    @Test
    void tailWrittenInRun1IsInheritedByNewRunAndResumableAnchor() throws Exception {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        List<ChatMessageDTO> run1 = new ArrayList<>();
        run1.add(msg("system", "SYS"));
        run1.add(msg("user", "r1 task"));
        run1.add(msg("assistant", "r1 progress"));

        assertTrue(context.updateTail(SESSION_ID, RUN1, run1, 1, null));
        SessionContextService.Snapshot snapshot = context.load(SESSION_ID);
        assertNotNull(snapshot);
        assertEquals(2, snapshot.tail().size());
        assertEquals(0, snapshot.anchorIndex());
        assertEquals(RUN1, snapshot.anchorRunId());

        HistoryLoader loader = new HistoryLoader(mock(RunSpi.class), mock(AgentCompactRecordSpi.class),
                mock(AgentToolCallRecordSpi.class), mock(com.buukle.agent.instance.spi.AgentLlmInteractionRecordSpi.class),
                new AgentRuntimeProperties(), mock(ChatAttachmentResolver.class));
        inject(loader, "sessionContextService", context);

        HistoryLoader.HistoryResult inherited = loader.loadResult(SESSION_ID, RUN2, false);
        assertEquals(2, inherited.messages().size());
        assertEquals("r1 task", inherited.messages().get(0).getContent());
        assertEquals(-1, inherited.currentRunStart(), "new run starts its own anchor after the inherited tail");

        HistoryLoader.HistoryResult resumed = loader.loadResult(SESSION_ID, RUN1, true);
        assertEquals(0, resumed.currentRunStart());
    }

    @Test
    void compactionSummaryAndTailAreInheritedByNewRun() throws Exception {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        List<ChatMessageDTO> tail = List.of(msg("user", "r1 task"), msg("assistant", "recent answer"));
        assertTrue(context.commitCompaction(SESSION_ID, RUN1, "SUM1", tail, 0));

        HistoryLoader loader = new HistoryLoader(mock(RunSpi.class), mock(AgentCompactRecordSpi.class),
                mock(AgentToolCallRecordSpi.class), mock(com.buukle.agent.instance.spi.AgentLlmInteractionRecordSpi.class),
                new AgentRuntimeProperties(), mock(ChatAttachmentResolver.class));
        inject(loader, "sessionContextService", context);

        HistoryLoader.HistoryResult newRun = loader.loadResult(SESSION_ID, RUN2, false);
        assertEquals(3, newRun.messages().size());
        assertTrue(newRun.messages().get(0).getContent().toString().startsWith(RunnerConstants.HISTORY_SUMMARY_PREFIX));
        assertTrue(newRun.messages().get(0).getContent().toString().contains("SUM1"));
        assertEquals("r1 task", newRun.messages().get(1).getContent());
        assertEquals("recent answer", newRun.messages().get(2).getContent());

        assertEquals(1, loader.loadResult(SESSION_ID, RUN1, true).currentRunStart());
    }

    @Test
    void danglingToolCallGetsPlaceholderResultInPersistedTail() {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        List<ChatMessageDTO> messages = new ArrayList<>();
        messages.add(msg("system", "SYS"));
        messages.add(msg("user", "run task"));
        ChatMessageDTO assistant = new ChatMessageDTO().setRole("assistant").setContent(null);
        assistant.setToolCalls(List.of(ToolCallDTO.builder().id("call-1").type("function")
                .function(FunctionDefinitionDTO.builder().name("tool").arguments("{}").build()).build()));
        messages.add(assistant);

        assertTrue(context.updateTail(SESSION_ID, RUN1, messages, 1, null));
        List<ChatMessageDTO> tail = context.load(SESSION_ID).tail();
        assertEquals(3, tail.size());
        assertEquals("tool", tail.get(2).getRole());
        assertEquals("call-1", tail.get(2).getToolCallId());
    }

    @Test
    void loadSummary_readsRollingContextSummary() {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        context.commitCompaction(SESSION_ID, RUN1, "SUM-1",
                List.of(msg("user", "task"), msg("assistant", "answer")), 0);

        assertEquals("SUM-1", context.loadSummary(SESSION_ID));
        assertEquals(null, context.loadSummary(999L));
    }

    @Test
    void updateSummary_preservesTailAnchorAndBumpsVersion() {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        List<ChatMessageDTO> tail = List.of(msg("user", "recent task"), msg("assistant", "recent answer"));
        context.commitCompaction(SESSION_ID, RUN1, "OLD-SUM", tail, 0);
        SessionContextService.Snapshot before = context.load(SESSION_ID);

        assertTrue(context.updateSummary(SESSION_ID, "NEW-SUM"));

        SessionContextService.Snapshot after = context.load(SESSION_ID);
        assertEquals("NEW-SUM", after.summary());
        assertEquals("NEW-SUM", context.loadSummary(SESSION_ID));
        assertEquals(before.tail(), after.tail());
        assertEquals(before.anchorIndex(), after.anchorIndex());
        assertEquals(before.anchorRunId(), after.anchorRunId());
        assertEquals(before.version() + 1, after.version());
    }

    @Test
    void updateSummary_createsContextRowWhenAbsent() {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);

        assertTrue(context.updateSummary(SESSION_ID, "MANUAL-SUM"));

        assertEquals("MANUAL-SUM", context.loadSummary(SESSION_ID));
        assertTrue(context.load(SESSION_ID).tail().isEmpty());
    }

    @Test
    void updateSummary_retriesCasConflict() {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        context.commitCompaction(SESSION_ID, RUN1, "OLD-SUM",
                List.of(msg("user", "task"), msg("assistant", "answer")), 0);
        spi.failNextUpdates(1);

        assertTrue(context.updateSummary(SESSION_ID, "RETRIED-SUM"));
        assertEquals("RETRIED-SUM", context.loadSummary(SESSION_ID));
        assertEquals(2L, context.load(SESSION_ID).version());
    }

    @Test
    void updateSummary_failsAfterCasRetriesExhausted() {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        context.commitCompaction(SESSION_ID, RUN1, "OLD-SUM",
                List.of(msg("user", "task"), msg("assistant", "answer")), 0);
        spi.failNextUpdates(3);

        assertFalse(context.updateSummary(SESSION_ID, "NEW-SUM"));
        assertEquals("OLD-SUM", context.loadSummary(SESSION_ID));
    }

    @Test
    void sessionCompactionMergesRetainedSummaryAndInheritedTailAcrossRuns() throws Exception {
        FakeSpi spi = new FakeSpi();
        SessionContextService context = new SessionContextService(spi);
        context.commitCompaction(SESSION_ID, RUN1, "OLD-SUM",
                List.of(msg("user", "old task"), msg("assistant", "old answer")), 0);

        AgentRuntimeProperties props = new AgentRuntimeProperties();
        props.getRunner().getCompaction().setBudgetRatio(0.7);
        props.getLlm().setStreamTimeout(Duration.ofSeconds(30));
        SessionSpi sessionSpi = mock(SessionSpi.class);
        RouteListBuilder routeListBuilder = mock(RouteListBuilder.class);
        KernelLlmService llm = mock(KernelLlmService.class);
        AgentCompactRecordSpi compactRecordSpi = mock(AgentCompactRecordSpi.class);
        CompactionService service = new CompactionService(props, mock(RunSpi.class), sessionSpi, llm,
                mock(ApiKeySpi.class), compactRecordSpi, mock(AgentToolCallRecordSpi.class),
                mock(ApplicationEventPublisher.class), routeListBuilder, new FallbackRouteExecutor(),
                mock(LlmRequestConfigurer.class));
        inject(service, "sessionContextService", context);

        ModelRouteFullVO route = new ModelRouteFullVO();
        route.setId(3L);
        route.setCompany("openai");
        route.setBaseUrl("http://fixture.local");
        route.setModelName("fixture-model");
        route.setMaxInputTokens(32_000L);
        route.setMaxOutputTokens(4_096L);
        SessionVO session = new SessionVO();
        session.setId(SESSION_ID);
        session.setAgentInstanceId(2L);
        lenient().when(sessionSpi.getSession(SESSION_ID)).thenReturn(session);
        lenient().when(routeListBuilder.fromInstance(2L)).thenReturn(List.of(route));
        AgentCompactRecordVO record = new AgentCompactRecordVO();
        record.setId(88L);
        when(compactRecordSpi.createRunRecord(SESSION_ID, RUN2)).thenReturn(record);
        AtomicReference<ChatCompletionRequestDTO> requestRef = new AtomicReference<>();
        when(llm.stream(anyString(), anyString(), any(), anyString(), any(), any(), any())).thenAnswer(inv -> {
            requestRef.set(inv.getArgument(4));
            @SuppressWarnings("unchecked")
            Consumer<LLMEvent> cb = inv.getArgument(5);
            cb.accept(new LLMEvent.TextDelta("NEW-SUM"));
            return CompletableFuture.completedFuture(null);
        });

        List<ChatMessageDTO> messages = new ArrayList<>();
        messages.add(msg("system", "SYS"));
        messages.add(msg("system", RunnerConstants.HISTORY_SUMMARY_PREFIX + "OLD-SUM"));
        messages.add(msg("user", "old task"));
        messages.add(msg("assistant", "old answer"));
        messages.add(msg("user", "new run task"));
        messages.add(msg("assistant", "a".repeat(4_000)));
        messages.add(msg("tool", "t".repeat(4_000)));
        messages.add(msg("assistant", "b".repeat(4_000)));
        int currentRunStart = 4;

        CompactionService.RunCompactionResult result =
                service.compactSessionContext(SESSION_ID, RUN2, null, messages, currentRunStart, List.of());
        assertEquals(CompactionOutcome.COMPLETED, result.outcome());
        assertNotNull(requestRef.get());
        assertTrue(requestRef.get().getMessages().get(1).getContent().toString().contains("OLD-SUM"),
                "previous session summary must be fed into the next compaction");
        SessionContextService.Snapshot snapshot = context.load(SESSION_ID);
        assertEquals("NEW-SUM", snapshot.summary());
        assertEquals(RUN2, snapshot.anchorRunId());
        assertEquals("new run task", snapshot.tail().get(snapshot.anchorIndex()).getContent(),
                "current run anchor is preserved at the head of the new tail");
        verify(compactRecordSpi).completeRunCompact(org.mockito.ArgumentMatchers.eq(88L),
                org.mockito.ArgumentMatchers.eq("OLD-SUM"), org.mockito.ArgumentMatchers.eq("NEW-SUM"),
                any(), anyString());
    }
}
