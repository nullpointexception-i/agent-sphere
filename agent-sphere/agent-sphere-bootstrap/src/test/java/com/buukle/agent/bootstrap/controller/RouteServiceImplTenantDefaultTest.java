package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.repository.RouteMapper;
import com.buukle.agent.model.service.converter.RouteConverter;
import com.buukle.agent.model.service.impl.RouteServiceImpl;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Enterprise shared default routes may point at a provider created by another administrator.
 * Organization contexts inherit the enterprise default route, and legacy organization/TENANT
 * defaults are no longer resolved.
 */
class RouteServiceImplTenantDefaultTest {

    private final RouteMapper routeMapper = mock(RouteMapper.class);
    private final ModelProviderMapper providerMapper = mock(ModelProviderMapper.class);
    private final ApiKeyMapper apiKeyMapper = mock(ApiKeyMapper.class);
    private final RouteServiceImpl service =
            new RouteServiceImpl(new RouteConverter(), providerMapper, apiKeyMapper);

    @BeforeAll
    static void initTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        for (Class<?> entity : new Class<?>[]{
                AgentModelRoute.class, AgentModelProvider.class, AgentApiKey.class}) {
            TableInfoHelper.initTableInfo(new MapperBuilderAssistant(configuration, ""), entity);
        }
    }

    @AfterEach
    void clearScopes() {
        TenantScopeHolder.clear();
        AuthContext.clear();
    }

    @Test
    void enterpriseDefaultResolvesProviderCreatedByAnotherAdmin() {
        TenantScopeHolder.start(new TenantScope(
                1L, "enterprise-admin", 2L, Set.of(2L), false, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));

        AgentModelRoute route = route(131L, 107L, 2L, "ENTERPRISE", "deepseek-flash");
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(route);

        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(107L);
        provider.setName("Enterprise Default Provider");
        provider.setStatus("ACTIVE");
        provider.setOwnerScope("ENTERPRISE");
        provider.setTenantId(2L);
        when(providerMapper.selectById(anyLong())).thenReturn(provider);

        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
        ModelRouteVO vo = service.getTenantDefaultRoute(2L);

        assertNotNull(vo);
        assertEquals(131L, vo.getId());
        assertEquals(107L, vo.getProviderId());
        verify(routeMapper, never()).selectUserDefault(anyString(), anyLong());
    }

    @Test
    void organizationInheritsEnterpriseDefaultRoute() {
        TenantScopeHolder.start(new TenantScope(
                1L, "org-user", 10L, Set.of(10L), true, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));
        when(routeMapper.selectUserDefault("org-user", 10L)).thenReturn(null);

        AgentModelRoute enterpriseRoute = route(201L, 107L, 2L, "ENTERPRISE", "enterprise-model");
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(enterpriseRoute);

        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(107L);
        provider.setName("Provider");
        provider.setStatus("ACTIVE");
        provider.setOwnerScope("ENTERPRISE");
        provider.setTenantId(2L);
        when(providerMapper.selectById(anyLong())).thenReturn(provider);

        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
        ModelRouteVO vo = service.getDefaultRoute();

        assertNotNull(vo);
        assertEquals(201L, vo.getId());
        assertEquals("enterprise-model", vo.getModelName());
    }

    @Test
    void enterpriseDefaultIgnoresLegacyOrganizationDefaultRows() {
        TenantScopeHolder.start(new TenantScope(
                1L, "org-user", 10L, Set.of(10L), true, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));
        when(routeMapper.selectUserDefault("org-user", 10L)).thenReturn(null);
        when(routeMapper.selectEnterpriseDefault(2L)).thenReturn(null);

        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
        assertNull(service.getTenantDefaultRoute(2L));
        verify(routeMapper, never()).selectUserDefault(anyString(), anyLong());
    }

    private static AgentModelRoute route(Long id, Long providerId, Long tenantId,
                                         String ownerScope, String modelName) {
        AgentModelRoute route = new AgentModelRoute();
        route.setId(id);
        route.setProviderId(providerId);
        route.setTenantId(tenantId);
        route.setOwnerScope(ownerScope);
        route.setStatus("ACTIVE");
        route.setIsDefault(true);
        route.setModelName(modelName);
        return route;
    }
}
