package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.completions.controller.CompletionsController;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.service.CompletionsService;
import com.buukle.agent.sso.spi.CallerAuth;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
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
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class CompletionsControllerTest {

    MockMvc mockMvc;
    ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    CompletionsService completionsService;

    @InjectMocks
    CompletionsController completionsController;

    @BeforeEach
    void setUp() {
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
    void execute_passesTenantCodeToService() throws Exception {
        ChatCompletionsResp resp = new ChatCompletionsResp();
        resp.setContent("ok");
        resp.setModel("gpt-4o");
        given(completionsService.execute(any(CallerAuth.class), any(CompletionsInput.class)))
                .willReturn(resp);

        mockMvc.perform(post("/api/v1/api/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                completionsBody("acme", Collections.singletonMap("name", "Alice")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("ok"));

        ArgumentCaptor<CompletionsInput> inputCaptor = ArgumentCaptor.forClass(CompletionsInput.class);
        verify(completionsService).execute(any(CallerAuth.class), inputCaptor.capture());
        assertEquals("acme", inputCaptor.getValue().getTenantCode());
        assertEquals("Alice", inputCaptor.getValue().getValues().get("name"));
    }

    @Test
    void execute_missingTenantCode_returns400() throws Exception {
        mockMvc.perform(post("/api/v1/api/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                completionsBody(null, Collections.emptyMap()))))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(completionsService);
    }

    @Test
    void execute_blankTenantCode_returns400() throws Exception {
        mockMvc.perform(post("/api/v1/api/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                completionsBody("  ", Collections.emptyMap()))))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(completionsService);
    }
}
