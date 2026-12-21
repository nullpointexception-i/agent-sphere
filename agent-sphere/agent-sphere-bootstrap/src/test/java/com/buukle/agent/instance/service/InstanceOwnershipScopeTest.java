package com.buukle.agent.instance.service;

import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.event.InstanceDeletedEvent;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.service.converter.InstanceConverter;
import com.buukle.agent.instance.service.impl.InstanceServiceImpl;
import com.buukle.agent.instance.service.impl.ProjectRouterProvisioner;
import com.buukle.agent.model.spi.RouteSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class InstanceOwnershipScopeTest {

    @Mock
    private InstanceMapper instanceMapper;
    @Mock
    private InstanceConverter instanceConverter;
    @Mock
    private RouteSpi routeSpi;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private ProjectRouterProvisioner projectRouterProvisioner;

    private InstanceServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new InstanceServiceImpl(
                instanceConverter, routeSpi, eventPublisher, projectRouterProvisioner);
        ReflectionTestUtils.setField(service, "baseMapper", instanceMapper);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void organizationAdminCannotDeleteInheritedEnterpriseInstance() {
        AgentInstance enterpriseInstance = instance(50L, "ENTERPRISE", 2L, "enterprise-admin");
        given(instanceMapper.selectById(50L)).willReturn(enterpriseInstance);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        TenantScopeHolder.start(new TenantScope(
                1L, "org-admin", 10L, Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));

        assertThrows(BizException.class, () -> service.deleteInstance(50L));
        verify(instanceMapper, never()).deleteById(any(Long.class));
    }

    @Test
    void organizationAdminCanDeleteOwnOrganizationInstance() {
        AgentInstance orgInstance = instance(51L, "ORGANIZATION", 10L, "enterprise-admin");
        given(instanceMapper.selectById(51L)).willReturn(orgInstance);
        given(instanceMapper.countAsCurrent(51L)).willReturn(0);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        TenantScopeHolder.start(new TenantScope(
                1L, "org-admin", 10L, Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));

        service.deleteInstance(51L);

        verify(instanceMapper).deleteById(51L);
        verify(eventPublisher).publishEvent(any(InstanceDeletedEvent.class));
    }

    private static AgentInstance instance(Long id, String ownerScope, Long tenantId, String createdBy) {
        AgentInstance instance = new AgentInstance();
        instance.setId(id);
        instance.setOwnerScope(ownerScope);
        instance.setTenantId(tenantId);
        instance.setCreatedBy(createdBy);
        return instance;
    }
}
