package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.common.config.SystemConfigKeys;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.OwnerScope;
import com.buukle.agent.common.context.TenantContext;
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
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Tenant provisioning must create tenant-owned resources without an API key. */
@ExtendWith(MockitoExtension.class)
class TenantResourceProvisionerTest {

    private static final String TEMPLATE = """
            [
              {"type":"model_provider","name":"Tenant Provider","baseUrl":"https://api.example.com"},
              {"type":"model_route","provider":"Tenant Provider","modelName":"tenant-model","company":"deepseek"},
              {"type":"instance","name":"Tenant Router","instanceRole":"GROUP_ROUTER","route":"tenant-model"}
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

    private SysTenant tenant() {
        SysTenant tenant = new SysTenant();
        tenant.setId(9L);
        tenant.setName("Test tenant");
        return tenant;
    }

    @Test
    void provisionCreatesTenantOwnedResourcesAndReturnsCurrentInstance() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(TEMPLATE);
        ModelProviderVO provider = new ModelProviderVO();
        provider.setId(11L);
        given(modelProviderSpi.createProvider(any())).willReturn(provider);
        ModelRouteVO route = new ModelRouteVO();
        route.setId(22L);
        given(routeSpi.createRoute(any())).willReturn(route);
        InstanceVO instance = new InstanceVO();
        instance.setId(33L);
        given(instanceSpi.createInstance(any())).willReturn(instance);

        Long current = provisioner().provision(tenant(), "tester");

        assertEquals(33L, current);

        ArgumentCaptor<CreateModelProviderDTO> providerCaptor =
                ArgumentCaptor.forClass(CreateModelProviderDTO.class);
        verify(modelProviderSpi).createProvider(providerCaptor.capture());
        assertEquals(OwnerScope.ENTERPRISE, providerCaptor.getValue().getOwnerScope());
        assertNull(providerCaptor.getValue().getApiKeyId());

        ArgumentCaptor<CreateRouteDTO> routeCaptor =
                ArgumentCaptor.forClass(CreateRouteDTO.class);
        verify(routeSpi).createRoute(routeCaptor.capture());
        assertEquals(11L, routeCaptor.getValue().getProviderId());
        assertFalse(routeCaptor.getValue().getIsDefault());

        ArgumentCaptor<CreateInstanceDTO> instanceCaptor =
                ArgumentCaptor.forClass(CreateInstanceDTO.class);
        verify(instanceSpi).createInstance(instanceCaptor.capture());
        assertEquals(OwnerScope.ENTERPRISE, instanceCaptor.getValue().getOwnerScope());
        assertEquals(InstanceRole.GROUP_ROUTER.value(),
                instanceCaptor.getValue().getInstanceRole());
        assertEquals(22L, instanceCaptor.getValue().getModelRouteId());
    }

    @Test
    void ensureReusesExistingTenantOwnedResources() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(TEMPLATE);

        ModelProviderVO provider = new ModelProviderVO();
        provider.setId(11L);
        provider.setName("Tenant Provider");
        provider.setOwnerScope(OwnerScope.ENTERPRISE);
        given(modelProviderSpi.listProviders("Tenant Provider")).willReturn(List.of(provider));

        ModelRouteVO route = new ModelRouteVO();
        route.setId(22L);
        route.setModelName("tenant-model");
        given(routeSpi.listRoutesByProvider(11L, null)).willReturn(List.of(route));

        InstanceVO instance = new InstanceVO();
        instance.setId(33L);
        instance.setName("Tenant Router");
        Page<InstanceVO> page = new Page<>();
        page.setRecords(List.of(instance));
        given(instanceSpi.pageInstances(
                1, 100, "Tenant Router", null, null, "GROUP_ROUTER", OwnerScope.ENTERPRISE))
                .willReturn(page);

        Long current = provisioner().ensure(tenant(), "tester");

        assertEquals(33L, current);
        verify(modelProviderSpi, never()).createProvider(any());
        verify(routeSpi, never()).createRoute(any());
        verify(instanceSpi, never()).createInstance(any());
    }

    @Test
    void provisionSkipsWhenTemplateIsEmpty() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn("");

        Long current = provisioner().provision(tenant(), "tester");

        assertNull(current);
        verify(modelProviderSpi, never()).createProvider(any());
        verify(instanceSpi, never()).createInstance(any());
    }

    @Test
    void provisionCreatesDefaultCompletionWithTemplateFieldsAndRoute() {
        String template = """
                [
                  {"type":"model_provider","name":"Tenant Provider","baseUrl":"https://api.example.com"},
                  {"type":"model_route","provider":"Tenant Provider","modelName":"tenant-model","company":"deepseek"},
                  {"type":"completions","name":"Default completion","description":"desc",
                   "businessType":"resume_parse","route":"tenant-model","config":"{\\"temperature\\":0.1}",
                   "inputSchema":"{}","outputSchema":"{}","promptSystem":"system","promptUser":"{{input}}","remark":"default"}
                ]
                """;
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(template);
        ModelProviderVO provider = new ModelProviderVO();
        provider.setId(11L);
        given(modelProviderSpi.createProvider(any())).willReturn(provider);
        ModelRouteVO route = new ModelRouteVO();
        route.setId(22L);
        given(routeSpi.createRoute(any())).willReturn(route);

        provisioner().ensure(tenant(), "tester");

        ArgumentCaptor<TenantCompletionProvisionDTO> captor =
                ArgumentCaptor.forClass(TenantCompletionProvisionDTO.class);
        verify(completionsProvisioningSpi).ensureTenantCompletion(captor.capture());
        TenantCompletionProvisionDTO dto = captor.getValue();
        assertEquals("Default completion", dto.getName());
        assertEquals("resume_parse", dto.getBusinessType());
        assertEquals(22L, dto.getModelRouteId());
        assertEquals("{{input}}", dto.getPromptUser());
        assertEquals("{\"temperature\":0.1}", dto.getConfig());
    }

    @Test
    void ensureCompletionsOnlyHandlesCompletionsWithInheritedRouteLookup() {
        String template = """
                [
                  {"type":"model_provider","name":"Tenant Provider","baseUrl":"https://api.example.com"},
                  {"type":"model_route","provider":"Tenant Provider","modelName":"tenant-model","company":"deepseek"},
                  {"type":"instance","name":"Tenant Router","instanceRole":"GROUP_ROUTER","route":"tenant-model"},
                  {"type":"completions","name":"Org completion","businessType":"outreach","route":"shared-model","promptUser":"{{input}}"}
                ]
                """;
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn(template);
        ModelRouteVO inherited = new ModelRouteVO();
        inherited.setId(55L);
        inherited.setModelName("shared-model");
        given(routeSpi.listAllRoutes("shared-model")).willReturn(List.of(inherited));

        provisioner().ensureCompletions(tenant(), "tester");

        ArgumentCaptor<TenantCompletionProvisionDTO> captor =
                ArgumentCaptor.forClass(TenantCompletionProvisionDTO.class);
        verify(completionsProvisioningSpi).ensureTenantCompletion(captor.capture());
        assertEquals(55L, captor.getValue().getModelRouteId());
        verify(modelProviderSpi, never()).createProvider(any());
        verify(routeSpi, never()).createRoute(any());
        verify(instanceSpi, never()).createInstance(any());
    }

    @Test
    void provisionRestoresPreviousTenantContext() {
        given(systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, ""))
                .willReturn("");
        TenantContext.set(2L);

        provisioner().provision(tenant(), "tester");

        assertEquals(2L, TenantContext.get());
        assertNull(TenantScopeHolder.get());
    }
}
