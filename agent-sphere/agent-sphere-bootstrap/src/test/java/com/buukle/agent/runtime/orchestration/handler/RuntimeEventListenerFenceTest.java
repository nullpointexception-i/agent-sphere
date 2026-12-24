package com.buukle.agent.runtime.orchestration.handler;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.AgentUserInLoopRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.infrastructure.eventbus.RedisEventBus;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.support.ReasoningBufferStore;
import com.buukle.agent.runtime.orchestration.sse.SseEventCache;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RuntimeEventListenerFenceTest {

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

    @Test
    void staleExecutionFenceEventIsDroppedBeforeRunAndTimelineWrites() {
        when(runSpi.isExecutionFenceCurrent(9L, 2L)).thenReturn(false);
        RuntimeEventVO event = new RuntimeEventVO(RunStatus.COMPLETED,
                RuntimeEventDataVO.builder()
                        .sessionId(1L)
                        .runId(9L)
                        .executionFence(2L)
                        .assistantReply("stale")
                        .build());

        listener.onEvent(event);

        verify(runSpi, never()).getRun(any());
        verify(runSpi, never()).updateRun(any());
        verify(timelineRecorder, never()).closeAssistant(any(), any(), any());
        verify(eventCache, never()).appendSessionEvent(any(), any());
    }

    @Test
    void currentExecutionFenceEventUpdatesRunNormally() {
        when(runSpi.isExecutionFenceCurrent(9L, 3L)).thenReturn(true);
        com.buukle.agent.instance.dtvo.vo.RunVO run = new com.buukle.agent.instance.dtvo.vo.RunVO();
        run.setId(9L);
        run.setSessionId(1L);
        when(runSpi.getRun(9L)).thenReturn(run);
        RuntimeEventVO event = new RuntimeEventVO(RunStatus.CANCELLED,
                RuntimeEventDataVO.builder()
                        .sessionId(1L)
                        .runId(9L)
                        .executionFence(3L)
                        .build());

        listener.onEvent(event);

        verify(runSpi).updateRun(run);
        verify(timelineRecorder).closeAssistant(1L, 9L,
                com.buukle.agent.instance.dtvo.enums.TimelineState.CANCELLED.getCode());
    }
}
