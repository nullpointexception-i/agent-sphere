package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.common.exception.GlobalExceptionHandler;
import com.buukle.agent.superagent.controller.WorkItemController;
import com.buukle.agent.superagent.dtvo.vo.WorkItemVO;
import com.buukle.agent.superagent.service.WorkItemService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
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
class WorkItemControllerTest {

    MockMvc mockMvc;

    @Mock
    WorkItemService workItemService;

    @InjectMocks
    WorkItemController workItemController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(workItemController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void page_bindsFiltersAndDefaultPagination() throws Exception {
        WorkItemVO vo = new WorkItemVO();
        vo.setId(7L);
        vo.setThreadId(11L);
        vo.setRouterSessionId(55L);
        given(workItemService.page(3L, "RUNNING", 1, 10))
                .willReturn(PageResult.of(List.of(vo), 1, 1, 10));

        mockMvc.perform(get("/api/v1/super-agents/3/work-items/page")
                        .param("status", "RUNNING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(7L))
                .andExpect(jsonPath("$.records[0].routerSessionId").value(55L))
                .andExpect(jsonPath("$.total").value(1L))
                .andExpect(jsonPath("$.page").value(1L))
                .andExpect(jsonPath("$.pageSize").value(10L));

        verify(workItemService).page(3L, "RUNNING", 1, 10);
    }

    @Test
    void page_passesExplicitPageAndSize() throws Exception {
        given(workItemService.page(3L, null, 2, 25))
                .willReturn(PageResult.of(List.of(), 0, 2, 25));

        mockMvc.perform(get("/api/v1/super-agents/3/work-items/page")
                        .param("page", "2")
                        .param("size", "25"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2L))
                .andExpect(jsonPath("$.pageSize").value(25L));

        verify(workItemService).page(3L, null, 2, 25);
    }

    @Test
    void get_rejectsWorkItemOwnedByAnotherSuperAgent() throws Exception {
        WorkItemVO vo = new WorkItemVO();
        vo.setId(7L);
        vo.setSuperAgentId(4L);
        given(workItemService.get(7L)).willReturn(vo);

        mockMvc.perform(get("/api/v1/super-agents/3/work-items/7"))
                .andExpect(status().isBadRequest());

        verify(workItemService).get(7L);
    }

    @Test
    void get_returnsWorkItemWhenSuperAgentMatches() throws Exception {
        WorkItemVO vo = new WorkItemVO();
        vo.setId(7L);
        vo.setSuperAgentId(3L);
        given(workItemService.get(7L)).willReturn(vo);

        mockMvc.perform(get("/api/v1/super-agents/3/work-items/7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7L))
                .andExpect(jsonPath("$.superAgentId").value(3L));
    }
}
