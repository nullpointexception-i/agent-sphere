package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.config.ApplicationSigningRegistry;
import com.buukle.agent.common.config.ServiceAuthProperties;
import com.buukle.agent.common.config.ServiceClients;
import com.buukle.agent.completions.controller.CompletionRequestAuthenticator;
import com.buukle.agent.completions.controller.CompletionsController;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.service.CompletionsService;
import com.buukle.agent.sso.spi.CallerAuth;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class CompletionsControllerTest {

    MockMvc mockMvc;
    ObjectMapper objectMapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    @Mock
    CompletionsService completionsService;

    CompletionsController completionsController;

    @BeforeEach
    void setUp() {
        ServiceAuthProperties properties = new ServiceAuthProperties();
        completionsController = new CompletionsController(
                completionsService,
                objectMapper,
                Validation.buildDefaultValidatorFactory().getValidator(),
                new CompletionRequestAuthenticator(properties,
                        new ServiceClients(properties, org.mockito.Mockito.mock(ApplicationSigningRegistry.class))));
        mockMvc = MockMvcBuilders.standaloneSetup(completionsController).build();
    }

    private static Map<String, Object> completionsBody(String tenantCode, Map<String, Object> input) {
        Map<String, Object> body = new HashMap<>();
        body.put("code", "bole");
        body.put("subject", "elvin");
        body.put("businessType", "sourcing");
        if (tenantCode != null) {
            body.put("tenantCode", tenantCode);
        }
        body.put("input", input);
        return body;
    }

    @Test
    void execute_passesInputToService() throws Exception {
        ChatCompletionsResp resp = new ChatCompletionsResp();
        resp.setContent("ok");
        resp.setModel("gpt-4o");
        given(completionsService.execute(any(CallerAuth.class), any(CompletionsInput.class)))
                .willReturn(resp);

        mockMvc.perform(post("/api/v1/api/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                completionsBody(null, Collections.singletonMap("name", "Alice")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("ok"));

        ArgumentCaptor<CallerAuth> authCaptor = ArgumentCaptor.forClass(CallerAuth.class);
        ArgumentCaptor<CompletionsInput> inputCaptor = ArgumentCaptor.forClass(CompletionsInput.class);
        verify(completionsService).execute(authCaptor.capture(), inputCaptor.capture());
        assertEquals("bole", authCaptor.getValue().code());
        assertEquals("elvin", authCaptor.getValue().subject());
        assertEquals("sourcing", authCaptor.getValue().businessType());
        assertEquals("Alice", inputCaptor.getValue().getValues().get("name"));
    }

    @Test
    void execute_ignoresLegacyTenantCodeField() throws Exception {
        ChatCompletionsResp resp = new ChatCompletionsResp();
        resp.setContent("ok");
        given(completionsService.execute(any(CallerAuth.class), any(CompletionsInput.class)))
                .willReturn(resp);

        mockMvc.perform(post("/api/v1/api/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                completionsBody("acme", Collections.emptyMap()))))
                .andExpect(status().isOk());

        verify(completionsService).execute(any(CallerAuth.class), any(CompletionsInput.class));
    }

    @Test
    void execute_missingCode_returns400() throws Exception {
        Map<String, Object> body = completionsBody(null, Collections.emptyMap());
        body.remove("code");

        mockMvc.perform(post("/api/v1/api/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest());
    }
}
