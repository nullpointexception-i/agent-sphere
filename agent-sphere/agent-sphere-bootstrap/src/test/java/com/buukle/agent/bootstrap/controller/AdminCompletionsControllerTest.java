package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.completions.controller.AdminCompletionsController;
import com.buukle.agent.completions.dtvo.CompletionsCallVO;
import com.buukle.agent.completions.dtvo.CompletionsPromptVO;
import com.buukle.agent.completions.dtvo.CompletionsVO;
import com.buukle.agent.completions.dtvo.CreateCompletionsDTO;
import com.buukle.agent.completions.dtvo.CreatePromptDTO;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.CompletionsService;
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
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willDoNothing;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminCompletionsControllerTest {

    MockMvc mockMvc;
    ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    CompletionsService completionsService;
    @Mock
    CompletionsPromptService completionsPromptService;

    @InjectMocks
    AdminCompletionsController adminCompletionsController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(adminCompletionsController).build();
    }

    private CreateCompletionsDTO createDto() {
        CreateCompletionsDTO dto = new CreateCompletionsDTO();
        dto.setName("Resume parse");
        dto.setBusinessType("resume_parse");
        dto.setModelRouteId(10L);
        return dto;
    }

    @Test
    void list_shouldReturnPage() throws Exception {
        Page<CompletionsVO> page = new Page<>(1, 10, 1);
        CompletionsVO vo = new CompletionsVO();
        vo.setId(1L);
        vo.setName("Resume parse");
        vo.setOwnerScope("ENTERPRISE");
        page.setRecords(List.of(vo));
        given(completionsService.list(any(), any(), any(), anyInt(), anyInt())).willReturn(page);

        mockMvc.perform(get("/api/v1/admin/completions")
                        .param("keyword", "resume")
                        .param("page", "1")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(1L))
                .andExpect(jsonPath("$.records[0].ownerScope").value("ENTERPRISE"));
    }

    @Test
    void create_shouldReturn201() throws Exception {
        CompletionsVO vo = new CompletionsVO();
        vo.setId(1L);
        given(completionsService.create(any(CreateCompletionsDTO.class))).willReturn(vo);

        mockMvc.perform(post("/api/v1/admin/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createDto())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1L));
    }

    @Test
    void create_missingName_returns400() throws Exception {
        CreateCompletionsDTO dto = createDto();
        dto.setName("");

        mockMvc.perform(post("/api/v1/admin/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(completionsService);
    }

    @Test
    void detail_shouldReturnCompletion() throws Exception {
        CompletionsVO vo = new CompletionsVO();
        vo.setId(7L);
        vo.setOwnerScope("ENTERPRISE");
        given(completionsService.detail(7L)).willReturn(vo);

        mockMvc.perform(get("/api/v1/admin/completions/7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7L));
    }

    @Test
    void update_shouldReturnUpdatedCompletion() throws Exception {
        CompletionsVO vo = new CompletionsVO();
        vo.setId(7L);
        vo.setBusinessType("five_dim_match");
        given(completionsService.update(eq(7L), any(CreateCompletionsDTO.class))).willReturn(vo);

        mockMvc.perform(put("/api/v1/admin/completions/7")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createDto())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessType").value("five_dim_match"));
    }

    @Test
    void delete_shouldReturnNoContent() throws Exception {
        willDoNothing().given(completionsService).delete(7L);

        mockMvc.perform(delete("/api/v1/admin/completions/7"))
                .andExpect(status().isNoContent());
    }

    @Test
    void addPrompt_shouldReturn201() throws Exception {
        CompletionsPromptVO prompt = new CompletionsPromptVO();
        prompt.setId(11L);
        prompt.setVersion(2);
        given(completionsPromptService.addVersion(eq(7L), any(CreatePromptDTO.class)))
                .willReturn(prompt);

        mockMvc.perform(post("/api/v1/admin/completions/7/prompts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                java.util.Collections.singletonMap("promptUser", "{{input}}"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(11L));
    }

    @Test
    void listPrompts_shouldReturnList() throws Exception {
        CompletionsPromptVO prompt = new CompletionsPromptVO();
        prompt.setId(11L);
        prompt.setVersion(2);
        given(completionsPromptService.listByCompletions(7L)).willReturn(List.of(prompt));

        mockMvc.perform(get("/api/v1/admin/completions/7/prompts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].version").value(2));
    }

    @Test
    void activate_shouldReturnOk() throws Exception {
        willDoNothing().given(completionsPromptService).activate(7L, 11L);

        mockMvc.perform(put("/api/v1/admin/completions/7/activate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                java.util.Collections.singletonMap("promptId", 11))))
                .andExpect(status().isOk());
    }

    @Test
    void listCalls_shouldReturnPage() throws Exception {
        Page<CompletionsCallVO> page = new Page<>(1, 10, 1);
        CompletionsCallVO call = new CompletionsCallVO();
        call.setId(3L);
        call.setCallerTenantId(2L);
        page.setRecords(List.of(call));
        given(completionsService.listCalls(7L, 1, 10)).willReturn(page);

        mockMvc.perform(get("/api/v1/admin/completions/7/calls")
                        .param("page", "1")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(3L))
                .andExpect(jsonPath("$.records[0].callerTenantId").value(2L));
    }
}
