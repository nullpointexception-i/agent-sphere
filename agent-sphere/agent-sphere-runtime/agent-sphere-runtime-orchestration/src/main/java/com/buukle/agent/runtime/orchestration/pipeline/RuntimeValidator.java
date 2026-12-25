package com.buukle.agent.runtime.orchestration.pipeline;

import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.model.dtvo.vo.ModelProviderVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.ModelProviderSpi;
import com.buukle.agent.model.spi.RouteSpi;
import com.buukle.agent.runtime.orchestration.exception.OrchestrationErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.ThreadLocalRandom;

@Component
@RequiredArgsConstructor
@Slf4j
public class RuntimeValidator {

    private final SessionSpi sessionSpi;
    private final InstanceSpi instanceSpi;
    private final RouteSpi routeSpi;
    private final ModelProviderSpi providerSpi;

    private static ModelRouteVO weightedSelect(List<ModelRouteVO> routes) {
        int totalWeight = routes.stream().mapToInt(r -> r.getWeight() != null ? r.getWeight() : 100).sum();
        if (totalWeight <= 0) return routes.get(0);
        int roll = ThreadLocalRandom.current().nextInt(totalWeight);
        int cumulative = 0;
        for (ModelRouteVO r : routes) {
            cumulative += r.getWeight() != null ? r.getWeight() : 100;
            if (roll < cumulative) return r;
        }
        return routes.get(routes.size() - 1);
    }

    public ValidationResult validate(Long sessionId, Long overrideRouteId) {
        SessionVO session = sessionSpi.getSession(sessionId);
        if (session == null) {
            throw new BizException(OrchestrationErrorCode.SESSION_NOT_FOUND);
        }

        InstanceVO agentInstance;
        if (session.getAgentInstanceId() != null) {
            agentInstance = instanceSpi.getInstanceShared(session.getAgentInstanceId());
        } else {
            agentInstance = null;
        }
        if (agentInstance == null) {
            throw new BizException(OrchestrationErrorCode.INSTANCE_NOT_FOUND);
        }

        ModelRouteVO primaryRoute = resolvePrimaryRoute(agentInstance, overrideRouteId);
        if (primaryRoute == null) {
            throw new BizException(OrchestrationErrorCode.MODEL_ROUTE_NOT_FOUND);
        }
        if (primaryRoute.getApiKeyConfigured() != null && !primaryRoute.getApiKeyConfigured()) {
            ModelProviderVO provider = getProviderShared(primaryRoute.getProviderId(), agentInstance, primaryRoute);
            String name = provider != null ? provider.getName() : String.valueOf(primaryRoute.getProviderId());
            throw new BizException(OrchestrationErrorCode.MODEL_ROUTE_NO_API_KEY,
                    "Provider [" + name + "] has no API key configured");
        }

        ModelRouteFullVO modelRoute = toFull(primaryRoute, agentInstance);
        if (modelRoute.getBaseUrl() == null || modelRoute.getBaseUrl().isBlank()) {
            throw new BizException(OrchestrationErrorCode.MODEL_ROUTE_NOT_READY,
                    "Provider baseUrl is missing for route " + primaryRoute.getId());
        }
        if (modelRoute.getApiKeyId() == null
                && Boolean.TRUE.equals(primaryRoute.getApiKeyConfigured())) {
            throw new BizException(OrchestrationErrorCode.MODEL_ROUTE_NO_API_KEY,
                    "Provider has no active API key for route " + primaryRoute.getId());
        }

        // Load fallback routes if defined
        List<ModelRouteFullVO> fallbackRoutes = new ArrayList<>();
        if (primaryRoute.getFallbackIds() != null && !primaryRoute.getFallbackIds().isBlank()) {
            for (String idStr : primaryRoute.getFallbackIds().split(",")) {
                try {
                    Long fbId = Long.parseLong(idStr.trim());
                    ModelRouteVO fbRoute = loadRuntimeRoute(fbId, agentInstance);
                    if (fbRoute != null && (fbRoute.getApiKeyConfigured() == null || fbRoute.getApiKeyConfigured())) {
                        fallbackRoutes.add(toFull(fbRoute, agentInstance));
                    }
                } catch (Exception e) {
                    // skip invalid fallback id
                }
            }
        }

        return ValidationResult.builder()
                .session(session)
                .agentInstance(agentInstance)
                .modelRoute(modelRoute)
                .fallbackRoutes(fallbackRoutes)
                .build();
    }

    private ModelRouteVO resolvePrimaryRoute(InstanceVO agentInstance, Long overrideRouteId) {
        return withSharedTenant(() -> {
            // User-specified override takes priority
            if (overrideRouteId != null) {
                ModelRouteVO route = loadRuntimeRoute(overrideRouteId, agentInstance);
                if (route != null) return route;
                // The route pinned on the run was deleted/disabled: fall back to the instance's current config so the run does not get stuck
                log.warn("Pinned model route {} no longer exists; falling back to instance route", overrideRouteId);
            }
            // If instance has a specific modelRouteId, use it directly
            if (agentInstance.getModelRouteId() != null) {
                return loadRuntimeRoute(agentInstance.getModelRouteId(), agentInstance);
            }
            // No specific route assigned — pick one by weight from all routes
            List<ModelRouteVO> allRoutes = routeSpi.listRoutesByProvider(null, null);
            if (allRoutes.isEmpty()) return null;
            return weightedSelect(allRoutes);
        });
    }

    /** Loads a route for runtime and restricts personal routes to the session instance owner/tenant. */
    private ModelRouteVO loadRuntimeRoute(Long routeId, InstanceVO agentInstance) {
        if (routeId == null) {
            return null;
        }
        ModelRouteVO route = routeSpi.getRouteForRuntime(routeId);
        if (route == null) {
            return null;
        }
        if (ResourceScope.USER.equalsIgnoreCase(route.getOwnerScope())
                && (!Objects.equals(route.getTenantId(), agentInstance.getTenantId())
                || !Objects.equals(route.getCreatedBy(), agentInstance.getCreatedBy()))) {
            throw new BizException(OrchestrationErrorCode.MODEL_ROUTE_NOT_FOUND);
        }
        return route;
    }

    private ModelProviderVO getProviderShared(Long providerId, InstanceVO agentInstance, ModelRouteVO route) {
        return withSharedTenant(() -> {
            ModelProviderVO provider = providerSpi.getProviderForRuntime(providerId);
            if (provider != null && ResourceScope.USER.equalsIgnoreCase(provider.getOwnerScope())) {
                String expectedOwner = ResourceScope.USER.equalsIgnoreCase(route.getOwnerScope())
                        ? route.getCreatedBy() : agentInstance.getCreatedBy();
                if (!Objects.equals(provider.getTenantId(), agentInstance.getTenantId())
                        || !Objects.equals(provider.getCreatedBy(), expectedOwner)) {
                    return null;
                }
            }
            return provider;
        });
    }

    /** Tenant-owned resources may be created by another admin/system user. */
    private <T> T withSharedTenant(java.util.function.Supplier<T> supplier) {
        com.buukle.agent.common.context.TenantScope previous =
                com.buukle.agent.common.context.TenantScopeHolder.get();
        try {
            com.buukle.agent.common.context.TenantScopeHolder.clear();
            return supplier.get();
        } finally {
            if (previous == null) {
                com.buukle.agent.common.context.TenantScopeHolder.clear();
            } else {
                com.buukle.agent.common.context.TenantScopeHolder.start(previous);
            }
        }
    }

    private ModelRouteFullVO toFull(ModelRouteVO route, InstanceVO agentInstance) {
        ModelRouteFullVO full = new ModelRouteFullVO();
        full.setOwnerScope(route.getOwnerScope());
        full.setTenantId(route.getTenantId());
        full.setCreatedBy(route.getCreatedBy());
        full.setId(route.getId());
        full.setProviderId(route.getProviderId());
        full.setModelName(route.getModelName());
        full.setWeight(route.getWeight());
        full.setFallbackIds(route.getFallbackIds());
        full.setStatus(route.getStatus());
        full.setCreatedAt(route.getCreatedAt());
        full.setCompany(route.getCompany());
        full.setSupportsAttachment(route.getSupportsAttachment());
        full.setCompletionProtocol(route.getCompletionProtocol());
        full.setReasoningSupported(route.getReasoningSupported());
        full.setReasoningMode(route.getReasoningMode());
        full.setReasoningLevels(route.getReasoningLevels());
        full.setReasoningAnswerReserveRatio(route.getReasoningAnswerReserveRatio());
        // Must be copied: CompactionService uses max_input_tokens for the compaction threshold; omitting it falls back to 1M → never compacts
        full.setMaxInputTokens(route.getMaxInputTokens());
        full.setMaxOutputTokens(route.getMaxOutputTokens());

        if (route.getProviderId() != null) {
            try {
                ModelProviderVO provider = getProviderShared(route.getProviderId(), agentInstance, route);
                if (provider != null) {
                    full.setProviderName(provider.getName());
                    full.setBaseUrl(provider.getBaseUrl());
                    full.setApiKeyId(provider.getApiKeyId());
                    full.setConfig(provider.getConfig());
                }
            } catch (Exception e) {
                // provider resolve is best-effort
            }
        }
        return full;
    }
}
