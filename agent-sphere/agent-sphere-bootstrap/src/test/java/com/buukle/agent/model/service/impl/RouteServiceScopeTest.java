package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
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
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.dtvo.dto.CreateRouteDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.exception.ModelErrorCode;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.repository.RouteMapper;
import com.buukle.agent.model.service.converter.RouteConverter;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RouteServiceScopeTest {

    @Mock
    private RouteMapper routeMapper;
    @Mock
    private ModelProviderMapper providerMapper;
    @Mock
    private ApiKeyMapper apiKeyMapper;

    private RouteServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        for (Class<?> entity : new Class<?>[]{
                AgentModelRoute.class, AgentModelProvider.class, AgentApiKey.class}) {
            TableInfoHelper.initTableInfo(new MapperBuilderAssistant(configuration, ""), entity);
        }
    }

    @BeforeEach
    void setUp() {
        service = new RouteServiceImpl(new RouteConverter(), providerMapper, apiKeyMapper);
        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
        TenantContext.clear();
        TenantUtil.stop();
    }

    @Test
    void updateRoute_personalRouteCannotBindEnterpriseProvider() {
        TenantScopeHolder.start(new TenantScope(
                1L, "alice", 2L, Set.of(2L), true, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername("alice");
        AgentModelRoute existing = route(60L, 10L, ResourceScope.USER, 2L, "alice");
        AgentModelProvider enterpriseProvider = provider(20L, ResourceScope.ENTERPRISE, 2L,
                "ent-admin");
        when(routeMapper.selectById(60L)).thenReturn(existing);
        when(providerMapper.selectById(20L)).thenReturn(enterpriseProvider);

        assertThrows(BizException.class,
                () -> service.updateRoute(60L, routeDto(20L, "gpt-4.1-mini")));
        verify(routeMapper, never()).updateById(any(AgentModelRoute.class));
    }

    @Test
    void updateRoute_enterpriseRouteCannotBindPersonalProvider() {
        startEnterpriseRootAdmin("ent-admin", Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelRoute existing = route(61L, 30L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        AgentModelProvider personalProvider = provider(40L, ResourceScope.USER, 2L, "ent-admin");
        when(routeMapper.selectById(61L)).thenReturn(existing);
        when(providerMapper.selectById(40L)).thenReturn(personalProvider);

        BizException ex = assertThrows(BizException.class,
                () -> service.updateRoute(61L, routeDto(40L, "gpt-4.1-mini")));

        assertEquals(ModelErrorCode.ROUTE_PROVIDER_SCOPE_MISMATCH.getCode(), ex.getErrorCode());
        verify(routeMapper, never()).updateById(any(AgentModelRoute.class));
    }

    @Test
    void createRoute_personalUserCannotBindEnterpriseProvider() {
        TenantScopeHolder.start(new TenantScope(
                1L, "alice", 2L, Set.of(2L), true, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername("alice");
        AgentModelProvider enterpriseProvider = provider(20L, ResourceScope.ENTERPRISE, 2L,
                "ent-admin");
        when(providerMapper.selectById(20L)).thenReturn(enterpriseProvider);

        assertThrows(BizException.class,
                () -> service.createRoute(routeDto(20L, "gpt-4.1-mini")));
        verify(routeMapper, never()).insert(any(AgentModelRoute.class));
    }

    @Test
    void listAllRoutes_userScopeDoesNotMixEnterpriseRoutes() {
        TenantScopeHolder.start(new TenantScope(
                1L, "admin", 2L, Set.of(2L), false, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername("admin");
        AgentModelRoute personal = route(1L, 10L, ResourceScope.USER, 2L, "admin");
        AgentModelRoute enterprise = route(2L, 20L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        when(routeMapper.selectList(any())).thenReturn(List.of(personal, enterprise));
        AgentModelProvider personalProvider = provider(10L, ResourceScope.USER, 2L, "admin");
        AgentModelProvider enterpriseProvider = provider(20L, ResourceScope.ENTERPRISE, 2L,
                "ent-admin");
        when(providerMapper.selectList(any()))
                .thenReturn(List.of(personalProvider, enterpriseProvider));

        List<ModelRouteVO> routes = service.listAllRoutes(null, ResourceScope.USER);

        assertEquals(1, routes.size());
        assertEquals(1L, routes.get(0).getId());
        ArgumentCaptor<Wrapper<AgentModelRoute>> captor = routeSelectListCaptor();
        verify(routeMapper).selectList(captor.capture());
        assertWrapperContains(captor.getValue(), "owner_scope", "tenant_id", "created_by");
        Map<String, Object> params = params(captor.getValue());
        assertTrue(params.containsValue(ResourceScope.USER));
        assertTrue(params.containsValue(2L));
        assertTrue(params.containsValue("admin"));
    }

    @Test
    void listAllRoutes_enterpriseScopeAllowsOrganizationReadInheritance() {
        startOrganizationAdmin("org-admin", Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelRoute enterprise = route(2L, 20L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        when(routeMapper.selectList(any())).thenReturn(List.of(enterprise));
        when(providerMapper.selectList(any()))
                .thenReturn(List.of(provider(20L, ResourceScope.ENTERPRISE, 2L, "ent-admin")));

        List<ModelRouteVO> routes = service.listAllRoutes(null, ResourceScope.ENTERPRISE);

        assertEquals(1, routes.size());
        assertEquals(2L, routes.get(0).getId());
        ArgumentCaptor<Wrapper<AgentModelRoute>> captor = routeSelectListCaptor();
        verify(routeMapper).selectList(captor.capture());
        Map<String, Object> params = params(captor.getValue());
        assertTrue(params.containsValue(ResourceScope.ENTERPRISE));
        assertTrue(params.containsValue(2L));
    }

    @Test
    void getDefaultRoute_fallsBackToEnterpriseDefaultWhenPersonalDefaultMissing() {
        startOrganizationUser("alice");
        when(routeMapper.selectUserDefault("alice", 10L)).thenReturn(null);
        AgentModelRoute enterprise = route(201L, 107L, ResourceScope.ENTERPRISE, 2L,
                "ent-admin");
        enterprise.setModelName("enterprise-model");
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(enterprise);
        when(providerMapper.selectById(107L))
                .thenReturn(provider(107L, ResourceScope.ENTERPRISE, 2L, "ent-admin"));

        ModelRouteVO route = service.getDefaultRoute();

        assertNotNull(route);
        assertEquals(201L, route.getId());
        assertEquals("enterprise-model", route.getModelName());
        verify(routeMapper).selectEnterpriseDefault(2L);
    }

    @Test
    void getDefaultRoute_prefersPersonalDefault() {
        startEnterpriseUser("alice");
        AgentModelRoute personal = route(101L, 10L, ResourceScope.USER, 2L, "alice");
        personal.setModelName("personal-model");
        when(routeMapper.selectUserDefault("alice", 2L)).thenReturn(personal);
        when(providerMapper.selectById(10L))
                .thenReturn(provider(10L, ResourceScope.USER, 2L, "alice"));

        ModelRouteVO route = service.getDefaultRoute();

        assertNotNull(route);
        assertEquals(101L, route.getId());
        assertEquals("personal-model", route.getModelName());
        verify(routeMapper, never()).selectEnterpriseDefault(anyLong());
    }

    @Test
    void enterpriseDefaultResolution_ignoresPersonalDefault() {
        startEnterpriseUser("alice");
        AgentModelRoute enterprise = route(201L, 20L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(enterprise);
        when(providerMapper.selectById(20L))
                .thenReturn(provider(20L, ResourceScope.ENTERPRISE, 2L, "ent-admin"));

        ModelRouteVO viaTenant = service.getTenantDefaultRoute(2L);
        ModelRouteVO viaResolver = service.resolveEnterpriseDefaultRoute(2L);

        assertNotNull(viaTenant);
        assertEquals(201L, viaTenant.getId());
        assertNotNull(viaResolver);
        assertEquals(201L, viaResolver.getId());
        verify(routeMapper, never()).selectUserDefault(anyString(), anyLong());
    }

    @Test
    void getDefaultRoute_systemScopeUsesOnlyEnterpriseDefault() {
        TenantScopeHolder.start(TenantScope.tenantOnly(2L, "alice"));
        AuthContext.setUsername("alice");
        AgentModelRoute enterprise = route(201L, 20L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(enterprise);
        when(providerMapper.selectById(20L))
                .thenReturn(provider(20L, ResourceScope.ENTERPRISE, 2L, "ent-admin"));

        ModelRouteVO route = service.getDefaultRoute();

        assertNotNull(route);
        assertEquals(201L, route.getId());
        verify(routeMapper, never()).selectUserDefault(anyString(), anyLong());
    }

    @Test
    void getTenantDefaultRoute_neverFallsBackToPersonalDefault() {
        startEnterpriseUser("alice");
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(null);

        assertNull(service.getTenantDefaultRoute(2L));
        verify(routeMapper, never()).selectUserDefault(anyString(), anyLong());
    }

    @Test
    void setDefault_enterpriseRouteClearsOnlyEnterpriseDefault() {
        startEnterpriseRootAdmin("ent-admin", Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelRoute enterprise = route(60L, 20L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        when(routeMapper.selectById(60L)).thenReturn(enterprise);
        when(providerMapper.selectById(20L))
                .thenReturn(provider(20L, ResourceScope.ENTERPRISE, 2L, "ent-admin"));

        ModelRouteVO route = service.setDefault(60L);

        assertEquals(60L, route.getId());
        assertTrue(Boolean.TRUE.equals(route.getIsDefault()));
        verify(routeMapper).clearEnterpriseDefault(2L);
        verify(routeMapper, never()).clearUserDefault(anyString(), anyLong());
    }

    @Test
    void listSystemRoutes_rejectsOrdinaryUserAndOrganizationContext() {
        startEnterpriseUser("alice");
        BizException userError = assertThrows(BizException.class,
                () -> service.listSystemRoutes());
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), userError.getErrorCode());

        startOrganizationAdmin("org-admin", Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        BizException orgError = assertThrows(BizException.class,
                () -> service.listSystemRoutes());
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), orgError.getErrorCode());
        verify(routeMapper, never()).selectList(any());
    }

    @Test
    void listSystemRoutes_returnsEnterpriseRoutesForEnterpriseAdmin() {
        startEnterpriseRootAdmin("ent-admin", Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelRoute enterprise = route(60L, 20L, ResourceScope.ENTERPRISE, 2L, "ent-admin");
        when(routeMapper.selectList(any())).thenReturn(List.of(enterprise));
        when(providerMapper.selectList(any()))
                .thenReturn(List.of(provider(20L, ResourceScope.ENTERPRISE, 2L, "ent-admin")));

        List<ModelRouteVO> routes = service.listSystemRoutes();

        assertEquals(1, routes.size());
        assertEquals(60L, routes.get(0).getId());
        ArgumentCaptor<Wrapper<AgentModelRoute>> captor = routeSelectListCaptor();
        verify(routeMapper).selectList(captor.capture());
        Map<String, Object> params = params(captor.getValue());
        assertTrue(params.containsValue(ResourceScope.ENTERPRISE));
        assertTrue(params.containsValue(2L));
    }

    @Test
    void getRoute_adminCannotReadAnotherUsersPersonalRoute() {
        TenantScopeHolder.start(new TenantScope(
                1L, "admin", 2L, Set.of(2L), false, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername("admin");
        AgentModelRoute personal = route(60L, 10L, ResourceScope.USER, 2L, "bob");
        when(routeMapper.selectById(60L)).thenReturn(personal);

        BizException ex = assertThrows(BizException.class, () -> service.getRoute(60L));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(providerMapper, never()).selectById(any());
    }

    private static void startEnterpriseRootAdmin(String username, Set<String> permissions) {
        TenantScopeHolder.start(new TenantScope(
                1L, username, 2L, Set.of(2L), false, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername(username);
        AuthContext.setPermissions(permissions);
    }

    private static void startEnterpriseUser(String username) {
        TenantScopeHolder.start(new TenantScope(
                1L, username, 2L, Set.of(2L), true, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername(username);
        AuthContext.setPermissions(Set.of());
    }

    private static void startOrganizationAdmin(String username, Set<String> permissions) {
        TenantScopeHolder.start(new TenantScope(
                1L, username, 10L, Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));
        AuthContext.setUsername(username);
        AuthContext.setPermissions(permissions);
    }

    private static void startOrganizationUser(String username) {
        TenantScopeHolder.start(new TenantScope(
                1L, username, 10L, Set.of(10L), true, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));
        AuthContext.setUsername(username);
        AuthContext.setPermissions(Set.of());
    }

    private static AgentModelRoute route(Long id, Long providerId, String scope, Long tenantId,
                                         String createdBy) {
        AgentModelRoute route = new AgentModelRoute();
        route.setId(id);
        route.setProviderId(providerId);
        route.setOwnerScope(scope);
        route.setTenantId(tenantId);
        route.setCreatedBy(createdBy);
        route.setStatus("ACTIVE");
        route.setModelName("model-" + id);
        return route;
    }

    private static AgentModelProvider provider(Long id, String scope, Long tenantId,
                                               String createdBy) {
        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(id);
        provider.setName("Provider " + id);
        provider.setStatus("ACTIVE");
        provider.setOwnerScope(scope);
        provider.setTenantId(tenantId);
        provider.setCreatedBy(createdBy);
        return provider;
    }

    private static CreateRouteDTO routeDto(Long providerId, String modelName) {
        CreateRouteDTO dto = new CreateRouteDTO();
        dto.setProviderId(providerId);
        dto.setModelName(modelName);
        dto.setMaxInputTokens(128000L);
        dto.setMaxOutputTokens(4096L);
        return dto;
    }

    @SuppressWarnings("unchecked")
    private static ArgumentCaptor<Wrapper<AgentModelRoute>> routeSelectListCaptor() {
        return ArgumentCaptor.forClass(Wrapper.class);
    }

    @SuppressWarnings("rawtypes")
    private static Map<String, Object> params(Wrapper<AgentModelRoute> wrapper) {
        AbstractWrapper raw = (AbstractWrapper) wrapper;
        raw.getSqlSegment();
        return raw.getParamNameValuePairs();
    }

    @SuppressWarnings("rawtypes")
    private static void assertWrapperContains(Wrapper<AgentModelRoute> wrapper,
                                              String... columns) {
        String sql = ((AbstractWrapper) wrapper).getSqlSegment();
        for (String column : columns) {
            assertTrue(sql.contains(column), "Expected SQL to contain " + column + ": " + sql);
        }
    }
}
