package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.repository.AgentDeviceToolRunMapper;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collection;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeviceToolRunServiceImplTest {

    private static final Long SESSION_ID = 11L;
    private static final Long CONNECTION_ID = 22L;

    @Mock
    private AgentDeviceToolRunMapper runMapper;

    private DeviceToolRunServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), "device-tool-run"),
                AgentDeviceToolRun.class);
    }

    @BeforeEach
    void setUp() {
        service = new DeviceToolRunServiceImpl(runMapper);
    }

    @Test
    void pageClampsPaginationPreservesFiltersAndOrdersByIdDesc() {
        AgentDeviceToolRun run = run(9L, 31L);
        Page<AgentDeviceToolRun> result = new Page<>(1, 100, 250);
        result.setRecords(List.of(run));
        when(runMapper.selectPage(any(), any())).thenReturn(result);

        PageResult<AgentDeviceToolRun> page = service.page(SESSION_ID, CONNECTION_ID, 0, 500);

        assertEquals(List.of(run), page.getRecords());
        assertEquals(250L, page.getTotal());
        assertEquals(1L, page.getPage());
        assertEquals(100L, page.getPageSize());

        ArgumentCaptor<Page<AgentDeviceToolRun>> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper<AgentDeviceToolRun>> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(runMapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(100L, pageCaptor.getValue().getSize());

        Wrapper<AgentDeviceToolRun> wrapper = wrapperCaptor.getValue();
        String sql = wrapper.getSqlSegment();
        assertTrue(sql.contains("session_id"));
        assertTrue(sql.contains("connection_id"));
        assertTrue(sql.toUpperCase().contains("ORDER BY ID DESC"));
        Collection<Object> params = params(wrapper);
        assertTrue(params.contains(SESSION_ID));
        assertTrue(params.contains(CONNECTION_ID));
    }

    @Test
    void pageAppliesDefaultsForInvalidPaginationAndOmitsNullFilters() {
        Page<AgentDeviceToolRun> result = new Page<>(1, 1, 0);
        when(runMapper.selectPage(any(), any())).thenReturn(result);

        PageResult<AgentDeviceToolRun> page = service.page(null, null, -3, 0);

        assertTrue(page.getRecords().isEmpty());
        assertEquals(0L, page.getTotal());
        assertEquals(1L, page.getPage());
        assertEquals(1L, page.getPageSize());

        ArgumentCaptor<Page<AgentDeviceToolRun>> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper<AgentDeviceToolRun>> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(runMapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(1L, pageCaptor.getValue().getSize());

        String sql = wrapperCaptor.getValue().getSqlSegment();
        assertFalse(sql.contains("session_id"));
        assertFalse(sql.contains("connection_id"));
        assertTrue(sql.toUpperCase().contains("ORDER BY ID DESC"));
    }

    @Test
    void listKeepsLegacyLimitAndFilters() {
        AgentDeviceToolRun run = run(9L, 31L);
        when(runMapper.selectList(any())).thenReturn(List.of(run));

        List<AgentDeviceToolRun> rows = service.list(SESSION_ID, CONNECTION_ID);

        assertEquals(List.of(run), rows);
        ArgumentCaptor<Wrapper<AgentDeviceToolRun>> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(runMapper).selectList(wrapperCaptor.capture());
        Wrapper<AgentDeviceToolRun> wrapper = wrapperCaptor.getValue();
        String sql = wrapper.getSqlSegment();
        assertTrue(sql.contains("session_id"));
        assertTrue(sql.contains("connection_id"));
        assertTrue(sql.contains("LIMIT 100"));
    }

    private static Collection<Object> params(Wrapper<AgentDeviceToolRun> wrapper) {
        return ((AbstractWrapper<?, ?, ?>) wrapper).getParamNameValuePairs().values();
    }

    private static AgentDeviceToolRun run(Long id, Long toolId) {
        AgentDeviceToolRun run = new AgentDeviceToolRun();
        run.setId(id);
        run.setToolId(toolId);
        run.setConnectionId(CONNECTION_ID);
        run.setSessionId(SESSION_ID);
        run.setStatus("SUCCEEDED");
        return run;
    }
}
