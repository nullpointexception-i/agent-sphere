package com.buukle.agent.runtime.kernel.model.invoke;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.complete.LlmStreamStats;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.spi.ModelProviderSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Duration;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

/**
 * Non-retaining calls must not publish {@link LlmInteractionEvent} — on success AND on failure —
 * so no request/response body ever reaches {@code agent_llm_interaction_record}. Default meta
 * (chat and every existing consumer) keeps publishing exactly as before.
 */
@ExtendWith(MockitoExtension.class)
class KernelLlmServiceNonRetentionTest {

    @Mock
    ModelProviderSpi modelProviderSpi;
    @Mock
    ApplicationEventPublisher eventPublisher;

    KernelLlmService service;

    @BeforeEach
    void setUp() {
        AgentRuntimeProperties props = new AgentRuntimeProperties();
        props.getLlm().setStreamTimeout(Duration.ofSeconds(5));
        service = new KernelLlmService(modelProviderSpi, eventPublisher, props,
                org.mockito.Mockito.mock(com.buukle.agent.instance.spi.AgentLlmInteractionRecordSpi.class));
    }

    private void emitEvents(LLMEvent... events) {
        doAnswer(inv -> {
            Consumer<LLMEvent> consumer = inv.getArgument(5);
            Runnable done = inv.getArgument(6);
            for (LLMEvent e : events) {
                consumer.accept(e);
            }
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), any(), anyString(),
                any(ChatCompletionRequestDTO.class), any(), any());
    }

    private void providerThrows() {
        doAnswer(inv -> {
            throw new IllegalStateException("connection reset");
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), any(), anyString(),
                any(ChatCompletionRequestDTO.class), any(), any());
    }

    private static LlmInteractionMeta nonRetainingMeta() {
        return new LlmInteractionMeta(null, null, LlmInteractionType.COMPLETIONS).setNonRetaining(true);
    }

    private static LlmInteractionMeta defaultMeta() {
        return new LlmInteractionMeta(null, null, LlmInteractionType.COMPLETIONS);
    }

    @Test
    void invokeSync_nonRetainingSuccess_shouldNotPublishInteractionEvent() {
        emitEvents(new LLMEvent.TextDelta("secret output"), new LLMEvent.Finish("stop", null));

        KernelLlmService.InvokeResult result = service.invokeSync("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), nonRetainingMeta(), 5);

        assertTrue(result.isSuccess());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void invokeSync_nonRetainingFailure_shouldNotPublishInteractionEvent() {
        providerThrows();

        KernelLlmService.InvokeResult result = service.invokeSync("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), nonRetainingMeta(), 5);

        assertFalse(result.isSuccess());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void invokeSync_nonRetainingEventError_shouldNotPublishInteractionEvent() {
        emitEvents(new LLMEvent.Error("upstream 400"));

        KernelLlmService.InvokeResult result = service.invokeSync("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), nonRetainingMeta(), 5);

        // invokeSync treats transport completion as success; the error event path must still not publish.
        verify(eventPublisher, never()).publishEvent(any());
        assertTrue(result.getContent().isEmpty());
    }

    @Test
    void invokeSync_defaultMetaSuccess_shouldStillPublishInteractionEvent() {
        emitEvents(new LLMEvent.TextDelta("hello"), new LLMEvent.Finish("stop", null));

        service.invokeSync("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), defaultMeta(), 5);

        verify(eventPublisher, timeout(5000).atLeastOnce()).publishEvent(any(LlmInteractionEvent.class));
    }

    @Test
    void invokeSync_defaultMetaFailure_shouldStillPublishInteractionEvent() {
        providerThrows();

        service.invokeSync("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), defaultMeta(), 5);

        verify(eventPublisher, timeout(5000).atLeastOnce()).publishEvent(any(LlmInteractionEvent.class));
    }

    @Test
    void stream_nonRetainingMeta_shouldNotPublishInteractionEvent() throws Exception {
        emitEvents(new LLMEvent.TextDelta("secret output"));

        service.stream("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), e -> {
                }, nonRetainingMeta()).get();

        // The stream future completes before the finally block; allow the tail to run before asserting absence.
        verify(eventPublisher, after(500).never()).publishEvent(any());
    }

    @Test
    void stream_defaultMeta_shouldStillPublishInteractionEvent() throws Exception {
        emitEvents(new LLMEvent.TextDelta("hello"));

        service.stream("c", "https://api.example.com", "k", "m",
                new ChatCompletionRequestDTO(), e -> {
                }, defaultMeta()).get();

        verify(eventPublisher, timeout(5000).atLeastOnce()).publishEvent(any(LlmInteractionEvent.class));
    }
}