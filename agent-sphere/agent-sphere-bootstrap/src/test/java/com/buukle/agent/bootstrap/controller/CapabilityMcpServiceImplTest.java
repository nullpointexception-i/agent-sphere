package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.capability.mcp.domain.CapabilityMcp;
import com.buukle.agent.capability.mcp.dtvo.dto.CreateMcpDTO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.exception.CapabilityMcpErrorCode;
import com.buukle.agent.capability.mcp.repository.McpHubMapper;
import com.buukle.agent.capability.mcp.repository.McpMapper;
import com.buukle.agent.capability.mcp.service.converter.CapabilityMcpConverter;
import com.buukle.agent.capability.mcp.service.impl.CapabilityMcpServiceImpl;
import com.buukle.agent.capability.mcp.service.mcp.McpAuthContext;
import com.buukle.agent.capability.mcp.service.mcp.McpTransportFactory;
import com.buukle.agent.capability.mcp.spi.McpHubSpi;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** MCP local capability personal isolation, ownership checks and auto-update toggle. */
@ExtendWith(MockitoExtension.class)
class CapabilityMcpServiceImplTest {

    private static final String USERNAME = "alice";
    private static final long USER_ID = 7L;

    @Mock
    McpMapper mcpMapper;
    @Mock
    McpHubMapper mcpHubMapper;
    @Mock
    McpTransportFactory mcpTransportFactory;
    @Mock
    McpHubSpi mcpHubSpi;

    CapabilityMcpServiceImpl service;

    @BeforeEach
    void setUp() throws Exception {
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilityMcp.class);
        service = new CapabilityMcpServiceImpl(
                new CapabilityMcpConverter(), mcpTransportFactory, new McpAuthContext(),
                mcpHubMapper, mcpHubSpi, new AgentRuntimeProperties(), raw -> raw);
        java.lang.reflect.Field f =
                com.baomidou.mybatisplus.extension.repository.CrudRepository.class.getDeclaredField("baseMapper");
        f.setAccessible(true);
        f.set(service, mcpMapper);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "entityClass", CapabilityMcp.class);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "mapperClass", McpMapper.class);
        AuthContext.setUsername(USERNAME);
        AuthContext.setUserId(USER_ID);
        TenantContext.set(2L);
        TenantScopeHolder.clear();
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    private CapabilityMcp mcp(Long id, String name, String createdBy) {
        CapabilityMcp m = new CapabilityMcp();
        m.setId(id);
        m.setTenantId(2L);
        m.setName(name);
        m.setDescription("d");
        m.setServerUrl("https://mcp.example.com/rpc");
        m.setServerType("http");
        m.setStatus("ENABLED");
        m.setCreatedBy(createdBy);
        return m;
    }

    private CreateMcpDTO dto() {
        CreateMcpDTO dto = new CreateMcpDTO();
        dto.setName("m");
        dto.setServerUrl("https://mcp.example.com/rpc");
        dto.setServerType("http");
        return dto;
    }

    @Test
    void createMcp_setsPersonalOwnerAndTenant() {
        given(mcpMapper.insert(any(CapabilityMcp.class))).willReturn(1);

        service.createMcp(dto());

        ArgumentCaptor<CapabilityMcp> captor = ArgumentCaptor.forClass(CapabilityMcp.class);
        verify(mcpMapper).insert(captor.capture());
        assertEquals(USERNAME, captor.getValue().getCreatedBy());
        assertEquals(2L, captor.getValue().getTenantId());
        assertEquals("ENABLED", captor.getValue().getStatus());
    }

    @Test
    void pageMcps_filtersByPersonalScopeEvenForAdmin() {
        AuthContext.setSuperAdmin(true);
        Page<CapabilityMcp> empty = new Page<>();
        empty.setRecords(java.util.List.of());
        given(mcpMapper.selectPage(any(), any())).willReturn(empty);

        service.pageMcps(1, 10, null, null, null);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mcpMapper).selectPage(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("tenant_id"), "personal listing must filter tenant_id: " + sql);
        assertTrue(sql.contains("created_by"), "personal listing must filter created_by: " + sql);
        Object values = ((com.baomidou.mybatisplus.core.conditions.AbstractWrapper<?, ?, ?>)
                captor.getValue()).getParamNameValuePairs();
        assertTrue(values.toString().contains(USERNAME), values.toString());
        assertTrue(values.toString().contains("2"), values.toString());
    }

    @Test
    void listMcps_filtersByPersonalScope() {
        given(mcpMapper.selectList(any())).willReturn(java.util.List.of());

        service.listMcps("key", null, null);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mcpMapper).selectList(captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("tenant_id"), sql);
        assertTrue(sql.contains("created_by"), sql);
    }

    @Test
    void getMcp_otherUsers_forbiddenEvenForAdmin() {
        AuthContext.setSuperAdmin(true);
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class, () -> service.getMcp(1L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void getMcp_missing_notFound() {
        given(mcpMapper.selectById(1L)).willReturn(null);

        BizException error = assertThrows(BizException.class, () -> service.getMcp(1L));

        assertEquals(CapabilityMcpErrorCode.MCP_NOT_FOUND.getCode(), error.getErrorCode());
    }

    @Test
    void getMcpForRuntime_readsOtherUsersPersonalInSameTenant() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        McpVO runtime = service.getMcpForRuntime(1L);

        assertEquals("m", runtime.getName());
        assertThrows(BizException.class, () -> service.getMcp(1L));
    }

    @Test
    void updateMcp_otherUsers_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class, () -> service.updateMcp(1L, dto()));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(mcpMapper, never()).updateById(any(CapabilityMcp.class));
    }

    @Test
    void deleteMcp_otherUsers_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class, () -> service.deleteMcp(1L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(mcpMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void batchDeleteMcp_otherUsers_forbiddenBeforeDeleting() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "mine", USERNAME));
        given(mcpMapper.selectById(2L)).willReturn(mcp(2L, "other", "bob"));

        assertThrows(BizException.class, () -> service.batchDeleteMcp(java.util.List.of(1L, 2L)));

        verify(mcpMapper, never()).deleteBatchIds(any());
    }

    @Test
    void testConnection_otherUsers_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class, () -> service.testConnection(1L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(mcpTransportFactory, never()).getOrCreateClient(any(), any(), any(), any());
    }

    @Test
    void listMcpTools_otherUsers_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class, () -> service.listMcpTools(1L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void callToolByMcpId_otherUsers_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class,
                () -> service.callToolByMcpId(1L, "search", "{}"));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void executeToolById_otherUsers_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", "bob"));

        BizException error = assertThrows(BizException.class,
                () -> service.executeToolById(1L, "search", "{}", null));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void setAutoUpdate_ownHubCopy_ok() {
        CapabilityMcp own = mcp(1L, "m", USERNAME);
        own.setHubMcpId(5L);
        own.setAutoUpdate(false);
        given(mcpMapper.selectById(1L)).willReturn(own);
        given(mcpMapper.updateById(any(CapabilityMcp.class))).willReturn(1);

        McpVO vo = service.setAutoUpdate(1L, true);

        assertEquals(true, vo.getAutoUpdate());
        ArgumentCaptor<CapabilityMcp> captor = ArgumentCaptor.forClass(CapabilityMcp.class);
        verify(mcpMapper).updateById(captor.capture());
        assertEquals(true, captor.getValue().getAutoUpdate());
    }

    @Test
    void setAutoUpdate_originalMcp_forbidden() {
        given(mcpMapper.selectById(1L)).willReturn(mcp(1L, "m", USERNAME));

        BizException error = assertThrows(BizException.class, () -> service.setAutoUpdate(1L, true));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(mcpMapper, never()).updateById(any(CapabilityMcp.class));
    }

    @Test
    void setAutoUpdate_othersCopy_forbidden() {
        CapabilityMcp other = mcp(1L, "m", "bob");
        other.setHubMcpId(5L);
        given(mcpMapper.selectById(1L)).willReturn(other);

        BizException error = assertThrows(BizException.class, () -> service.setAutoUpdate(1L, true));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(mcpMapper, never()).updateById(any(CapabilityMcp.class));
    }

    @Test
    void missingContext_failsClosed() {
        AuthContext.clear();
        TenantContext.clear();

        assertThrows(BizException.class, () -> service.pageMcps(1, 10, null, null, null));
        verify(mcpMapper, never()).selectPage(any(), any());
    }

    @Test
    void emptyTenantScope_failsClosed() {
        TenantContext.clear();
        TenantScopeHolder.start(TenantScope.empty(USER_ID, USERNAME));

        assertThrows(BizException.class, () -> service.pageMcps(1, 10, null, null, null));
        verify(mcpMapper, never()).selectPage(any(), any());
    }
}
