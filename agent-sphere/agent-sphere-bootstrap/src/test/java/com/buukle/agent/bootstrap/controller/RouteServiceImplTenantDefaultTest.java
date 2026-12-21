package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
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

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Tenant-owned routes may point at a provider created by a system/tenant admin. Resolving them for
 * a regular user must ignore the per-user {@code created_by} filter, otherwise creating a CHAT
 * scene fails with "tenant default model route is not configured".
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
    }

    @Test
    void tenantDefaultResolvesProviderCreatedByAnotherUser() {
        TenantScopeHolder.start(new TenantScope(1L, "elvin", 2L, Set.of(2L),
                true, Set.of(2L)));

        AgentModelRoute route = new AgentModelRoute();
        route.setId(131L);
        route.setProviderId(107L);
        route.setTenantId(2L);
        route.setOwnerScope("TENANT");
        route.setStatus("ACTIVE");
        route.setModelName("deepseek-flash");
        when(routeMapper.selectTenantDefault(2L)).thenReturn(route);

        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(107L);
        provider.setName("Tenant Default Provider");
        provider.setStatus("ACTIVE");
        provider.setApiKeyId(76L);
        // The data-permission interceptor hides providers created by another user when selfOnly.
        when(providerMapper.selectById(anyLong())).thenAnswer(invocation -> {
            TenantScope scope = TenantScopeHolder.get();
            return scope != null && scope.selfOnly() ? null : provider;
        });
        when(apiKeyMapper.selectById(76L)).thenReturn(new AgentApiKey());

        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
        ModelRouteVO vo = service.getTenantDefaultRoute(2L);

        assertNotNull(vo);
        assertEquals(131L, vo.getId());
        assertEquals(107L, vo.getProviderId());
    }

    @Test
    void organizationDefaultRouteTakesPriorityOverInheritedEnterpriseRoute() {
        TenantScopeHolder.start(new TenantScope(
                1L, "org-user", 10L, Set.of(10L), true, Set.of(10L), true,
                "ORGANIZATION", 2L, "/1/2/10/", 2));
        when(routeMapper.selectDefault(anyString())).thenReturn(null);

        AgentModelRoute enterpriseRoute = route(201L, 107L, 2L, "ENTERPRISE", "enterprise-model");
        AgentModelRoute orgRoute = route(202L, 108L, 10L, "ORGANIZATION", "org-model");
        when(routeMapper.selectList(any(Wrapper.class)))
                .thenReturn(List.of(enterpriseRoute, orgRoute));

        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(107L);
        provider.setName("Provider");
        provider.setStatus("ACTIVE");
        provider.setApiKeyId(76L);
        when(providerMapper.selectById(anyLong())).thenReturn(provider);
        when(apiKeyMapper.selectById(76L)).thenReturn(new AgentApiKey());

        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
        ModelRouteVO vo = service.getDefaultRoute();

        assertNotNull(vo);
        assertEquals(202L, vo.getId());
        assertEquals("org-model", vo.getModelName());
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
