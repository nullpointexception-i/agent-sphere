package com.buukle.agent.model.service.impl;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.metrics.AgentMetrics;
import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.service.adapter.ChatRequestAdapter;
import com.buukle.agent.model.service.adapter.ChatResponseAdapter;
import com.buukle.agent.model.service.adapter.record.ContentToolCallResult;
import com.buukle.agent.model.service.converter.ModelProviderConverter;
import com.sun.net.httpserver.HttpServer;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Verifies that stream-read timeout is an idle timeout reset by arriving upstream data. */
class ModelProviderStreamIdleTimeoutTest {

    private static final Duration HEADER_TIMEOUT = Duration.ofSeconds(2);

    @Test
    void activeStreamSurvivesLongerThanTheIdleWindow() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat/completions", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "text/event-stream");
            exchange.sendResponseHeaders(200, 0);
            try (OutputStream out = exchange.getResponseBody()) {
                for (int i = 0; i < 6; i++) {
                    out.write(contentChunk("t" + i).getBytes(StandardCharsets.UTF_8));
                    out.flush();
                    Thread.sleep(150);
                }
                out.write("data: [DONE]\n\n".getBytes(StandardCharsets.UTF_8));
                out.flush();
            } catch (IOException | InterruptedException ignored) {
                // Client disconnects or test teardown interrupts the handler.
            }
        });
        server.start();
        try {
            List<LLMEvent> events = Collections.synchronizedList(new ArrayList<>());
            CountDownLatch done = new CountDownLatch(1);
            AtomicReference<Throwable> failure = new AtomicReference<>();
            ModelProviderServiceImpl service = service(Duration.ofMillis(500));

            Thread caller = Thread.ofVirtual().start(() -> {
                try {
                    service.streamWithStats("openai", baseUrl(server), "key", "test-model",
                            new ChatCompletionRequestDTO().setModel("test-model").setStream(true),
                            events::add, done::countDown);
                } catch (Throwable throwable) {
                    failure.set(throwable);
                    done.countDown();
                }
            });

            assertTrue(done.await(10, TimeUnit.SECONDS), "stream should finish");
            caller.join(5000);
            assertNull(failure.get());
            String text = events.stream()
                    .filter(LLMEvent.TextDelta.class::isInstance)
                    .map(event -> ((LLMEvent.TextDelta) event).text())
                    .collect(Collectors.joining());
            assertEquals("t0t1t2t3t4t5", text);
            assertTrue(events.stream().anyMatch(LLMEvent.Finish.class::isInstance));
            assertTrue(events.stream().noneMatch(LLMEvent.Error.class::isInstance));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void streamTimesOutAfterAFullIdleWindowWithoutData() throws Exception {
        CountDownLatch releaseHandler = new CountDownLatch(1);
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat/completions", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "text/event-stream");
            exchange.sendResponseHeaders(200, 0);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(contentChunk("first").getBytes(StandardCharsets.UTF_8));
                out.flush();
                releaseHandler.await(10, TimeUnit.SECONDS);
                out.write("data: [DONE]\n\n".getBytes(StandardCharsets.UTF_8));
                out.flush();
            } catch (IOException | InterruptedException ignored) {
                // Client times out and closes the response body.
            }
        });
        server.start();
        try {
            List<LLMEvent> events = Collections.synchronizedList(new ArrayList<>());
            CountDownLatch done = new CountDownLatch(1);
            AtomicReference<Throwable> failure = new AtomicReference<>();
            ModelProviderServiceImpl service = service(Duration.ofMillis(300));

            Thread caller = Thread.ofVirtual().start(() -> {
                try {
                    service.streamWithStats("openai", baseUrl(server), "key", "test-model",
                            new ChatCompletionRequestDTO().setModel("test-model").setStream(true),
                            events::add, done::countDown);
                } catch (Throwable throwable) {
                    failure.set(throwable);
                    done.countDown();
                }
            });

            assertTrue(done.await(5, TimeUnit.SECONDS), "idle stream should time out");
            caller.join(5000);
            assertNull(failure.get());
            String text = events.stream()
                    .filter(LLMEvent.TextDelta.class::isInstance)
                    .map(event -> ((LLMEvent.TextDelta) event).text())
                    .collect(Collectors.joining());
            assertEquals("first", text);
            assertTrue(events.stream()
                    .filter(LLMEvent.Error.class::isInstance)
                    .map(LLMEvent.Error.class::cast)
                    .anyMatch(error -> error.message().contains("timed out")));
            assertTrue(events.stream().noneMatch(LLMEvent.Finish.class::isInstance));
        } finally {
            releaseHandler.countDown();
            server.stop(0);
        }
    }

    private static ModelProviderServiceImpl service(Duration idleTimeout) {
        AgentRuntimeProperties properties = new AgentRuntimeProperties();
        properties.getLlm().setStreamReadTimeout(idleTimeout);
        properties.getLlm().setStreamHeaderTimeout(HEADER_TIMEOUT);
        properties.getLlm().setStreamMaxRetries(0);
        ObjectProvider<MeterRegistry> registryProvider = mock(ObjectProvider.class);
        when(registryProvider.getIfAvailable()).thenReturn(null);
        ChatResponseAdapter responseAdapter = mock(ChatResponseAdapter.class);
        when(responseAdapter.extractToolCalls(anyString(), anyString()))
                .thenReturn(ContentToolCallResult.EMPTY);
        ModelProviderServiceImpl service = new ModelProviderServiceImpl(
                new ModelProviderConverter(),
                mock(ApiKeyMapper.class),
                properties,
                new AgentMetrics(registryProvider),
                128);
        ReflectionTestUtils.setField(service, "chatRequestAdapter", mock(ChatRequestAdapter.class));
        ReflectionTestUtils.setField(service, "chatResponseAdapter", responseAdapter);
        return service;
    }

    private static String contentChunk(String content) {
        return "data: {\"choices\":[{\"delta\":{\"content\":\"" + content + "\"}}]}\n\n";
    }

    private static String baseUrl(HttpServer server) {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }
}
