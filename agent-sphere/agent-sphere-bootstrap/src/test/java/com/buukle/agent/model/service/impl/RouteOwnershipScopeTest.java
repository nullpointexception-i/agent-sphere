package com.buukle.agent.model.service.impl;

import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.repository.RouteMapper;
import com.buukle.agent.model.service.converter.RouteConverter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class RouteOwnershipScopeTest {

    @Mock
    private RouteMapper routeMapper;
    @Mock
    private ModelProviderMapper providerMapper;
    @Mock
    private ApiKeyMapper apiKeyMapper;

    private RouteServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new RouteServiceImpl(new RouteConverter(), providerMapper, apiKeyMapper);
        ReflectionTestUtils.setField(service, "baseMapper", routeMapper);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void organizationAdminCannotDeleteInheritedEnterpriseRoute() {
        AgentModelRoute route = new AgentModelRoute();
        route.setId(60L);
        route.setOwnerScope("ENTERPRISE");
        route.setTenantId(2L);
        route.setCreatedBy("enterprise-admin");
        given(routeMapper.selectById(60L)).willReturn(route);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        TenantScopeHolder.start(new TenantScope(
                1L, "org-admin", 10L, Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));

        assertThrows(BizException.class, () -> service.deleteRoute(60L));
        verify(routeMapper, never()).deleteById(any(java.io.Serializable.class));
    }
}
