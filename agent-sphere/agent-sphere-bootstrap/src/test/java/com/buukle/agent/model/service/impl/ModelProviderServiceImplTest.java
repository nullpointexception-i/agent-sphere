package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.metrics.AgentMetrics;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.dtvo.dto.CreateModelProviderDTO;
import com.buukle.agent.model.dtvo.vo.ModelProviderVO;
import com.buukle.agent.model.exception.ModelErrorCode;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.service.converter.ModelProviderConverter;
import io.micrometer.core.instrument.MeterRegistry;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ModelProviderServiceImplTest {

    @Mock
    private ModelProviderMapper providerMapper;
    @Mock
    private ApiKeyMapper apiKeyMapper;

    private ModelProviderServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        for (Class<?> entity : new Class<?>[]{
                AgentModelProvider.class, AgentModelRoute.class, AgentApiKey.class}) {
            TableInfoHelper.initTableInfo(new MapperBuilderAssistant(configuration, ""), entity);
        }
    }

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        ObjectProvider<MeterRegistry> registryProvider = mock(ObjectProvider.class);
        lenient().when(registryProvider.getIfAvailable()).thenReturn(null);
        service = new ModelProviderServiceImpl(
                new ModelProviderConverter(),
                apiKeyMapper,
                new AgentRuntimeProperties(),
                new AgentMetrics(registryProvider),
                128);
        ReflectionTestUtils.setField(service, "baseMapper", providerMapper);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
        TenantContext.clear();
        TenantUtil.stop();
    }

    @Test
    void listProviders_userScopeAppliesPersonalOwnershipFiltersEvenForAdmin() {
        startScope(1L, "admin", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, false);
        AuthContext.setUsername("admin");
        AgentModelProvider adminProvider = provider(10L, "Admin Provider", ResourceScope.USER,
                2L, "admin");
        when(providerMapper.selectList(any())).thenReturn(List.of(adminProvider));

        List<ModelProviderVO> result = service.listProviders(null, ResourceScope.USER);

        assertEquals(1, result.size());
        assertEquals(10L, result.get(0).getId());
        ArgumentCaptor<Wrapper<AgentModelProvider>> captor = selectListCaptor();
        verify(providerMapper).selectList(captor.capture());
        assertWrapperContains(captor.getValue(), "owner_scope", "tenant_id", "created_by");
        Map<String, Object> params = params(captor.getValue());
        assertTrue(params.containsValue(ResourceScope.USER));
        assertTrue(params.containsValue(2L));
        assertTrue(params.containsValue("admin"));
    }

    @Test
    void listProviders_enterpriseScopeAllowsOrganizationReadInheritance() {
        startScope(1L, "org-user", 10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2, true);
        AuthContext.setUsername("org-user");
        AgentModelProvider enterpriseProvider = provider(20L, "Enterprise Provider",
                ResourceScope.ENTERPRISE, 2L, "enterprise-admin");
        when(providerMapper.selectList(any())).thenReturn(List.of(enterpriseProvider));

        List<ModelProviderVO> result = service.listProviders(null, ResourceScope.ENTERPRISE);

        assertEquals(1, result.size());
        assertEquals(ResourceScope.ENTERPRISE, result.get(0).getOwnerScope());
        ArgumentCaptor<Wrapper<AgentModelProvider>> captor = selectListCaptor();
        verify(providerMapper).selectList(captor.capture());
        assertWrapperContains(captor.getValue(), "owner_scope", "tenant_id");
        Map<String, Object> params = params(captor.getValue());
        assertTrue(params.containsValue(ResourceScope.ENTERPRISE));
        assertTrue(params.containsValue(2L));
    }

    @Test
    void listProviders_enterpriseScopeRejectedOnPlatformContext() {
        startScope(1L, "platform-admin", 1L, TenantKind.PLATFORM, null, "/1/", 0, false);
        AuthContext.setUsername("platform-admin");

        BizException ex = assertThrows(BizException.class,
                () -> service.listProviders(null, ResourceScope.ENTERPRISE));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(providerMapper, never()).selectList(any());
    }

    @Test
    void listProviders_rejectsLegacyAndOrganizationScopes() {
        BizException tenant = assertThrows(BizException.class,
                () -> service.listProviders(null, "TENANT"));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), tenant.getErrorCode());

        BizException organization = assertThrows(BizException.class,
                () -> service.listProviders(null, ResourceScope.ORGANIZATION));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), organization.getErrorCode());
        verify(providerMapper, never()).selectList(any());
    }

    @Test
    void createProvider_personalForcesUserScopeTenantAndOwner() {
        startScope(1L, "alice", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, true);
        AuthContext.setUsername("alice");
        when(providerMapper.selectCount(any())).thenReturn(0L);
        when(providerMapper.insert(any(AgentModelProvider.class))).thenAnswer(invocation -> {
            AgentModelProvider inserted = invocation.getArgument(0);
            inserted.setId(10L);
            return 1;
        });
        CreateModelProviderDTO dto = new CreateModelProviderDTO();
        dto.setName("My Provider");
        dto.setBaseUrl("https://api.example.com");

        ModelProviderVO vo = service.createProvider(dto);

        assertEquals(10L, vo.getId());
        assertEquals(ResourceScope.USER, vo.getOwnerScope());
        assertEquals(2L, vo.getTenantId());
        assertEquals("alice", vo.getCreatedBy());
        ArgumentCaptor<AgentModelProvider> inserted = ArgumentCaptor.forClass(AgentModelProvider.class);
        verify(providerMapper).insert(inserted.capture());
        assertEquals(ResourceScope.USER, inserted.getValue().getOwnerScope());
        assertEquals(2L, inserted.getValue().getTenantId());
        assertEquals("alice", inserted.getValue().getCreatedBy());

        ArgumentCaptor<Wrapper<AgentModelProvider>> countCaptor = countCaptor();
        verify(providerMapper).selectCount(countCaptor.capture());
        Map<String, Object> params = params(countCaptor.getValue());
        assertTrue(params.containsValue(ResourceScope.USER));
        assertTrue(params.containsValue(2L));
        assertTrue(params.containsValue("alice"));
        assertTrue(params.containsValue("My Provider"));
    }

    @Test
    void createProvider_enterpriseScopeRequiresEnterpriseRootContext() {
        startScope(1L, "org-admin", 10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2, false);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        CreateModelProviderDTO dto = new CreateModelProviderDTO();
        dto.setName("Shared Provider");
        dto.setBaseUrl("https://api.example.com");
        dto.setOwnerScope(ResourceScope.ENTERPRISE);

        assertThrows(BizException.class, () -> service.createProvider(dto));
        verify(providerMapper, never()).insert(any(AgentModelProvider.class));
        verify(providerMapper, never()).selectCount(any());
    }

    @Test
    void createProvider_enterpriseAdminWritesEnterpriseRootTenant() {
        startScope(1L, "ent-admin", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, false);
        AuthContext.setUsername("ent-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        when(providerMapper.selectCount(any())).thenReturn(0L);
        when(providerMapper.insert(any(AgentModelProvider.class))).thenAnswer(invocation -> {
            AgentModelProvider inserted = invocation.getArgument(0);
            inserted.setId(11L);
            return 1;
        });
        CreateModelProviderDTO dto = new CreateModelProviderDTO();
        dto.setName("Shared Provider");
        dto.setBaseUrl("https://api.example.com");
        dto.setOwnerScope(ResourceScope.ENTERPRISE);

        ModelProviderVO vo = service.createProvider(dto);

        assertEquals(11L, vo.getId());
        assertEquals(ResourceScope.ENTERPRISE, vo.getOwnerScope());
        assertEquals(2L, vo.getTenantId());
        ArgumentCaptor<Wrapper<AgentModelProvider>> countCaptor = countCaptor();
        verify(providerMapper).selectCount(countCaptor.capture());
        Map<String, Object> params = params(countCaptor.getValue());
        assertTrue(params.containsValue(ResourceScope.ENTERPRISE));
        assertTrue(params.containsValue(2L));
    }

    @Test
    void createProvider_duplicateProviderNameIsRejected() {
        startScope(1L, "alice", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, true);
        AuthContext.setUsername("alice");
        when(providerMapper.selectCount(any())).thenReturn(1L);
        CreateModelProviderDTO dto = new CreateModelProviderDTO();
        dto.setName("My Provider");
        dto.setBaseUrl("https://api.example.com");

        BizException ex = assertThrows(BizException.class, () -> service.createProvider(dto));

        assertEquals(ModelErrorCode.PROVIDER_NAME_DUPLICATED.getCode(), ex.getErrorCode());
        verify(providerMapper, never()).insert(any(AgentModelProvider.class));
    }

    @Test
    void getProvider_adminCannotReadAnotherUsersPersonalProvider() {
        startScope(1L, "admin", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, false);
        AuthContext.setUsername("admin");
        AgentModelProvider personal = provider(5L, "Bob Provider", ResourceScope.USER, 2L, "bob");
        when(providerMapper.selectById(5L)).thenReturn(personal);

        BizException ex = assertThrows(BizException.class, () -> service.getProvider(5L));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void updateProvider_organizationAdminCannotUpdateInheritedEnterpriseProvider() {
        startScope(1L, "org-admin", 10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2, false);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelProvider enterprise = provider(5L, "Enterprise Provider",
                ResourceScope.ENTERPRISE, 2L, "enterprise-admin");
        when(providerMapper.selectById(5L)).thenReturn(enterprise);
        CreateModelProviderDTO dto = new CreateModelProviderDTO();
        dto.setName("Renamed");
        dto.setBaseUrl("https://api.example.com");

        assertThrows(BizException.class, () -> service.updateProvider(5L, dto));
        verify(providerMapper, never()).updateById(any(AgentModelProvider.class));
    }

    private static void startScope(Long userId, String username, Long currentTenantId,
                                   String tenantKind, Long rootEnterpriseId, String path,
                                   int depth, boolean selfOnly) {
        TenantScopeHolder.start(new TenantScope(
                userId, username, currentTenantId, Set.of(currentTenantId), selfOnly,
                Set.of(currentTenantId), true, tenantKind, rootEnterpriseId, path, depth));
    }

    private static AgentModelProvider provider(Long id, String name, String scope,
                                               Long tenantId, String createdBy) {
        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(id);
        provider.setName(name);
        provider.setStatus("ACTIVE");
        provider.setOwnerScope(scope);
        provider.setTenantId(tenantId);
        provider.setCreatedBy(createdBy);
        return provider;
    }

    @SuppressWarnings("unchecked")
    private static ArgumentCaptor<Wrapper<AgentModelProvider>> selectListCaptor() {
        return ArgumentCaptor.forClass(Wrapper.class);
    }

    @SuppressWarnings("unchecked")
    private static ArgumentCaptor<Wrapper<AgentModelProvider>> countCaptor() {
        return ArgumentCaptor.forClass(Wrapper.class);
    }

    @SuppressWarnings("rawtypes")
    private static Map<String, Object> params(Wrapper<AgentModelProvider> wrapper) {
        AbstractWrapper raw = (AbstractWrapper) wrapper;
        raw.getSqlSegment();
        return raw.getParamNameValuePairs();
    }

    @SuppressWarnings("rawtypes")
    private static void assertWrapperContains(Wrapper<AgentModelProvider> wrapper,
                                              String... columns) {
        String sql = ((AbstractWrapper) wrapper).getSqlSegment();
        for (String column : columns) {
            assertTrue(sql.contains(column), "Expected SQL to contain " + column + ": " + sql);
        }
    }
}
