package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.exception.GlobalExceptionHandler;
import com.buukle.agent.instance.controller.SessionController;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceUsageKind;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.service.InstanceService;
import com.buukle.agent.instance.service.SessionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class SessionControllerTest {

    MockMvc mockMvc;
    ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    SessionService sessionService;

    @Mock
    InstanceService instanceService;

    @Mock
    com.buukle.agent.instance.service.support.SessionAccessGuard sessionAccessGuard;

    @InjectMocks
    SessionController sessionController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(sessionController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void updateRunMode_persistsSessionPreference() throws Exception {
        SessionVO vo = new SessionVO();
        vo.setId(1L);
        vo.setRunMode("READ_ONLY");
        given(sessionService.updateRunMode(1L, "READ_ONLY")).willReturn(vo);

        mockMvc.perform(put("/api/v1/instance/sessions/1/run-mode")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"runMode\":\"READ_ONLY\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.runMode").value("READ_ONLY"));
    }

    @Test
    void getContextSummary_returnsRollingContextSummary() throws Exception {
        given(sessionService.getContextSummary(1L)).willReturn("rolling summary");

        mockMvc.perform(get("/api/v1/instance/sessions/1/context-summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary").value("rolling summary"));

        verify(sessionAccessGuard).requireReadable(1L);
        verify(sessionService).getContextSummary(1L);
    }

    @Test
    void updateContextSummary_persistsThroughSessionContextService() throws Exception {
        given(sessionService.updateContextSummary(1L, "updated summary")).willReturn(true);

        mockMvc.perform(put("/api/v1/instance/sessions/1/context-summary")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"summary\":\"updated summary\"}"))
                .andExpect(status().isOk());

        verify(sessionAccessGuard).requireWritable(1L);
        verify(sessionService).updateContextSummary(1L, "updated summary");
    }

    @Test
    void updateSummary_remainsManualNoteEndpoint() throws Exception {
        mockMvc.perform(put("/api/v1/instance/sessions/1/summary")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"summary\":\"manual note\"}"))
                .andExpect(status().isOk());

        verify(sessionAccessGuard).requireWritable(1L);
        verify(sessionService).updateSummaryManually(1L, "manual note");
    }

    @Test
    void list_passesThreadIdFilter() throws Exception {
        SessionVO vo = new SessionVO();
        vo.setId(9L);
        vo.setThreadId(42L);
        given(sessionService.listSessions(0, 20, null, null, null, 42L))
                .willReturn(List.of(vo));

        mockMvc.perform(get("/api/v1/instance/sessions")
                        .param("threadId", "42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(9L))
                .andExpect(jsonPath("$[0].threadId").value(42L));

        verify(sessionService).listSessions(0, 20, null, null, null, 42L);
    }

    @Test
    void create_shouldReturn201() throws Exception {
        CreateSessionDTO dto = new CreateSessionDTO();
        dto.setAgentInstanceId(1L);
        dto.setTitle("Test Session");
        InstanceVO instance = new InstanceVO();
        instance.setId(1L);
        instance.setUsageKind(InstanceUsageKind.ASSISTANT.value());
        given(instanceService.getInstance(1L)).willReturn(instance);
        SessionVO vo = new SessionVO();
        vo.setId(1L);
        vo.setTitle("Test Session");
        vo.setAgentInstanceId(1L);
        vo.setStatus("ACTIVE");
        vo.setCreatedAt("2026-05-30 10:00:00");
        given(sessionService.createSession(any(CreateSessionDTO.class))).willReturn(vo);

        mockMvc.perform(post("/api/v1/instance/sessions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1L))
                .andExpect(jsonPath("$.title").value("Test Session"))
                .andExpect(jsonPath("$.agentInstanceId").value(1L))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    void create_rejectsSceneManagedInstance() throws Exception {
        CreateSessionDTO dto = new CreateSessionDTO();
        dto.setAgentInstanceId(1L);
        dto.setTitle("Scene Session");
        dto.setSceneId(5L);
        InstanceVO sceneInstance = new InstanceVO();
        sceneInstance.setId(1L);
        sceneInstance.setUsageKind(InstanceUsageKind.SCENE.value());
        given(instanceService.getInstance(1L)).willReturn(sceneInstance);

        mockMvc.perform(post("/api/v1/instance/sessions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isForbidden());

        verify(sessionService, never()).createSession(any(CreateSessionDTO.class));
    }
}
