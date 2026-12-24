package com.buukle.agent.runtime.orchestration.handler;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.PendingWaitKind;
import com.buukle.agent.common.event.EventType;
import com.buukle.agent.common.event.UserInLoopRecordStatus;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.enums.TimelineState;
import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.AgentUserInLoopRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.infrastructure.eventbus.RedisEventBus;
import com.buukle.agent.runtime.kernel.constants.RuntimeEventTypeConstant;
import com.buukle.agent.runtime.kernel.port.vo.ClarificationStatus;
import com.buukle.agent.runtime.kernel.port.vo.CompactionStatus;
import com.buukle.agent.runtime.kernel.port.vo.FlowEventType;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.ToolApprovalEvent;
import com.buukle.agent.runtime.kernel.port.vo.ToolCallStatus;
import com.buukle.agent.runtime.kernel.support.ReasoningBufferStore;
import com.buukle.agent.runtime.orchestration.chrome.ChromeCommandEvent;
import com.buukle.agent.runtime.orchestration.sse.SseEventCache;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RuntimeEventListenerStateTest {

    @Mock
    SseEventCache eventCache;
    @Mock
    RedisEventBus eventBus;
    @Mock
    RunSpi runSpi;
    @Mock
    AgentUserInLoopRecordSpi hitlRecordSpi;
    @Mock
    AgentToolCallRecordSpi toolCallRecordSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    AgentRuntimeProperties runtimeProperties;
    @Mock
    ReasoningBufferStore reasoningBufferStore;
    @Mock
    TimelineRecorder timelineRecorder;
    @Mock
    ToolApprovalSpi toolApprovalSpi;
    @Mock
    com.buukle.agent.common.file.ToolResultImageNormalizer toolResultImageNormalizer;

    RuntimeEventListener listener;

    @BeforeEach
    void setUp() {
        listener = new RuntimeEventListener(eventCache, eventBus, runSpi, hitlRecordSpi,
                toolCallRecordSpi, sessionSpi, runtimeProperties, reasoningBufferStore,
                timelineRecorder, toolApprovalSpi, toolResultImageNormalizer);
    }

    private static RunVO run(long id) {
        RunVO run = new RunVO();
        run.setId(id);
        run.setSessionId(1L);
        run.setStatus(RunStatus.RUNNING.name());
        return run;
    }

    private RuntimeEventDataVO runEventData(Long runId, Long sessionId) {
        return RuntimeEventDataVO.builder().runId(runId).sessionId(sessionId).build();
    }

    @Test
    void runLifecycle_pendingRunningMissingAndRunIdNull() {
        listener.onEvent(new RuntimeEventVO(RunStatus.PENDING, runEventData(null, 1L)));
        verify(runSpi, never()).getRun(any());

        when(runSpi.getRun(9L)).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.RUNNING, runEventData(9L, 1L)));
        verify(runSpi, never()).updateStatusIfActive(anyLong(), anyString());

        RunVO run = run(9L);
        when(runSpi.getRun(9L)).thenReturn(run);
        listener.onEvent(new RuntimeEventVO(RunStatus.PENDING, runEventData(9L, 1L)));
        listener.onEvent(new RuntimeEventVO(RunStatus.RUNNING, runEventData(9L, 1L)));
        verify(runSpi).updateStatusIfActive(9L, "PENDING");
        verify(runSpi).updateStatusIfActive(9L, "RUNNING");
    }

    @Test
    void runLifecycle_awaitingWaitingAndTerminalStates() {
        RunVO run = run(9L);
        when(runSpi.getRun(9L)).thenReturn(run);
        when(timelineRecorder.recordRunTerminal(any(), any(), any())).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.AWAITING_USER, runEventData(9L, 1L)));
        verify(runSpi).updateStatusIfActive(9L, "AWAITING_USER");
        verify(timelineRecorder).recordRunTerminal(eq(1L), eq(9L), eq(RunStatus.AWAITING_USER));

        when(timelineRecorder.recordRunTerminal(any(), any(), any(), any()))
                .thenReturn(new TimelineRecorder.RunStatusRow(5L, "waiting"));
        listener.onEvent(new RuntimeEventVO(RunStatus.WAITING, runEventData(9L, 1L)));
        verify(runSpi).updateStatusIfActive(9L, "WAITING");
        verify(timelineRecorder).recordRunTerminal(eq(1L), eq(9L), eq(RunStatus.WAITING), isNull());

        RunVO run2 = run(10L);
        when(runSpi.getRun(10L)).thenReturn(run2);
        when(timelineRecorder.recordRunTerminal(eq(1L), eq(10L), eq(RunStatus.COMPLETED)))
                .thenReturn(new TimelineRecorder.RunStatusRow(7L, "done"));
        org.mockito.Mockito.clearInvocations(eventCache);
        RuntimeEventDataVO completed = RuntimeEventDataVO.builder()
                .runId(10L).sessionId(1L).type("task").assistantReply("answer").build();
        listener.onEvent(new RuntimeEventVO(RunStatus.COMPLETED, completed));
        verify(runSpi).updateRun(run2);
        assertEquals("task", run2.getType());
        assertEquals("answer", run2.getAssistantReply());
        assertEquals(RunStatus.COMPLETED.name(), run2.getStatus());
        verify(timelineRecorder).closeAssistant(1L, 10L, TimelineState.COMPLETED.getCode());
        ArgumentCaptor<Object> cached = ArgumentCaptor.forClass(Object.class);
        verify(eventCache).appendSessionEvent(eq(1L), cached.capture());
        RuntimeEventVO cachedEvent = (RuntimeEventVO) cached.getAllValues().stream()
                .filter(RuntimeEventVO.class::isInstance).findFirst().orElseThrow();
        assertEquals(7L, cachedEvent.getData().getSeq());
        assertEquals("done", cachedEvent.getData().getStatusTitle());

        RunVO run3 = run(11L);
        when(runSpi.getRun(11L)).thenReturn(run3);
        when(timelineRecorder.recordRunTerminal(eq(1L), eq(11L), eq(RunStatus.FAILED))).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.FAILED, RuntimeEventDataVO.builder()
                .runId(11L).sessionId(1L).errorMessage("bad").build()));
        verify(runSpi).updateRun(run3);
        assertEquals("bad", run3.getErrorMessage());
        verify(timelineRecorder).closeAssistant(1L, 11L, TimelineState.FAILED.getCode());

        RunVO run4 = run(12L);
        when(runSpi.getRun(12L)).thenReturn(run4);
        when(timelineRecorder.recordRunTerminal(eq(1L), eq(12L), eq(RunStatus.CANCELLED)))
                .thenReturn(new TimelineRecorder.RunStatusRow(0L, "cancelled"));
        listener.onEvent(new RuntimeEventVO(RunStatus.CANCELLED, runEventData(12L, 1L)));
        verify(runSpi).updateRun(run4);
        verify(timelineRecorder).closeAssistant(1L, 12L, TimelineState.CANCELLED.getCode());

        RunVO run5 = run(13L);
        when(runSpi.getRun(13L)).thenReturn(run5);
        when(timelineRecorder.recordRunTerminal(eq(1L), eq(13L), eq(RunStatus.FAILED))).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.FAILED, RuntimeEventDataVO.builder()
                .runId(13L).sessionId(1L).errorMessage("   ").build()));
        assertEquals(null, run5.getErrorMessage());

        RunVO run6 = run(14L);
        when(runSpi.getRun(14L)).thenReturn(run6);
        when(timelineRecorder.recordRunTerminal(eq(1L), eq(14L), eq(RunStatus.COMPLETED))).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.COMPLETED, RuntimeEventDataVO.builder()
                .runId(14L).sessionId(1L).build()));
        RunVO run7 = run(15L);
        when(runSpi.getRun(15L)).thenReturn(run7);
        when(timelineRecorder.recordRunTerminal(eq(1L), eq(15L), eq(RunStatus.FAILED))).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.FAILED, RuntimeEventDataVO.builder()
                .runId(15L).sessionId(1L).build()));
    }

    @Test
    void runLifecycle_waitingRetryTitlesCoverAllHints() {
        RunVO run = run(9L);
        when(runSpi.getRun(9L)).thenReturn(run);
        when(timelineRecorder.recordRunTerminal(any(), any(), any(), any())).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.WAITING, runEventData(9L, 1L)));
        listener.onEvent(new RuntimeEventVO(RunStatus.WAITING, RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).assistantReply("custom").build()));

        String[][] hints = {
                {"provider_busy", "1"}, {"connect_timeout", "1"}, {"rate_limited", "1"}, {"unknown", "1"},
                {"provider_busy", "0"}
        };
        for (String[] hint : hints) {
            var b = RuntimeEventDataVO.builder()
                    .runId(9L).sessionId(1L).waitKind(PendingWaitKind.LLM_RETRY).retryHint(hint[0]);
            if ("1".equals(hint[1])) {
                b.retryAttempt(1).retryMax(3).nextRetryAt(System.currentTimeMillis())
                        .retryHttpStatus(429);
            }
            listener.onEvent(new RuntimeEventVO(RunStatus.WAITING, b.build()));
        }
        listener.onEvent(new RuntimeEventVO(RunStatus.WAITING, RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).waitKind(PendingWaitKind.LLM_RETRY).retryHint("provider_busy")
                .retryAttempt(1).build()));
        ArgumentCaptor<String> titles = ArgumentCaptor.forClass(String.class);
        verify(timelineRecorder, org.mockito.Mockito.atLeast(5))
                .recordRunTerminal(eq(1L), eq(9L), eq(RunStatus.WAITING), titles.capture());
        assertEquals(true, titles.getAllValues().stream().anyMatch(t -> t != null && t.contains("1/3")));
        assertEquals(true, titles.getAllValues().stream().anyMatch(t -> t != null && t.contains("HTTP 429")));
    }

    @Test
    void runLifecycle_flushesReasoningWithAndWithoutTruncation() {
        AgentRuntimeProperties.RunnerConfig cfg = new AgentRuntimeProperties.RunnerConfig();
        cfg.setMaxReasoningChars(5);
        lenient().when(runtimeProperties.getRunner()).thenReturn(cfg);
        RunVO run = run(20L);
        when(runSpi.getRun(20L)).thenReturn(run);
        when(reasoningBufferStore.drain(20L)).thenReturn("1234567890");
        when(timelineRecorder.recordRunTerminal(any(), any(), any())).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.CANCELLED, runEventData(20L, 1L)));
        assertEquals("12345", run.getReasoning());

        RunVO run2 = run(21L);
        when(runSpi.getRun(21L)).thenReturn(run2);
        when(reasoningBufferStore.drain(21L)).thenReturn("hi");
        when(timelineRecorder.recordRunTerminal(any(), any(), any())).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.CANCELLED, runEventData(21L, 1L)));
        assertEquals("hi", run2.getReasoning());

        RunVO run3 = run(22L);
        when(runSpi.getRun(22L)).thenReturn(run3);
        when(reasoningBufferStore.drain(22L)).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(RunStatus.CANCELLED, runEventData(22L, 1L)));
        assertEquals(null, run3.getReasoning());
    }

    @Test
    void flowEvent_coversCompactionStreamingAndReasoningBranches() {
        RuntimeEventDataVO noRun = RuntimeEventDataVO.builder().sessionId(1L).build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.CONTENT_TOKEN, noRun));

        RuntimeEventDataVO compaction = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).reasoningSubType(RuntimeEventTypeConstant.REASONING_SUB_TYPE_COMPACTION_OUTPUT)
                .build();
        when(timelineRecorder.stampCompactionSeq(compaction)).thenReturn(compaction);
        listener.onEvent(new RuntimeEventVO(FlowEventType.CONTENT_TOKEN, compaction));
        verify(timelineRecorder).stampCompactionSeq(compaction);

        RuntimeEventDataVO content = RuntimeEventDataVO.builder().runId(9L).sessionId(1L).build();
        when(timelineRecorder.stampStreamingSeq(1L, 9L, content)).thenReturn(content);
        listener.onEvent(new RuntimeEventVO(FlowEventType.CONTENT_TOKEN, content));
        verify(timelineRecorder).stampStreamingSeq(1L, 9L, content);

        RuntimeEventDataVO subContent = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).subAgentRunId(5L).build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.CONTENT_TOKEN, subContent));
        verify(timelineRecorder, never()).stampStreamingSeq(1L, 9L, subContent);

        RuntimeEventDataVO blankReasoning = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).subAgentRunId(5L)
                .reasoningType(RuntimeEventTypeConstant.REASONING_TYPE_LLM).response(" ").build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.REASONING_TOKEN, blankReasoning));

        RuntimeEventDataVO systemReasoning = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).subAgentRunId(5L)
                .reasoningType(RuntimeEventTypeConstant.REASONING_TYPE_SYSTEM).response("thinking").build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.REASONING_TOKEN, systemReasoning));

        RuntimeEventDataVO systemReasoningNoSub = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L)
                .reasoningType(RuntimeEventTypeConstant.REASONING_TYPE_SYSTEM).response(null).build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.REASONING_TOKEN, systemReasoningNoSub));

        RuntimeEventDataVO nullResponse = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).subAgentRunId(5L)
                .reasoningType(RuntimeEventTypeConstant.REASONING_TYPE_LLM).response(null).build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.REASONING_TOKEN, nullResponse));

        RuntimeEventDataVO llmReasoning = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L).subAgentRunId(5L)
                .reasoningType(RuntimeEventTypeConstant.REASONING_TYPE_LLM).response("thinking").build();
        listener.onEvent(new RuntimeEventVO(FlowEventType.REASONING_TOKEN, llmReasoning));
        verify(reasoningBufferStore).accumulate(9L, "thinking");

        RuntimeEventDataVO llmReasoningNoSub = RuntimeEventDataVO.builder()
                .runId(9L).sessionId(1L)
                .reasoningType(RuntimeEventTypeConstant.REASONING_TYPE_LLM).response("think2").build();
        when(timelineRecorder.stampStreamingSeq(1L, 9L, llmReasoningNoSub))
                .thenReturn(llmReasoningNoSub);
        listener.onEvent(new RuntimeEventVO(FlowEventType.REASONING_TOKEN, llmReasoningNoSub));
        verify(reasoningBufferStore).accumulate(9L, "think2");
    }

    @Test
    void compactionClarificationAndApprovalEvents() {
        listener.onEvent(new RuntimeEventVO(CompactionStatus.PENDING, RuntimeEventDataVO.builder().build()));
        for (CompactionStatus status : CompactionStatus.values()) {
            RuntimeEventDataVO data = RuntimeEventDataVO.builder()
                    .sessionId(1L).runId(9L).publishId("p-" + status).compactRecordId(1L)
                    .assistantReply("1/2").build();
            when(timelineRecorder.recordCompaction(1L, 9L, "p-" + status, 1L,
                    status == CompactionStatus.PENDING || status == CompactionStatus.RUNNING
                            ? TimelineState.RUNNING.getCode()
                            : status == CompactionStatus.COMPLETED
                            ? TimelineState.COMPLETED.getCode()
                            : TimelineState.FAILED.getCode(), "1/2")).thenReturn(status == CompactionStatus.PENDING ? 5L : 0L);
            listener.onEvent(new RuntimeEventVO(status, data));
        }

        listener.onEvent(new RuntimeEventVO(ClarificationStatus.PENDING,
                RuntimeEventDataVO.builder().sessionId(1L).build()));
        for (ClarificationStatus status : ClarificationStatus.values()) {
            listener.onEvent(new RuntimeEventVO(status, RuntimeEventDataVO.builder()
                    .sessionId(1L).runId(9L).clarificationId("c1").prompt("q").build()));
        }
        verify(timelineRecorder).recordClarification(eq(1L), eq(9L), eq("c1"), eq(TimelineState.PENDING.getCode()), eq("q"));

        listener.onEvent(new RuntimeEventVO(ToolApprovalEvent.TOOL_APPROVAL_PENDING,
                RuntimeEventDataVO.builder().sessionId(1L).build()));
        listener.onEvent(new RuntimeEventVO(ToolApprovalEvent.TOOL_APPROVAL_PENDING,
                RuntimeEventDataVO.builder().sessionId(1L).runId(9L).build()));
        ToolApprovalVO approval = new ToolApprovalVO();
        approval.setId(7L);
        when(toolApprovalSpi.getByApprovalId("a1")).thenReturn(null);
        listener.onEvent(new RuntimeEventVO(ToolApprovalEvent.TOOL_APPROVAL_PENDING,
                RuntimeEventDataVO.builder().sessionId(1L).runId(9L).approvalId("a1").build()));
        when(toolApprovalSpi.getByApprovalId("a2")).thenReturn(approval);
        for (ToolApprovalEvent status : ToolApprovalEvent.values()) {
            listener.onEvent(new RuntimeEventVO(status, RuntimeEventDataVO.builder()
                    .sessionId(1L).runId(9L).approvalId("a2").build()));
        }
        verify(timelineRecorder).recordToolApproval(eq(1L), eq(9L), eq("a2"), eq(7L),
                eq(TimelineState.PENDING.getCode()), eq("Waiting for tool approval"));
    }

    @Test
    void chromeCommandSessionLifecycleAndUnknownEventBranches() {
        listener.onChromeCommand(new ChromeCommandEvent(null));
        com.buukle.agent.common.chrome.ChromeCommandDTO dto =
                new com.buukle.agent.common.chrome.ChromeCommandDTO();
        dto.setSessionId(1L);
        when(sessionSpi.getSession(1L)).thenReturn(null);
        listener.onChromeCommand(new ChromeCommandEvent(dto));
        SessionVO noOwner = new SessionVO();
        noOwner.setCreatedBy(" ");
        when(sessionSpi.getSession(1L)).thenReturn(noOwner);
        listener.onChromeCommand(new ChromeCommandEvent(dto));
        SessionVO nullOwner = new SessionVO();
        when(sessionSpi.getSession(1L)).thenReturn(nullOwner);
        listener.onChromeCommand(new ChromeCommandEvent(dto));
        SessionVO owner = new SessionVO();
        owner.setCreatedBy("alice");
        when(sessionSpi.getSession(1L)).thenReturn(owner);
        listener.onChromeCommand(new ChromeCommandEvent(dto));
        verify(eventBus).publish(eq(com.buukle.agent.common.eventbus.DistributedRuntimeConstants
                .TOPIC_CHROME_COMMAND), any());

        when(sessionSpi.getSession(1L)).thenThrow(new IllegalStateException("boom"));
        listener.onChromeCommand(new ChromeCommandEvent(dto));

        listener.onEvent(new RuntimeEventVO(com.buukle.agent.runtime.kernel.port.vo.SessionEventType.TITLE_UPDATED,
                RuntimeEventDataVO.builder().sessionId(1L).build()));

        EventType custom = new EventType() {
            @Override
            public String value() {
                return "custom";
            }
        };
        listener.onEvent(new RuntimeEventVO(custom, RuntimeEventDataVO.builder().sessionId(1L).build()));
        listener.onEvent(new RuntimeEventVO(custom, null));
    }

    @Test
    void allRunStatusesAndWrapReasoningDefault() throws Exception {
        RunVO run = run(30L);
        when(runSpi.getRun(30L)).thenReturn(run);
        when(timelineRecorder.recordRunTerminal(any(), any(), any())).thenReturn(null);
        when(timelineRecorder.recordRunTerminal(any(), any(), any(), any())).thenReturn(null);
        for (RunStatus status : RunStatus.values()) {
            listener.onEvent(new RuntimeEventVO(status, runEventData(30L, 1L)));
        }
        java.lang.reflect.Method wrap = RuntimeEventListener.class.getDeclaredMethod(
                "wrapReasoning", RuntimeEventVO.class, RuntimeEventDataVO.class, String.class);
        wrap.setAccessible(true);
        Object wrapped = wrap.invoke(null,
                new RuntimeEventVO(RunStatus.PENDING, runEventData(30L, 1L)),
                RuntimeEventDataVO.builder().sessionId(1L).build(), "unknown_sub_type");
        org.junit.jupiter.api.Assertions.assertNotNull(wrapped);
    }

    @Test
    void toolCallAndUserInLoopAndNullSessionBranches() {
        for (ToolCallStatus status : ToolCallStatus.values()) {
            listener.onEvent(new RuntimeEventVO(status, RuntimeEventDataVO.builder()
                    .sessionId(1L).toolName("tool").displayNameCn("Tool").build()));
        }
        listener.onEvent(new RuntimeEventVO(ToolCallStatus.RUNNING,
                RuntimeEventDataVO.builder().sessionId(1L).toolName(null).build()));
        listener.onEvent(new RuntimeEventVO(ToolCallStatus.RUNNING,
                RuntimeEventDataVO.builder().sessionId(1L).toolName("onlyName").build()));

        for (UserInLoopRecordStatus status : UserInLoopRecordStatus.values()) {
            listener.onEvent(new RuntimeEventVO(status, RuntimeEventDataVO.builder().build()));
        }
        listener.onEvent(new RuntimeEventVO(
                com.buukle.agent.runtime.kernel.port.vo.ChromeCommandEventType.values()[0],
                RuntimeEventDataVO.builder().build()));

        listener.onEvent(new RuntimeEventVO(RunStatus.PENDING, RuntimeEventDataVO.builder().build()));
        verify(timelineRecorder, never()).recordRunTerminal(any(), any(), any(RunStatus.class));
    }

    @Test
    void convertedBackgroundToolSkipsRegularToolTimelineUpdates() {
        AgentToolCallRecordVO vo = new AgentToolCallRecordVO();
        vo.setId(99L);
        vo.setBackgroundTask(true);
        RuntimeEventDataVO data = RuntimeEventDataVO.builder()
                .sessionId(1L)
                .runId(9L)
                .toolName("builtin_5")
                .displayNameCn("Chrome")
                .publishId(RuntimeEventTypeConstant.PUBLISH_ID_TOOL + "call-1")
                .build();

        when(toolCallRecordSpi.getLatestByStepId(anyLong())).thenReturn(vo);
        listener.onEvent(new RuntimeEventVO(ToolCallStatus.RUNNING, data));
        listener.onEvent(new RuntimeEventVO(ToolCallStatus.SUCCEEDED,
                data.toBuilder().artifact("{\"status\":\"running\"}").build()));

        verify(timelineRecorder, never()).recordTool(any(), any(), any(), any(), any(), any());
        verify(timelineRecorder, org.mockito.Mockito.atLeastOnce())
                .removeTool(eq(9L), anyString());
        verify(toolCallRecordSpi, org.mockito.Mockito.atLeastOnce())
                .updateStatus(eq(99L), anyString(), any(), any());
    }
}