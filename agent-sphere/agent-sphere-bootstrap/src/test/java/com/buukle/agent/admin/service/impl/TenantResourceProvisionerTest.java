package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.common.config.SystemConfigKeys;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.completions.dtvo.TenantCompletionProvisionDTO;
import com.buukle.agent.completions.spi.CompletionsProvisioningSpi;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.model.dtvo.dto.CreateModelProviderDTO;
import com.buukle.agent.model.dtvo.dto.CreateRouteDTO;
import com.buukle.agent.model.dtvo.vo.ModelProviderVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.ModelProviderSpi;
import com.buukle.agent.model.spi.RouteSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/** Enterprise provisioning must create one enterprise-owned default resource set and nothing for organizations. */
@ExtendWith(MockitoExtension.class)
class TenantResourceProvisionerTest {

    private static final String ENTERPRISE_TEMPLATE = """
            [
              {"type":"model_provider","name":"Enterprise Provider","baseUrl":"https://api.example.com"},
              {"type":"model_route","provider":"Enterprise Provider","modelName":"enterprise-model","company":"deepseek"},
              {"type":"completions","name":"Resume Parse","description":"desc","businessType":"resume_parse",
               "route":"enterprise-model","config":"{\\"temperature\\":0.1}",
               "inputSchema":"{}","outputSchema":"{}","promptSystem":"system","promptUser":"{{input}}","remark":"default"},
              {"type":"instance","name":"Group Router","instanceRole":"GROUP_ROUTER","route":"enterprise-model"},
              {"type":"instance","name":"Project Assistant","instanceRole":"PROJECT_ROUTER","route":"enterprise-model"},
              {"type":"mcp","name":"Ignored capability"}
            ]
            """;

    @Mock
    SystemConfigSpi systemConfigSpi;
    @Mock
    ModelProviderSpi modelProviderSpi;
    @Mock
    RouteSpi routeSpi;
    @Mock
    InstanceSpi instanceSpi;
    @Mock
    CompletionsProvisioningSpi completionsProvisioningSpi;

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
        TenantContext.clear();
    }

    private TenantResourceProvisioner provisioner() {
        return new TenantResourceProvisioner(systemConfigSpi, modelProviderSpi, routeSpi,
                instanceSpi, completionsProvisioningSpi);
    }

    private SysTenant enterprise() {
        SysTenant tenant = new SysTenant();
        tenant.setId(9L);
        tenant.setName("Test enterprise");
        tenant.setTenantKind(TenantKind.ENTERPRISE);
        tenant.setRootEnterpriseId(9L);
        tenant.setPath("/1/9/");
        tenant.setDepth(1);
        return tenant;
    }

    @Test
    void provisionCreatesEnterpriseOwnedResourcesAndReturnsGroupRouter() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(ENTERPRISE_TEMPLATE);
        ModelProviderVO provider = new ModelProviderVO();
        provider.setId(11L);
        given(modelProviderSpi.createProvider(any())).willReturn(provider);
        ModelRouteVO route = new ModelRouteVO();
        route.setId(22L);
        given(routeSpi.createRoute(any())).willReturn(route);
        given(instanceSpi.createInstance(any())).willAnswer(invocation -> {
            CreateInstanceDTO dto = invocation.getArgument(0);
            InstanceVO instance = new InstanceVO();
            instance.setId(InstanceRole.GROUP_ROUTER.value().equals(dto.getInstanceRole()) ? 33L : 44L);
            return instance;
        });

        Long current = provisioner().provision(enterprise(), "tester");

        assertEquals(33L, current);

        ArgumentCaptor<CreateModelProviderDTO> providerCaptor =
                ArgumentCaptor.forClass(CreateModelProviderDTO.class);
        verify(modelProviderSpi).createProvider(providerCaptor.capture());
        assertEquals(ResourceScope.ENTERPRISE, providerCaptor.getValue().getOwnerScope());
        assertNull(providerCaptor.getValue().getApiKeyId());

        ArgumentCaptor<CreateRouteDTO> routeCaptor =
                ArgumentCaptor.forClass(CreateRouteDTO.class);
        verify(routeSpi).createRoute(routeCaptor.capture());
        assertEquals(11L, routeCaptor.getValue().getProviderId());
        // The first route descriptor becomes the enterprise default route when none is marked explicitly.
        assertTrue(routeCaptor.getValue().getIsDefault());

        ArgumentCaptor<TenantCompletionProvisionDTO> completionCaptor =
                ArgumentCaptor.forClass(TenantCompletionProvisionDTO.class);
        verify(completionsProvisioningSpi).ensureTenantCompletion(completionCaptor.capture());
        assertEquals("Resume Parse", completionCaptor.getValue().getName());
        assertEquals("resume_parse", completionCaptor.getValue().getBusinessType());
        assertEquals(22L, completionCaptor.getValue().getModelRouteId());
        assertEquals("{{input}}", completionCaptor.getValue().getPromptUser());

        ArgumentCaptor<CreateInstanceDTO> instanceCaptor =
                ArgumentCaptor.forClass(CreateInstanceDTO.class);
        verify(instanceSpi, times(2)).createInstance(instanceCaptor.capture());
        List<CreateInstanceDTO> instances = instanceCaptor.getAllValues();
        assertEquals(InstanceRole.GROUP_ROUTER.value(), instances.get(0).getInstanceRole());
        assertEquals(InstanceRole.PROJECT_ROUTER.value(), instances.get(1).getInstanceRole());
        for (CreateInstanceDTO dto : instances) {
            assertEquals(ResourceScope.ENTERPRISE, dto.getOwnerScope());
            assertEquals(22L, dto.getModelRouteId());
        }
    }

    @Test
    void provisionIsIdempotentAndReusesExistingEnterpriseResources() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(ENTERPRISE_TEMPLATE);
        ModelProviderVO provider = new ModelProviderVO();
        provider.setId(11L);
        provider.setName("Enterprise Provider");
        provider.setOwnerScope(ResourceScope.ENTERPRISE);
        provider.setTenantId(9L);
        given(modelProviderSpi.listProviders("Enterprise Provider")).willReturn(List.of(provider));

        ModelRouteVO route = new ModelRouteVO();
        route.setId(22L);
        route.setModelName("enterprise-model");
        route.setOwnerScope(ResourceScope.ENTERPRISE);
        route.setTenantId(9L);
        given(routeSpi.listRoutesByProvider(11L, null)).willReturn(List.of(route));

        InstanceVO group = new InstanceVO();
        group.setId(33L);
        group.setName("Group Router");
        group.setOwnerScope(ResourceScope.ENTERPRISE);
        given(instanceSpi.findByRole(InstanceRole.GROUP_ROUTER.value())).willReturn(group);
        InstanceVO project = new InstanceVO();
        project.setId(44L);
        project.setName("Project Assistant");
        project.setOwnerScope(ResourceScope.ENTERPRISE);
        given(instanceSpi.findByRole(InstanceRole.PROJECT_ROUTER.value())).willReturn(project);

        Long current = provisioner().provision(enterprise(), "tester");

        assertEquals(33L, current);
        verify(modelProviderSpi, never()).createProvider(any());
        verify(routeSpi, never()).createRoute(any());
        verify(instanceSpi, never()).createInstance(any());
    }

    @Test
    void provisionSkipsOrganizationsWithZeroResources() {
        SysTenant organization = new SysTenant();
        organization.setId(10L);
        organization.setTenantKind(TenantKind.ORGANIZATION);
        organization.setRootEnterpriseId(9L);

        Long current = provisioner().provision(organization, "tester");

        assertNull(current);
        verifyNoInteractions(systemConfigSpi, modelProviderSpi, routeSpi,
                instanceSpi, completionsProvisioningSpi);
    }

    @Test
    void provisionSkipsWhenTemplateIsEmpty() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn("");

        Long current = provisioner().provision(enterprise(), "tester");

        assertNull(current);
        verify(modelProviderSpi, never()).createProvider(any());
        verify(instanceSpi, never()).createInstance(any());
    }

    @Test
    void provisionResolvesCompletionRouteFromEnterpriseDefaultRoute() {
        String template = """
                [
                  {"type":"completions","name":"Outreach","businessType":"outreach",
                   "route":"missing-model","promptUser":"{{input}}"}
                ]
                """;
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(template);
        ModelRouteVO defaultRoute = new ModelRouteVO();
        defaultRoute.setId(77L);
        given(routeSpi.getTenantDefaultRoute(9L)).willReturn(defaultRoute);

        provisioner().provision(enterprise(), "tester");

        ArgumentCaptor<TenantCompletionProvisionDTO> captor =
                ArgumentCaptor.forClass(TenantCompletionProvisionDTO.class);
        verify(completionsProvisioningSpi).ensureTenantCompletion(captor.capture());
        assertEquals(77L, captor.getValue().getModelRouteId());
        verify(routeSpi, never()).listAllRoutes(any());
    }

    @Test
    void provisionRestoresPreviousTenantContextAndScope() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn("[]");
        TenantContext.set(2L);
        TenantScope previousScope = TenantScope.tenantOnly(2L, "admin");
        TenantScopeHolder.start(previousScope);

        provisioner().provision(enterprise(), "tester");

        assertEquals(2L, TenantContext.get());
        assertEquals(previousScope, TenantScopeHolder.get());
    }
}
