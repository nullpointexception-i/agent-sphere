package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.tasks.controller.UserTaskController;
import com.buukle.agent.tasks.dtvo.TaskVO;
import com.buukle.agent.tasks.service.AgentTaskService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willDoNothing;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UserTaskControllerTest {

    private static final Long TENANT_ID = 2L;
    private static final String USERNAME = "elvin";

    MockMvc mockMvc;

    @Mock
    AgentTaskService taskService;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new UserTaskController(taskService)).build();
        AuthContext.setUsername(USERNAME);
        TenantContext.set(TENANT_ID);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
    }

    @Test
    void page_passesCurrentUserTenantAndFilters() throws Exception {
        TaskVO vo = new TaskVO();
        vo.setId(1L);
        vo.setGoal("Prepare report");
        PageResult<TaskVO> page = PageResult.of(List.of(vo), 1L, 2L, 10L);
        given(taskService.pageMine("report", "RUNNING", 5L, 2, 10, TENANT_ID, USERNAME))
                .willReturn(page);

        mockMvc.perform(get("/api/v1/tasks/page")
                        .param("keyword", "report")
                        .param("status", "RUNNING")
                        .param("instanceId", "5")
                        .param("page", "2")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(1L))
                .andExpect(jsonPath("$.total").value(1));

        verify(taskService).pageMine("report", "RUNNING", 5L, 2, 10, TENANT_ID, USERNAME);
    }

    @Test
    void page_usesDefaultPagination() throws Exception {
        given(taskService.pageMine(null, null, null, 1, 20, TENANT_ID, USERNAME))
                .willReturn(PageResult.of(List.of(), 0L, 1L, 20L));

        mockMvc.perform(get("/api/v1/tasks/page"))
                .andExpect(status().isOk());

        verify(taskService).pageMine(null, null, null, 1, 20, TENANT_ID, USERNAME);
    }

    @Test
    void get_passesOffsetsAndOwnerScope() throws Exception {
        TaskVO vo = new TaskVO();
        vo.setId(7L);
        vo.setStatus("COMPLETED");
        given(taskService.getMine(7L, 3, 4, USERNAME, TENANT_ID)).willReturn(vo);

        mockMvc.perform(get("/api/v1/tasks/7")
                        .param("logOffset", "3")
                        .param("toolLogOffset", "4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7L))
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        verify(taskService).getMine(7L, 3, 4, USERNAME, TENANT_ID);
    }

    @Test
    void stop_callsStopMineWithCurrentUserAndTenant() throws Exception {
        willDoNothing().given(taskService).stopMine(7L, USERNAME, TENANT_ID);

        mockMvc.perform(post("/api/v1/tasks/7/stop"))
                .andExpect(status().isOk());

        verify(taskService).stopMine(7L, USERNAME, TENANT_ID);
    }
}
