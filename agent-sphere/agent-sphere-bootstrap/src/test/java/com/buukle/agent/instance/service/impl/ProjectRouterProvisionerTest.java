package com.buukle.agent.instance.service.impl;

import com.buukle.agent.admin.spi.TenantProvisioningSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi.TenantInfo;
import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.vo.CapabilityVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.service.converter.InstanceConverter;
import com.buukle.agent.instance.spi.InstanceCapabilitySpi;
import com.buukle.agent.model.spi.RouteSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class ProjectRouterProvisionerTest {

    @Mock
    InstanceMapper instanceMapper;
    @Mock
    InstanceCapabilitySpi capabilitySpi;
    @Mock
    RouteSpi routeSpi;
    @Mock
    TenantProvisioningSpi tenantProvisioningSpi;
    @Mock
    ObjectProvider<TenantProvisioningSpi> tenantProvisioningSpiProvider;

    ProjectRouterProvisioner provisioner;

    @BeforeEach
    void setUp() {
        provisioner = new ProjectRouterProvisioner(instanceMapper, capabilitySpi, routeSpi,
                new InstanceConverter(), tenantProvisioningSpiProvider);
    }

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
    }

    @Test
    void organizationFirstUseReusesEnterpriseProjectAssistantWithoutCreatingOrganizationCopy() {
        given(tenantProvisioningSpiProvider.getIfAvailable()).willReturn(tenantProvisioningSpi);
        given(tenantProvisioningSpi.findTenant(10L)).willReturn(
                new TenantInfo(10L, "EAST", "East", TenantKind.ORGANIZATION, 2L, true));
        AgentInstance enterpriseInstance = projectRouter(500L, 2L);
        given(instanceMapper.selectOne(any())).willReturn(enterpriseInstance);
        given(capabilitySpi.getCapabilitiesByInstance(500L)).willReturn(boundProjectTools());
        TenantScope orgScope = TenantScope.tenantOnly(
                10L, "org-user", TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        TenantScopeHolder.start(orgScope);

        InstanceVO result = provisioner.ensure(10L);

        assertEquals(500L, result.getId());
        assertEquals(2L, result.getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, result.getOwnerScope());
        verify(instanceMapper, never()).insert(any(AgentInstance.class));
        verify(capabilitySpi, never()).createCapability(any(CreateInstanceCapabilityDTO.class));
        assertEquals(orgScope, TenantScopeHolder.get());
    }

    @Test
    void missingEnterpriseProjectAssistantIsCreatedOnEnterpriseRoot() {
        given(tenantProvisioningSpiProvider.getIfAvailable()).willReturn(tenantProvisioningSpi);
        given(tenantProvisioningSpi.findTenant(2L)).willReturn(
                new TenantInfo(2L, "ACME", "Acme", TenantKind.ENTERPRISE, 2L, true));
        given(instanceMapper.selectOne(any())).willReturn(null);
        AgentInstance groupRouter = new AgentInstance();
        groupRouter.setId(40L);
        groupRouter.setTenantId(2L);
        groupRouter.setModelRouteId(88L);
        given(instanceMapper.selectCurrentByTenant(2L)).willReturn(groupRouter);
        given(instanceMapper.insert(any(AgentInstance.class))).willAnswer(invocation -> {
            AgentInstance inserted = invocation.getArgument(0);
            inserted.setId(600L);
            return 1;
        });
        given(capabilitySpi.getCapabilitiesByInstance(600L)).willReturn(List.of());

        InstanceVO result = provisioner.ensure(2L);

        assertEquals(600L, result.getId());
        assertEquals(2L, result.getTenantId());
        assertEquals(InstanceRole.PROJECT_ROUTER.value(), result.getInstanceRole());
        assertEquals(ResourceScope.ENTERPRISE, result.getOwnerScope());
        ArgumentCaptor<AgentInstance> inserted = ArgumentCaptor.forClass(AgentInstance.class);
        verify(instanceMapper).insert(inserted.capture());
        assertEquals(2L, inserted.getValue().getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, inserted.getValue().getOwnerScope());
        assertEquals(88L, inserted.getValue().getModelRouteId());
        verify(capabilitySpi, times(4)).createCapability(any(CreateInstanceCapabilityDTO.class));
    }

    @Test
    void organizationWithoutResolvableEnterpriseRootIsSkipped() {
        given(tenantProvisioningSpiProvider.getIfAvailable()).willReturn(tenantProvisioningSpi);
        given(tenantProvisioningSpi.findTenant(10L)).willReturn(
                new TenantInfo(10L, "EAST", "East", TenantKind.ORGANIZATION, null, true));

        InstanceVO result = provisioner.ensure(10L);

        assertNull(result);
        verify(instanceMapper, never()).selectOne(any());
        verify(instanceMapper, never()).insert(any(AgentInstance.class));
        verifyNoInteractions(capabilitySpi);
    }

    private static AgentInstance projectRouter(Long id, Long tenantId) {
        AgentInstance instance = new AgentInstance();
        instance.setId(id);
        instance.setTenantId(tenantId);
        instance.setName("Project Assistant");
        instance.setInstanceRole(InstanceRole.PROJECT_ROUTER.value());
        instance.setOwnerScope(ResourceScope.ENTERPRISE);
        instance.setModelRouteId(88L);
        return instance;
    }

    private static List<CapabilityVO> boundProjectTools() {
        return List.of(
                builtin(BuiltinToolEnum.PROJECT_QUERY.getId()),
                builtin(BuiltinToolEnum.PROJECT_MUTATE.getId()),
                builtin(BuiltinToolEnum.PROJECT_AVATAR.getId()),
                builtin(BuiltinToolEnum.PROJECT_COMMENT.getId()));
    }

    private static CapabilityVO builtin(int toolId) {
        CapabilityVO capability = new CapabilityVO();
        capability.setCapabilityType(InstanceCapabilityEnum.CAPABILITY_TYPE_BUILTIN);
        capability.setCapabilityId((long) toolId);
        return capability;
    }
}
