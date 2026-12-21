package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.dtvo.dto.TenantResourceTemplateItemDTO;
import com.buukle.agent.admin.dtvo.enums.TenantResourceTemplateType;
import com.buukle.agent.common.config.SystemConfigKeys;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.CompletionProtocol;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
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
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Creates an enterprise's default shared resources once when the enterprise is created.
 *
 * <p>Only {@code ENTERPRISE} tenants are provisioned; organizations and the platform tenant
 * receive no resource copies and inherit enterprise resources instead. Every created resource is
 * enterprise-owned ({@code owner_scope = ENTERPRISE}, {@code tenant_id = enterprise root}). No API
 * key is created here; the enterprise administrator fills it in later. MCP/Skill/CLI/Application/
 * Document resources are intentionally not supported by this template.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TenantResourceProvisioner {

    private static final long DEFAULT_MAX_INPUT_TOKENS = 128000L;
    private static final long DEFAULT_MAX_OUTPUT_TOKENS = 4096L;
    private static final int LOOKUP_PAGE = 1;
    private static final int LOOKUP_SIZE = 100;

    private final SystemConfigSpi systemConfigSpi;
    private final ModelProviderSpi modelProviderSpi;
    private final RouteSpi routeSpi;
    private final InstanceSpi instanceSpi;
    private final CompletionsProvisioningSpi completionsProvisioningSpi;

    /**
     * Idempotently provisions the default enterprise resource set from {@code tenant.resource-template}.
     *
     * @return the GROUP_ROUTER instance that should become the enterprise's current instance, or null
     */
    public Long provision(SysTenant tenant, String operator) {
        if (tenant == null || tenant.getId() == null) {
            return null;
        }
        if (!TenantKind.isEnterprise(tenant.getTenantKind())) {
            return null;
        }
        String template = systemConfigSpi.get(SystemConfigKeys.TENANT_RESOURCE_TEMPLATE, "");
        if (!StringUtils.hasText(template)) {
            return null;
        }
        Long enterpriseId = tenant.getRootEnterpriseId() != null
                ? tenant.getRootEnterpriseId() : tenant.getId();
        Long previousTenant = TenantContext.get();
        TenantScope previousScope = TenantScopeHolder.get();
        try {
            TenantContext.set(enterpriseId);
            TenantScopeHolder.start(TenantScope.tenantOnly(
                    enterpriseId, operator, TenantKind.ENTERPRISE, enterpriseId,
                    tenant.getPath(), tenant.getDepth()));
            return initialize(template, enterpriseId);
        } catch (Exception e) {
            log.error("Enterprise resource provisioning failed: tenant={}", enterpriseId, e);
            throw e instanceof BizException biz
                    ? biz
                    : new BizException(CommonErrorCode.PARAM_INVALID,
                            "Enterprise resource template failed: " + e.getMessage());
        } finally {
            restoreContext(previousTenant, previousScope);
        }
    }

    private static void restoreContext(Long previousTenant, TenantScope previousScope) {
        TenantScopeHolder.clear();
        TenantContext.clear();
        if (previousScope != null) {
            TenantScopeHolder.start(previousScope);
        }
        if (previousTenant != null) {
            TenantContext.set(previousTenant);
        }
    }

    private List<TenantResourceTemplateItemDTO> parseTemplate(String template) {
        List<TenantResourceTemplateItemDTO> items = JsonUtils.parse(
                template, new TypeReference<List<TenantResourceTemplateItemDTO>>() {
                });
        if (items == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "tenant.resource-template must be a JSON array");
        }
        return items;
    }

    private Long initialize(String template, Long enterpriseId) {
        List<TenantResourceTemplateItemDTO> items = parseTemplate(template);
        Map<String, Long> providers = new HashMap<>();
        Map<String, Long> routes = new HashMap<>();
        String defaultRouteName = resolveDefaultRouteName(items);

        for (TenantResourceTemplateItemDTO item : items) {
            if (item.getType() == TenantResourceTemplateType.MODEL_PROVIDER) {
                ensureProvider(item, providers, enterpriseId);
            }
        }
        for (TenantResourceTemplateItemDTO item : items) {
            if (item.getType() == TenantResourceTemplateType.MODEL_ROUTE) {
                ensureRoute(item, providers, routes, enterpriseId, defaultRouteName);
            }
        }
        for (TenantResourceTemplateItemDTO item : items) {
            if (item.getType() == TenantResourceTemplateType.COMPLETIONS) {
                ensureCompletion(item, routes, enterpriseId);
            }
        }
        Long currentInstanceId = null;
        for (TenantResourceTemplateItemDTO item : items) {
            if (item.getType() == TenantResourceTemplateType.INSTANCE) {
                Long instanceId = ensureInstance(item, routes, enterpriseId);
                if (instanceId != null && currentInstanceId == null
                        && InstanceRole.GROUP_ROUTER.value().equalsIgnoreCase(instanceRole(item))) {
                    currentInstanceId = instanceId;
                }
            }
        }
        if (currentInstanceId == null) {
            InstanceVO existing = instanceSpi.findByRole(InstanceRole.GROUP_ROUTER.value());
            if (existing != null) {
                currentInstanceId = existing.getId();
            }
        }
        return currentInstanceId;
    }

    /** The first explicitly default route wins; otherwise the first route descriptor is the default. */
    private static String resolveDefaultRouteName(List<TenantResourceTemplateItemDTO> items) {
        String first = null;
        for (TenantResourceTemplateItemDTO item : items) {
            if (item.getType() != TenantResourceTemplateType.MODEL_ROUTE
                    || !StringUtils.hasText(item.getModelName())) {
                continue;
            }
            if (first == null) {
                first = item.getModelName();
            }
            if (Boolean.TRUE.equals(item.getIsDefault())) {
                return item.getModelName();
            }
        }
        return first;
    }

    private void ensureProvider(TenantResourceTemplateItemDTO item, Map<String, Long> providers,
                                Long enterpriseId) {
        String name = item.getName();
        if (!StringUtils.hasText(name)) {
            return;
        }
        Long existing = findEnterpriseProvider(name, enterpriseId);
        if (existing != null) {
            providers.put(name, existing);
            return;
        }
        CreateModelProviderDTO dto = new CreateModelProviderDTO();
        dto.setName(name);
        dto.setBaseUrl(item.getBaseUrl());
        dto.setConfig(item.getConfig());
        dto.setOwnerScope(ResourceScope.ENTERPRISE);
        ModelProviderVO provider = modelProviderSpi.createProvider(dto);
        if (provider != null) {
            providers.put(name, provider.getId());
        }
    }

    private Long findEnterpriseProvider(String name, Long enterpriseId) {
        List<ModelProviderVO> existing = modelProviderSpi.listProviders(name);
        if (existing == null) {
            return null;
        }
        return existing.stream()
                .filter(provider -> name.equals(provider.getName()))
                .filter(provider -> isEnterpriseResource(
                        provider.getOwnerScope(), provider.getTenantId(), enterpriseId))
                .map(ModelProviderVO::getId)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);
    }

    private void ensureRoute(TenantResourceTemplateItemDTO item, Map<String, Long> providers,
                             Map<String, Long> routes, Long enterpriseId, String defaultRouteName) {
        Long providerId = providers.get(item.getProvider());
        String modelName = item.getModelName();
        if (providerId == null || !StringUtils.hasText(modelName)) {
            return;
        }
        Long existing = findEnterpriseRoute(providerId, modelName, enterpriseId);
        if (existing != null) {
            routes.put(modelName, existing);
            return;
        }
        boolean isDefault = Boolean.TRUE.equals(item.getIsDefault())
                || modelName.equals(defaultRouteName);
        CreateRouteDTO dto = new CreateRouteDTO();
        dto.setProviderId(providerId);
        dto.setModelName(modelName);
        dto.setMaxInputTokens(item.getMaxInputTokens() == null
                ? DEFAULT_MAX_INPUT_TOKENS : item.getMaxInputTokens());
        dto.setMaxOutputTokens(item.getMaxOutputTokens() == null
                ? DEFAULT_MAX_OUTPUT_TOKENS : item.getMaxOutputTokens());
        dto.setIsDefault(isDefault);
        dto.setSupportsAttachment(Boolean.TRUE.equals(item.getSupportsAttachment()));
        dto.setCompany(item.getCompany());
        dto.setCompletionProtocol(CompletionProtocol.IMPLICIT_TEXT.name());
        ModelRouteVO route = routeSpi.createRoute(dto);
        if (route != null) {
            routes.put(modelName, route.getId());
        }
    }

    private Long findEnterpriseRoute(Long providerId, String modelName, Long enterpriseId) {
        List<ModelRouteVO> existing = routeSpi.listRoutesByProvider(providerId, null);
        if (existing == null) {
            return null;
        }
        return existing.stream()
                .filter(route -> modelName.equals(route.getModelName()))
                .filter(route -> isEnterpriseResource(
                        route.getOwnerScope(), route.getTenantId(), enterpriseId))
                .map(ModelRouteVO::getId)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);
    }

    private void ensureCompletion(TenantResourceTemplateItemDTO item, Map<String, Long> routes,
                                  Long enterpriseId) {
        if (!StringUtils.hasText(item.getName())) {
            return;
        }
        TenantCompletionProvisionDTO dto = new TenantCompletionProvisionDTO();
        dto.setName(item.getName());
        dto.setDescription(item.getDescription());
        dto.setBusinessType(item.getBusinessType());
        dto.setModelRouteId(resolveCompletionRouteId(item.getRoute(), routes, enterpriseId));
        dto.setConfig(item.getConfig());
        dto.setInputSchema(item.getInputSchema());
        dto.setOutputSchema(item.getOutputSchema());
        dto.setPromptSystem(item.getPromptSystem());
        dto.setPromptUser(item.getPromptUser());
        dto.setRemark(item.getRemark());
        completionsProvisioningSpi.ensureTenantCompletion(dto);
    }

    private Long resolveCompletionRouteId(String routeName, Map<String, Long> routes,
                                          Long enterpriseId) {
        if (StringUtils.hasText(routeName) && routes != null) {
            Long mapped = routes.get(routeName);
            if (mapped != null) {
                return mapped;
            }
        }
        ModelRouteVO defaultRoute = routeSpi.getTenantDefaultRoute(enterpriseId);
        if (defaultRoute != null) {
            return defaultRoute.getId();
        }
        ModelRouteVO fallback = routeSpi.getDefaultRoute();
        return fallback == null ? null : fallback.getId();
    }

    private Long ensureInstance(TenantResourceTemplateItemDTO item, Map<String, Long> routes,
                                Long enterpriseId) {
        String name = item.getName();
        if (!StringUtils.hasText(name)) {
            return null;
        }
        String role = InstanceRole.normalize(instanceRole(item));
        Long existing = findEnterpriseInstance(name, role, enterpriseId);
        if (existing != null) {
            return existing;
        }
        return createInstance(item, name, role, routes, enterpriseId);
    }

    private Long findEnterpriseInstance(String name, String role, Long enterpriseId) {
        if (InstanceRole.GROUP_ROUTER.value().equals(role)
                || InstanceRole.PROJECT_ROUTER.value().equals(role)) {
            // Each enterprise has at most one GROUP_ROUTER and one PROJECT_ROUTER; reuse even if renamed.
            InstanceVO current = instanceSpi.findByRole(role);
            if (current != null) {
                return current.getId();
            }
        }
        var page = instanceSpi.pageInstances(
                LOOKUP_PAGE, LOOKUP_SIZE, name, null, null, role, ResourceScope.ENTERPRISE);
        if (page == null || page.getRecords() == null) {
            return null;
        }
        return page.getRecords().stream()
                .filter(instance -> name.equals(instance.getName()))
                .filter(instance -> isEnterpriseResource(
                        instance.getOwnerScope(), instance.getTenantId(), enterpriseId))
                .map(InstanceVO::getId)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);
    }

    private Long createInstance(TenantResourceTemplateItemDTO item, String name, String role,
                                Map<String, Long> routes, Long enterpriseId) {
        CreateInstanceDTO dto = new CreateInstanceDTO();
        dto.setName(name);
        dto.setDescription(item.getDescription());
        dto.setSystemPrompt(item.getSystemPrompt());
        dto.setBusinessType(item.getBusinessType());
        dto.setInstanceRole(role);
        dto.setOwnerScope(ResourceScope.ENTERPRISE);
        dto.setCompletionProtocol(CompletionProtocol.IMPLICIT_TEXT.name());
        dto.setAllowConsoleSession(Boolean.TRUE.equals(item.getAllowConsoleSession()));
        dto.setAllowWidgetSession(Boolean.TRUE.equals(item.getAllowWidgetSession()));
        Long routeId = routes == null ? null : routes.get(item.getRoute());
        if (routeId == null && routes != null && !routes.isEmpty()) {
            routeId = routes.values().iterator().next();
        }
        if (routeId == null) {
            ModelRouteVO defaultRoute = routeSpi.getTenantDefaultRoute(enterpriseId);
            routeId = defaultRoute == null ? null : defaultRoute.getId();
        }
        dto.setModelRouteId(routeId);
        InstanceVO instance = instanceSpi.createInstance(dto);
        return instance == null ? null : instance.getId();
    }

    private static boolean isEnterpriseResource(String ownerScope, Long tenantId, Long enterpriseId) {
        if (!ResourceScope.ENTERPRISE.equals(ResourceScope.normalize(ownerScope))) {
            return false;
        }
        return tenantId == null || enterpriseId.equals(tenantId);
    }

    private static String instanceRole(TenantResourceTemplateItemDTO item) {
        return StringUtils.hasText(item.getInstanceRole())
                ? item.getInstanceRole() : InstanceRole.GROUP_ROUTER.value();
    }
}
