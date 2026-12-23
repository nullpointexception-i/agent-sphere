package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.device.controller.DeviceToolRunController;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.lang.reflect.Method;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class DeviceToolRunControllerTest {

    private MockMvc mockMvc;

    @Mock
    private DeviceToolRunService runService;
    @Mock
    private LocalToolCatalogSpi catalogSpi;
    @Mock
    private DeviceConnectionStreamService streamService;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(
                new DeviceToolRunController(runService, catalogSpi, streamService)).build();
    }

    @Test
    void pagePassesFiltersAndMapsCurrentPageToolNames() throws Exception {
        AgentDeviceToolRun first = run(9L, 31L);
        AgentDeviceToolRun second = run(8L, 32L);
        when(runService.page(100L, 200L, 2, 10))
                .thenReturn(PageResult.of(List.of(first, second), 25L, 2L, 10L));
        LocalToolVO tool = new LocalToolVO();
        tool.setId(31L);
        tool.setName("shell");
        when(catalogSpi.getTool(31L)).thenReturn(tool);

        mockMvc.perform(get("/api/v1/device-tool-runs/page")
                        .param("sessionId", "100")
                        .param("connectionId", "200")
                        .param("page", "2")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(9L))
                .andExpect(jsonPath("$.records[0].toolName").value("shell"))
                .andExpect(jsonPath("$.records[1].id").value(8L))
                .andExpect(jsonPath("$.records[1].toolId").value(32L))
                .andExpect(jsonPath("$.total").value(25))
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.pageSize").value(10));

        verify(runService).page(100L, 200L, 2, 10);
        verify(runService, never()).list(any(), any());
        verify(catalogSpi).getTool(31L);
        verify(catalogSpi).getTool(32L);
    }

    @Test
    void pageUsesDefaultPaginationAndOptionalFilters() throws Exception {
        when(runService.page(null, null, 1, 20))
                .thenReturn(PageResult.of(List.of(), 0L, 1L, 20L));

        mockMvc.perform(get("/api/v1/device-tool-runs/page"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records").isArray())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(20));

        verify(runService).page(null, null, 1, 20);
    }

    @Test
    void listEndpointRemainsUnchanged() throws Exception {
        when(runService.list(100L, 200L)).thenReturn(List.of(run(9L, 31L)));
        LocalToolVO tool = new LocalToolVO();
        tool.setId(31L);
        tool.setName("shell");
        when(catalogSpi.getTool(31L)).thenReturn(tool);

        mockMvc.perform(get("/api/v1/device-tool-runs")
                        .param("sessionId", "100")
                        .param("connectionId", "200"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(9L))
                .andExpect(jsonPath("$[0].toolName").value("shell"));

        verify(runService).list(100L, 200L);
        verify(runService, never()).page(any(), any(), anyInt(), anyInt());
    }

    @Test
    void pageRequiresSuperAgentReadPermission() throws Exception {
        Method page = DeviceToolRunController.class.getMethod(
                "page", Long.class, Long.class, int.class, int.class);
        RequirePermission permission = page.getAnnotation(RequirePermission.class);
        assertNotNull(permission);
        assertArrayEquals(new String[]{PermissionCodes.SUPER_AGENT_READ}, permission.value());
    }

    private static AgentDeviceToolRun run(Long id, Long toolId) {
        AgentDeviceToolRun run = new AgentDeviceToolRun();
        run.setId(id);
        run.setToolId(toolId);
        run.setConnectionId(200L);
        run.setSessionId(100L);
        run.setStatus("SUCCEEDED");
        return run;
    }
}
