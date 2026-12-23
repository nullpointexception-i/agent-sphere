package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.tasks.controller.TaskController;
import com.buukle.agent.tasks.dtvo.CreateTaskDTO;
import com.buukle.agent.tasks.dtvo.TaskVO;
import com.buukle.agent.tasks.service.AgentTaskService;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willDoNothing;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class TaskControllerTest {

    MockMvc mockMvc;
    ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    AgentTaskService taskService;

    @InjectMocks
    TaskController taskController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(taskController).build();
    }

    private CreateTaskDTO dto() {
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("Prepare April report");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");
        return dto;
    }

    @Test
    void submit_shouldReturn201() throws Exception {
        TaskVO vo = new TaskVO();
        vo.setId(1L);
        vo.setStatus("RUNNING");
        given(taskService.submit(any(CreateTaskDTO.class), any(CallerAuth.class))).willReturn(vo);

        mockMvc.perform(post("/api/v1/api/tasks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1L));
    }

    @Test
    void submit_withOutOfRangeTimeout_returns400() throws Exception {
        CreateTaskDTO dto = dto();
        dto.setTaskTimeoutSeconds(10); // below @Min(60)

        mockMvc.perform(post("/api/v1/api/tasks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isBadRequest());

        // Out-of-range values must not even reach the service layer: the timeout is security-sensitive (it also determines credential lifetime).
        verifyNoInteractions(taskService);
    }

    @Test
    void get_shouldReturnTask() throws Exception {
        TaskVO vo = new TaskVO();
        vo.setId(7L);
        vo.setStatus("COMPLETED");
        given(taskService.get(eq(7L), isNull(), isNull(), any(CallerAuth.class)))
                .willReturn(vo);

        mockMvc.perform(get("/api/v1/api/tasks/7")
                        .param("code", "bole")
                        .param("subject", "elvin")
                        .param("businessType", "sourcing"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7L));

        ArgumentCaptor<CallerAuth> authCaptor = ArgumentCaptor.forClass(CallerAuth.class);
        verify(taskService).get(eq(7L), isNull(), isNull(), authCaptor.capture());
        assertEquals("bole", authCaptor.getValue().code());
        assertEquals("elvin", authCaptor.getValue().subject());
        assertEquals("sourcing", authCaptor.getValue().businessType());
    }

    @Test
    void get_passesLogOffsets() throws Exception {
        TaskVO vo = new TaskVO();
        vo.setId(7L);
        given(taskService.get(eq(7L), eq(3), eq(4), any(CallerAuth.class))).willReturn(vo);

        mockMvc.perform(get("/api/v1/api/tasks/7")
                        .param("code", "bole")
                        .param("subject", "elvin")
                        .param("businessType", "sourcing")
                        .param("logOffset", "3")
                        .param("toolLogOffset", "4"))
                .andExpect(status().isOk());

        verify(taskService).get(eq(7L), eq(3), eq(4), any(CallerAuth.class));
    }

    @Test
    void stop_shouldReturnOk() throws Exception {
        willDoNothing().given(taskService).stop(eq(7L), any(CallerAuth.class));

        mockMvc.perform(post("/api/v1/api/tasks/7/stop")
                        .param("code", "bole")
                        .param("subject", "elvin")
                        .param("businessType", "sourcing"))
                .andExpect(status().isOk());

        verify(taskService).stop(eq(7L), any(CallerAuth.class));
    }

    @Test
    void get_missingRequiredParam_returns400() throws Exception {
        mockMvc.perform(get("/api/v1/api/tasks/7")
                        .param("subject", "elvin")
                        .param("businessType", "sourcing"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(taskService);
    }
}
