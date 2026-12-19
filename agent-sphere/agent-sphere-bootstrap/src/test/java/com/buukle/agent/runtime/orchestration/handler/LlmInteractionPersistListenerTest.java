package com.buukle.agent.runtime.orchestration.handler;

import com.buukle.agent.instance.dtvo.vo.AgentLlmInteractionRecordVO;
import com.buukle.agent.instance.spi.AgentLlmInteractionRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.model.dtvo.dto.TokenUsage;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionEvent;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionMeta;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionType;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.UsageEventType;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LlmInteractionPersistListenerTest {

    @Mock
    AgentLlmInteractionRecordSpi interactionRecordSpi;
    @Mock
    RunSpi runSpi;
    @Mock
    TimelineRecorder timelineRecorder;
    @Mock
    CompactionService compactionService;
    @Mock
    ApplicationEventPublisher eventPublisher;

    private LlmInteractionPersistListener listener() {
        return new LlmInteractionPersistListener(
                interactionRecordSpi,
                runSpi,
                timelineRecorder,
                compactionService,
                eventPublisher);
    }

    @Test
    void publishesUsageUpdatedSignalAfterPersistingUsage() {
        when(interactionRecordSpi.createRecord(any(AgentLlmInteractionRecordVO.class)))
                .thenReturn(55L);
        TokenUsage usage = new TokenUsage();
        usage.setPromptTokens(100);
        usage.setCompletionTokens(20);
        usage.setTotalTokens(120);
        LlmInteractionMeta meta = new LlmInteractionMeta(7L, 3L, LlmInteractionType.CHAT_REPLY);
        LlmInteractionEvent event = new LlmInteractionEvent(
                this, meta, "model", "req", "resp", "reply", null, usage, 12L, true, null);

        listener().handle(event);

        ArgumentCaptor<Object> published = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(published.capture());
        RuntimeEventVO runtimeEvent = (RuntimeEventVO) published.getValue();
        assertSame(UsageEventType.USAGE_UPDATED, runtimeEvent.getEventType());
        RuntimeEventDataVO data = runtimeEvent.getData();
        assertEquals(3L, data.getSessionId());
        assertEquals(7L, data.getRunId());
    }

    @Test
    void skipsUsageSignalWhenUsageIsMissing() {
        when(interactionRecordSpi.createRecord(any(AgentLlmInteractionRecordVO.class)))
                .thenReturn(56L);
        LlmInteractionMeta meta = new LlmInteractionMeta(7L, 3L, LlmInteractionType.CHAT_REPLY);
        LlmInteractionEvent event = new LlmInteractionEvent(
                this, meta, "model", "req", "resp", "reply", null, null, 12L, true, null);

        listener().handle(event);

        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void nonRetainingMetaSkipsAllPersistence() {
        // Defense in depth: even if a non-retaining event ever reaches the listener, nothing is written.
        LlmInteractionMeta meta = new LlmInteractionMeta(null, null, LlmInteractionType.COMPLETIONS)
                .setNonRetaining(true);
        LlmInteractionEvent event = new LlmInteractionEvent(
                this, meta, "model", "req-with-insight-facts", "resp-with-insight-facts", "reply", null, null, 12L, true, null);

        listener().handle(event);

        org.mockito.Mockito.verifyNoInteractions(interactionRecordSpi, runSpi, timelineRecorder, compactionService, eventPublisher);
    }
}
