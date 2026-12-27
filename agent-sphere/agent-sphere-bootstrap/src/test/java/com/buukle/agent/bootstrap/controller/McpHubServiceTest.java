package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.capability.mcp.domain.CapabilityMcp;
import com.buukle.agent.capability.mcp.domain.CapabilityMcpFollow;
import com.buukle.agent.capability.mcp.domain.CapabilityMcpHub;
import com.buukle.agent.capability.mcp.dtvo.vo.McpHubVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpPublishStateVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.exception.CapabilityMcpErrorCode;
import com.buukle.agent.capability.mcp.repository.McpFollowMapper;
import com.buukle.agent.capability.mcp.repository.McpHubMapper;
import com.buukle.agent.capability.mcp.repository.McpMapper;
import com.buukle.agent.capability.mcp.service.converter.CapabilityMcpConverter;
import com.buukle.agent.capability.mcp.service.impl.McpHubServiceImpl;
import com.buukle.agent.capability.mcp.service.mcp.McpTransportFactory;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Two-level MCP Hub: visibility, personal ownership, publish/install/withdraw/governance. */
@ExtendWith(MockitoExtension.class)
class McpHubServiceTest {

    private static final String USERNAME = "alice";
    private static final long USER_ID = 7L;

    @Mock
    McpMapper mcpMapper;
    @Mock
    McpHubMapper hubMapper;
    @Mock
    McpFollowMapper followMapper;
    @Mock
    TenantScopeSpi tenantScopeSpi;
    @Mock
    McpTransportFactory mcpTransportFactory;

    McpHubServiceImpl service;

    @BeforeEach
    void setUp() {
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilityMcp.class);
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilityMcpHub.class);
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilityMcpFollow.class);
        service = new McpHubServiceImpl(mcpMapper, hubMapper, followMapper,
                tenantScopeSpi, new CapabilityMcpConverter(), mcpTransportFactory);
        AuthContext.setUsername(USERNAME);
        AuthContext.setUserId(USER_ID);
        TenantContext.set(2L);
        org.mockito.Mockito.lenient().when(tenantScopeSpi.ancestorTenantIds(2L)).thenReturn(List.of(2L, 1L));
        org.mockito.Mockito.lenient().when(tenantScopeSpi.ancestorTenantIds(10L)).thenReturn(List.of(10L, 2L, 1L));
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    private CapabilityMcp mcp(Long id, String name, String createdBy, String authConfig) {
        return mcp(id, name, createdBy, authConfig, 2L);
    }

    private CapabilityMcp mcp(Long id, String name, String createdBy, String authConfig, Long tenantId) {
        CapabilityMcp m = new CapabilityMcp();
        m.setId(id);
        m.setTenantId(tenantId);
        m.setName(name);
        m.setDescription("d");
        m.setServerUrl("https://mcp.example.com/rpc");
        m.setServerType("http");
        m.setAuthConfig(authConfig);
        m.setToolDefinitions("{}");
        m.setStatus("ENABLED");
        m.setCreatedBy(createdBy);
        return m;
    }

    private CapabilityMcpHub hub(Long id, int version) {
        CapabilityMcpHub h = new CapabilityMcpHub();
        h.setId(id);
        h.setTenantId(2L);
        h.setScopeKind(ResourceScope.ENTERPRISE);
        h.setSourceMcpId(10L);
        h.setName("shared");
        h.setDescription("d");
        h.setServerUrl("https://mcp.example.com/rpc");
        h.setServerType("http");
        h.setAuthConfig("{\"Authorization\":\"Bearer secret\"}");
        h.setToolDefinitions("{}");
        h.setVersion(version);
        h.setStatus("ACTIVE");
        h.setInstallCount(0);
        h.setFollowCount(0);
        h.setCreatedBy("bob");
        h.setPublisherUserId(99L);
        return h;
    }

    private void givenEmptyEnrichment() {
        org.mockito.Mockito.lenient().when(followMapper.selectList(any())).thenReturn(List.of());
        org.mockito.Mockito.lenient().when(mcpMapper.selectList(any())).thenReturn(List.of());
        org.mockito.Mockito.lenient().when(mcpMapper.selectBatchIds(any())).thenReturn(List.of());
    }

    private void startEnterpriseScope(Long tenantId, boolean withAdminPermission) {
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, tenantId, Set.of(tenantId),
                true, Set.of(tenantId), false, TenantKind.ENTERPRISE, tenantId, "/1/" + tenantId + "/", 1));
        TenantContext.set(tenantId);
        if (withAdminPermission) {
            AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        }
    }

    private void startOrganizationScope(Long tenantId, Long enterpriseRootId, boolean withAdminPermission) {
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, tenantId, Set.of(tenantId),
                true, Set.of(tenantId), false, TenantKind.ORGANIZATION, enterpriseRootId,
                "/1/" + enterpriseRootId + "/" + tenantId + "/", 2));
        TenantContext.set(tenantId);
        if (withAdminPermission) {
            AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        }
    }

    private void startPlatformScope() {
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, TenantKind.PLATFORM_TENANT_ID,
                Set.of(TenantKind.PLATFORM_TENANT_ID), true, Set.of(TenantKind.PLATFORM_TENANT_ID),
                false, TenantKind.PLATFORM, null, "/" + TenantKind.PLATFORM_TENANT_ID + "/", 0));
        TenantContext.set(TenantKind.PLATFORM_TENANT_ID);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
    }

    @Test
    void publish_firstTime_createsEnterpriseHubVersionOne() {
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}"));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilityMcpHub.class))).willReturn(1);
        givenEmptyEnrichment();

        McpHubVO vo = service.publish(10L);

        ArgumentCaptor<CapabilityMcpHub> captor = ArgumentCaptor.forClass(CapabilityMcpHub.class);
        verify(hubMapper).insert(captor.capture());
        CapabilityMcpHub saved = captor.getValue();
        assertEquals(1, saved.getVersion());
        assertEquals(2L, saved.getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, saved.getScopeKind());
        assertEquals(10L, saved.getSourceMcpId());
        assertEquals(USER_ID, saved.getPublisherUserId());
        assertEquals(1, vo.getVersion());
    }

    @Test
    void publish_again_alwaysIncrementsVersion() {
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}"));
        given(hubMapper.selectOne(any())).willReturn(hub(5L, 1));
        given(hubMapper.updateById(any(CapabilityMcpHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L);

        ArgumentCaptor<CapabilityMcpHub> captor = ArgumentCaptor.forClass(CapabilityMcpHub.class);
        verify(hubMapper).updateById(captor.capture());
        assertEquals(2, captor.getValue().getVersion());
        verify(hubMapper, never()).insert(any(CapabilityMcpHub.class));
    }

    @Test
    void publish_otherUsersMcp_forbiddenEvenForAdmin() {
        AuthContext.setSuperAdmin(true);
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", "bob", "{}"));

        BizException error = assertThrows(BizException.class, () -> service.publish(10L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilityMcpHub.class));
    }

    @Test
    void publish_platformScope_ordinaryUser_forbidden() {
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}"));

        BizException error = assertThrows(BizException.class, () -> service.publish(10L, ResourceScope.PLATFORM));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilityMcpHub.class));
    }

    @Test
    void publish_platformScope_platformAdmin_createsPlatformHub() {
        startPlatformScope();
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}", 1L));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilityMcpHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, ResourceScope.PLATFORM);

        ArgumentCaptor<CapabilityMcpHub> captor = ArgumentCaptor.forClass(CapabilityMcpHub.class);
        verify(hubMapper).insert(captor.capture());
        assertEquals(ResourceScope.PLATFORM, captor.getValue().getScopeKind());
        assertEquals(TenantKind.PLATFORM_TENANT_ID, captor.getValue().getTenantId());
    }

    @Test
    void publish_organizationUser_resolvesEnterpriseRootHub() {
        startOrganizationScope(10L, 2L, false);
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}", 10L));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilityMcpHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, ResourceScope.ENTERPRISE);

        ArgumentCaptor<CapabilityMcpHub> captor = ArgumentCaptor.forClass(CapabilityMcpHub.class);
        verify(hubMapper).insert(captor.capture());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getScopeKind());
        assertEquals(2L, captor.getValue().getTenantId());
    }

    @Test
    void publish_organizationOrLegacyTenantScope_rejected() {
        startOrganizationScope(10L, 2L, false);
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}", 10L));

        BizException orgError = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.ORGANIZATION));
        BizException legacyError = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.LEGACY_TENANT));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID.getCode(), orgError.getErrorCode());
        assertEquals(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID.getCode(), legacyError.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilityMcpHub.class));
    }

    @Test
    void install_copiesTenantAndSharedAuth() {
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 4));
        given(mcpMapper.selectCount(any(Wrapper.class))).willReturn(0L);
        given(mcpMapper.insert(any(CapabilityMcp.class))).willReturn(1);
        given(hubMapper.update(org.mockito.ArgumentMatchers.<CapabilityMcpHub>isNull(), any(Wrapper.class))).willReturn(1);

        McpVO vo = service.install(5L, true);

        ArgumentCaptor<CapabilityMcp> captor = ArgumentCaptor.forClass(CapabilityMcp.class);
        verify(mcpMapper).insert(captor.capture());
        CapabilityMcp copy = captor.getValue();
        assertEquals(5L, copy.getHubMcpId());
        assertEquals(4, copy.getOriginVersion());
        assertTrue(copy.getAutoUpdate());
        assertEquals("ENABLED", copy.getStatus());
        assertEquals("{\"Authorization\":\"Bearer secret\"}", copy.getAuthConfig());
        assertEquals(USERNAME, copy.getCreatedBy());
        assertEquals(2L, copy.getTenantId());
        assertEquals("shared", vo.getName());
        assertEquals("{\"Authorization\":\"Bearer secret\"}", vo.getAuthConfig());
        // install counter
        verify(hubMapper).update(org.mockito.ArgumentMatchers.<CapabilityMcpHub>isNull(), any(Wrapper.class));
    }

    @Test
    void install_duplicateName_autoSuffix() {
        CapabilityMcpHub hub = hub(5L, 4);
        hub.setName("shared");
        given(hubMapper.selectById(5L)).willReturn(hub);
        given(mcpMapper.selectCount(any(Wrapper.class))).willReturn(1L).willReturn(0L);
        given(mcpMapper.insert(any(CapabilityMcp.class))).willReturn(1);
        given(hubMapper.update(org.mockito.ArgumentMatchers.<CapabilityMcpHub>isNull(), any(Wrapper.class))).willReturn(1);

        McpVO vo = service.install(5L, false);

        assertEquals("shared (2)", vo.getName());
    }

    @Test
    void install_publisher_forbidden() {
        CapabilityMcpHub publisherHub = hub(5L, 4);
        publisherHub.setPublisherUserId(USER_ID);
        given(hubMapper.selectById(5L)).willReturn(publisherHub);

        BizException error = assertThrows(BizException.class, () -> service.install(5L, false));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(mcpMapper, never()).insert(any(CapabilityMcp.class));
    }

    @Test
    void getHub_returnsSharedAuthConfig() {
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2));
        givenEmptyEnrichment();

        McpHubVO vo = service.getHub(5L);

        assertEquals("{\"Authorization\":\"Bearer secret\"}", vo.getAuthConfig());
        assertEquals("shared", vo.getName());
        assertEquals(2, vo.getVersion());
    }

    @Test
    void getHub_crossEnterpriseAndOrganizationScopes_invisible() {
        CapabilityMcpHub otherEnterprise = hub(5L, 2);
        otherEnterprise.setTenantId(3L);
        given(hubMapper.selectById(5L)).willReturn(otherEnterprise);
        assertThrows(BizException.class, () -> service.getHub(5L));

        CapabilityMcpHub orgHub = hub(6L, 1);
        orgHub.setScopeKind(ResourceScope.ORGANIZATION);
        given(hubMapper.selectById(6L)).willReturn(orgHub);
        assertThrows(BizException.class, () -> service.getHub(6L));
    }

    @Test
    void follow_insertsSubscriptionAndCounts() {
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 1));
        given(followMapper.selectOne(any())).willReturn(null);
        given(followMapper.insert(any(CapabilityMcpFollow.class))).willReturn(1);
        given(hubMapper.update(org.mockito.ArgumentMatchers.<CapabilityMcpHub>isNull(), any(Wrapper.class))).willReturn(1);

        service.follow(5L);

        ArgumentCaptor<CapabilityMcpFollow> captor = ArgumentCaptor.forClass(CapabilityMcpFollow.class);
        verify(followMapper).insert(captor.capture());
        assertEquals(USER_ID, captor.getValue().getUserId());
        assertEquals(5L, captor.getValue().getHubMcpId());
        assertEquals(2L, captor.getValue().getTenantId());
        // Follow never creates a local MCP copy.
        verify(mcpMapper, never()).insert(any(CapabilityMcp.class));
    }

    @Test
    void pageHub_queriesVisiblePlatformAndEnterpriseOnly() {
        Page<CapabilityMcpHub> page = new Page<>(1, 10);
        page.setRecords(List.of(hub(5L, 1)));
        page.setTotal(1);
        given(hubMapper.selectPage(any(), any())).willReturn(page);
        givenEmptyEnrichment();

        IPage<McpHubVO> result = service.pageHubMcps(1, 10, null);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(hubMapper).selectPage(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("scope_kind"), "hub visibility must filter scope_kind: " + sql);
        assertTrue(sql.contains("tenant_id"), "hub visibility must filter tenant_id: " + sql);
        assertFalse(sql.contains("ORGANIZATION"), "organization hubs must not be read: " + sql);
        Object values = ((com.baomidou.mybatisplus.core.conditions.AbstractWrapper<?, ?, ?>)
                captor.getValue()).getParamNameValuePairs();
        assertTrue(values.toString().contains(ResourceScope.PLATFORM), values.toString());
        assertTrue(values.toString().contains(ResourceScope.ENTERPRISE), values.toString());
        assertTrue(values.toString().contains("1"), values.toString());
        assertTrue(values.toString().contains("2"), values.toString());
        assertEquals(1, result.getRecords().size());
        assertEquals(1, result.getRecords().get(0).getVersion());
        assertFalse(Boolean.TRUE.equals(result.getRecords().get(0).getFollowed()));
    }

    @Test
    void pageHub_organizationScopeFilter_throwsParamInvalid() {
        BizException error = assertThrows(BizException.class,
                () -> service.pageHubMcps(1, 10, null, ResourceScope.ORGANIZATION));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
    }

    @Test
    void withdraw_softDeletesHubAndStopsAutoUpdate() {
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", USERNAME, "{}"));
        given(hubMapper.selectList(any())).willReturn(List.of(hub(5L, 2)));
        given(hubMapper.deleteById(5L)).willReturn(1);
        given(mcpMapper.update(org.mockito.ArgumentMatchers.<CapabilityMcp>isNull(), any(Wrapper.class)))
                .willReturn(1);

        service.withdraw(10L);

        verify(hubMapper).deleteById(5L);
        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mcpMapper).update(org.mockito.ArgumentMatchers.<CapabilityMcp>isNull(), captor.capture());
        assertTrue(captor.getValue().getTargetSql().contains("hub_mcp_id"));
        assertEquals(2L, TenantContext.get());
    }

    @Test
    void withdraw_otherUsersMcp_forbidden() {
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", "bob", "{}"));

        BizException error = assertThrows(BizException.class, () -> service.withdraw(10L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void publishState_requiresPersonalOwnership() {
        given(mcpMapper.selectById(10L)).willReturn(mcp(10L, "shared", "bob", "{}"));

        assertThrows(BizException.class, () -> service.publishState(10L));
    }

    @Test
    void publishState_returnsHubVersionAndUnpublishedFlag() {
        CapabilityMcp own = mcp(10L, "shared", USERNAME, "{}");
        own.setUpdatedAt(LocalDateTime.now());
        CapabilityMcpHub hub = hub(5L, 2);
        hub.setUpdatedAt(LocalDateTime.now().minusHours(1));
        given(mcpMapper.selectById(10L)).willReturn(own);
        given(hubMapper.selectList(any())).willReturn(List.of(hub));

        McpPublishStateVO state = service.publishState(10L);

        assertTrue(state.getPublished());
        assertEquals(5L, state.getHubMcpId());
        assertEquals(2, state.getHubVersion());
        assertEquals(ResourceScope.ENTERPRISE, state.getScopeKind());
        assertTrue(state.getHasUnpublished());
    }

    @Test
    void takedown_enterpriseAdmin_succeeds() {
        startEnterpriseScope(2L, true);
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2));
        given(mcpMapper.update(org.mockito.ArgumentMatchers.<CapabilityMcp>isNull(), any(Wrapper.class)))
                .willReturn(1);

        service.takedown(5L);

        verify(hubMapper).deleteById(5L);
        verify(mcpMapper).update(org.mockito.ArgumentMatchers.<CapabilityMcp>isNull(), any(Wrapper.class));
    }

    @Test
    void takedown_ordinaryUser_forbidden() {
        startEnterpriseScope(2L, false);
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2));

        BizException error = assertThrows(BizException.class, () -> service.takedown(5L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void takedown_organizationAdmin_forbidden() {
        startOrganizationScope(10L, 2L, true);
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2));

        BizException error = assertThrows(BizException.class, () -> service.takedown(5L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void takedown_platformHub_requiresPlatformAdmin() {
        startEnterpriseScope(2L, true);
        CapabilityMcpHub platformHub = hub(5L, 1);
        platformHub.setScopeKind(ResourceScope.PLATFORM);
        platformHub.setTenantId(TenantKind.PLATFORM_TENANT_ID);
        given(hubMapper.selectById(5L)).willReturn(platformHub);

        assertThrows(BizException.class, () -> service.takedown(5L));

        startPlatformScope();
        given(mcpMapper.update(org.mockito.ArgumentMatchers.<CapabilityMcp>isNull(), any(Wrapper.class)))
                .willReturn(1);
        service.takedown(5L);
        verify(hubMapper).deleteById(5L);
    }

    @Test
    void isFollowedOrInstalled_acceptsFollowOrOwnedCopy() {
        given(followMapper.selectCount(any())).willReturn(1L);

        assertTrue(service.isFollowedOrInstalled(5L));

        given(followMapper.selectCount(any())).willReturn(0L);
        given(mcpMapper.selectCount(any())).willReturn(1L);

        assertTrue(service.isFollowedOrInstalled(5L));
    }

    @Test
    void isFollowedOrInstalled_rejectsWhenNeitherFollowedNorInstalled() {
        given(followMapper.selectCount(any())).willReturn(0L);
        given(mcpMapper.selectCount(any())).willReturn(0L);

        assertFalse(service.isFollowedOrInstalled(5L));
    }

    @Test
    void runtimeHub_crossEnterpriseReturnsNullAndPlatformIsVisible() {
        CapabilityMcpHub platformHub = hub(5L, 1);
        platformHub.setScopeKind(ResourceScope.PLATFORM);
        platformHub.setTenantId(TenantKind.PLATFORM_TENANT_ID);
        given(hubMapper.selectById(5L)).willReturn(platformHub);

        McpVO platform = service.getHubMcp(5L);
        assertEquals(5L, platform.getId());

        CapabilityMcpHub otherEnterprise = hub(6L, 1);
        otherEnterprise.setTenantId(3L);
        given(hubMapper.selectById(6L)).willReturn(otherEnterprise);
        assertNull(service.getHubMcp(6L));

        CapabilityMcpHub orgHub = hub(7L, 1);
        orgHub.setScopeKind(ResourceScope.ORGANIZATION);
        given(hubMapper.selectById(7L)).willReturn(orgHub);
        assertNull(service.getHubMcp(7L));
    }
}
