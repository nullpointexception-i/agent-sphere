package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.tasks.controller.TaskAutomationController;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.service.TaskAutomationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class TaskAutomationControllerTest {

    MockMvc mockMvc;

    @Mock
    TaskAutomationService automationService;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(
                new TaskAutomationController(automationService)).build();
    }

    private static TaskAutomationVO automation() {
        TaskAutomationVO vo = new TaskAutomationVO();
        vo.setId(7L);
        vo.setName("daily report");
        vo.setStatus("ACTIVE");
        return vo;
    }

    @Test
    void page_passesFiltersAndPagination() throws Exception {
        given(automationService.page(100L, "ACTIVE", 5L, "daily", 2, 10))
                .willReturn(PageResult.of(List.of(automation()), 1L, 2L, 10L));

        mockMvc.perform(get("/api/v1/task-automations/page")
                        .param("sessionId", "100")
                        .param("status", "ACTIVE")
                        .param("instanceId", "5")
                        .param("keyword", "daily")
                        .param("page", "2")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(7L))
                .andExpect(jsonPath("$.total").value(1));

        verify(automationService).page(100L, "ACTIVE", 5L, "daily", 2, 10);
    }

    @Test
    void page_usesDefaultPaginationAndOptionalFilters() throws Exception {
        given(automationService.page(null, null, null, null, 1, 20))
                .willReturn(PageResult.of(List.of(), 0L, 1L, 20L));

        mockMvc.perform(get("/api/v1/task-automations/page"))
                .andExpect(status().isOk());

        verify(automationService).page(null, null, null, null, 1, 20);
    }

    @Test
    void list_legacyEndpointRemainsUnchanged() throws Exception {
        given(automationService.list(100L, "ACTIVE")).willReturn(List.of(automation()));

        mockMvc.perform(get("/api/v1/task-automations")
                        .param("sessionId", "100")
                        .param("status", "ACTIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(7L));

        verify(automationService).list(100L, "ACTIVE");
    }
}
