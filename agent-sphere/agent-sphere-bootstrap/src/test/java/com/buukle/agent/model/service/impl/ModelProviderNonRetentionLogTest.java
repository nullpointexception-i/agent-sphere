package com.buukle.agent.model.service.impl;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.metrics.AgentMetrics;
import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.service.adapter.ChatRequestAdapter;
import com.buukle.agent.model.service.adapter.ChatResponseAdapter;
import com.buukle.agent.model.service.converter.ModelProviderConverter;
import com.sun.net.httpserver.HttpServer;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * File-level retention guard: for a non-retaining call the LLM request log must not carry the
 * request body, and the upstream error log / caller-facing error message must not carry the
 * provider error body (it can echo the input). Retaining calls keep the previous diagnostics.
 * A loopback stub provider returns 400 with a sentinel error body; no external service is used.
 */
class ModelProviderNonRetentionLogTest {

    private static final String REQUEST_MARKER = "SENTINEL-REQUEST-BODY";
    private static final String ERROR_MARKER = "SENTINEL-PROVIDER-ERROR";
    private static final String ERROR_BODY = "{\"error\":{\"message\":\"echoed input " + ERROR_MARKER + "\"}}";

    private HttpServer server;
    private ModelProviderServiceImpl service;
    private Logger logger;
    private ListAppender<ILoggingEvent> appender;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            byte[] body = ERROR_BODY.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(400, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();

        AgentRuntimeProperties properties = new AgentRuntimeProperties();
        ObjectProvider<MeterRegistry> registryProvider = mock(ObjectProvider.class);
        when(registryProvider.getIfAvailable()).thenReturn(null);
        service = new ModelProviderServiceImpl(mock(ModelProviderConverter.class), properties,
                new AgentMetrics(registryProvider), 128);
        ReflectionTestUtils.setField(service, "chatRequestAdapter", mock(ChatRequestAdapter.class));
        ReflectionTestUtils.setField(service, "chatResponseAdapter", mock(ChatResponseAdapter.class));

        logger = (Logger) LoggerFactory.getLogger(ModelProviderServiceImpl.class);
        appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(appender);
        server.stop(0);
    }

    private String baseUrl() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private ChatCompletionRequestDTO request(boolean nonRetaining) {
        ChatCompletionRequestDTO request = new ChatCompletionRequestDTO();
        request.setModel("m");
        request.setMessages(List.of(new ChatMessageDTO().setRole("user").setContent(REQUEST_MARKER)));
        request.setNonRetaining(nonRetaining);
        return request;
    }

    private String loggedText() {
        return appender.list.stream().map(ILoggingEvent::getFormattedMessage).collect(Collectors.joining("\n"));
    }

    private List<LLMEvent> call(boolean nonRetaining) {
        List<LLMEvent> events = new ArrayList<>();
        service.streamWithStats("openai", baseUrl(), "k", "m", request(nonRetaining), events::add, () -> {
        });
        return events;
    }

    @Test
    void nonRetainingCall_suppressesRequestBodyAndErrorBodyEverywhere() {
        List<LLMEvent> events = call(true);

        String logs = loggedText();
        assertFalse(logs.contains(REQUEST_MARKER), "request body leaked into logs:\n" + logs);
        assertFalse(logs.contains(ERROR_MARKER), "provider error body leaked into logs:\n" + logs);
        assertTrue(logs.contains("status=400"), "status must stay observable:\n" + logs);

        LLMEvent.Error error = events.stream().filter(e -> e instanceof LLMEvent.Error)
                .map(e -> (LLMEvent.Error) e).findFirst().orElseThrow();
        assertFalse(error.message().contains(ERROR_MARKER), "error body leaked into caller message: " + error.message());
        assertTrue(error.message().contains("400"), "status must stay observable: " + error.message());
    }

    @Test
    void retainingCall_keepsRequestBodyAndErrorBodyDiagnostics() {
        List<LLMEvent> events = call(false);

        String logs = loggedText();
        assertTrue(logs.contains(REQUEST_MARKER), "retaining calls must keep the request body log:\n" + logs);
        assertTrue(logs.contains(ERROR_MARKER), "retaining calls must keep the error body log:\n" + logs);

        LLMEvent.Error error = events.stream().filter(e -> e instanceof LLMEvent.Error)
                .map(e -> (LLMEvent.Error) e).findFirst().orElseThrow();
        assertTrue(error.message().contains(ERROR_MARKER), "retaining calls keep the detailed error message");
    }
}