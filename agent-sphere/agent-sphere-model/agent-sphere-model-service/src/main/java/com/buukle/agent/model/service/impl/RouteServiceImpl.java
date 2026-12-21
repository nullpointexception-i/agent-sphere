package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.constant.OwnerScope;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.dtvo.dto.CreateRouteDTO;
import com.buukle.agent.model.dtvo.enums.ModelProviderEnum;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.exception.ModelErrorCode;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.repository.RouteMapper;
import com.buukle.agent.model.service.RouteService;
import com.buukle.agent.model.service.converter.RouteConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Supplier;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RouteServiceImpl extends ServiceImpl<RouteMapper, AgentModelRoute> implements RouteService {
    private final RouteConverter routeConverter;
    private final ModelProviderMapper modelProviderMapper;
    private final ApiKeyMapper apiKeyMapper;

    @Override
    @Transactional
    public ModelRouteVO createRoute(CreateRouteDTO dto) {
        AgentModelProvider provider = requireSelectableProvider(dto.getProviderId());
        validateFallbacks(null, dto);
        String ownerScope = provider == null || provider.getOwnerScope() == null
                ? OwnerScope.USER : ResourceScope.normalize(provider.getOwnerScope());
        assertCanManageSharedResource(ownerScope, provider == null ? null : provider.getTenantId());
        if (Boolean.TRUE.equals(dto.getIsDefault())) {
            if (OwnerScope.isTenant(ownerScope) && provider != null) {
                baseMapper.clearTenantDefault(provider.getTenantId());
            } else {
                baseMapper.clearUserDefault(currentOwner());
            }
        }
        AgentModelRoute route = routeConverter.toDO(dto);
        route.setOwnerScope(ownerScope);
        if (provider != null) {
            route.setTenantId(provider.getTenantId());
        }
        if (route.getIsDefault() == null) {
            route.setIsDefault(false);
        }
        save(route);
        ModelRouteVO vo = routeConverter.toVO(route);
        enrichFallbackNames(vo);
        enrichApiKeyConfigured(vo);
        return vo;
    }

    @Override
    public ModelRouteVO getRoute(Long id) {
        AgentModelRoute route = loadRouteForRead(id);
        if (route == null || !providerSelectable(route.getProviderId(),
                OwnerScope.isTenant(route.getOwnerScope()))) {
            throw new BizException(ModelErrorCode.ROUTE_NOT_FOUND);
        }
        ModelRouteVO vo = routeConverter.toVO(route);
        enrichFallbackNames(vo);
        enrichApiKeyConfigured(vo);
        enrichProviderName(vo);
        return vo;
    }

    @Override
    @Transactional
    public ModelRouteVO setDefault(Long id) {
        AgentModelRoute route = loadRouteForRead(id);
        if (route == null || !providerSelectable(route.getProviderId())) {
            throw new BizException(ModelErrorCode.ROUTE_NOT_FOUND);
        }
        assertCanManageSharedResource(route.getOwnerScope(), route.getTenantId());
        if (OwnerScope.isTenant(route.getOwnerScope())) {
            baseMapper.clearTenantDefault(route.getTenantId());
        } else {
            baseMapper.clearUserDefault(
                    route.getCreatedBy() == null ? currentOwner() : route.getCreatedBy());
        }
        lambdaUpdate()
                .eq(AgentModelRoute::getId, id)
                .set(AgentModelRoute::getIsDefault, true)
                .update();
        return getRoute(id);
    }

    @Override
    public ModelRouteVO getDefaultRoute() {
        AgentModelRoute route = baseMapper.selectDefault(currentOwner());
        if (route != null && providerSelectable(route.getProviderId())) {
            ModelRouteVO vo = routeConverter.toVO(route);
            enrichFallbackNames(vo);
            enrichApiKeyConfigured(vo);
            enrichProviderName(vo);
            return vo;
        }
        return resolveSharedDefaultRoute();
    }

    private ModelRouteVO resolveSharedDefaultRoute() {
        TenantScope current = TenantScopeHolder.currentOrFallback();
        TenantScope previous = TenantScopeHolder.get();
        try {
            TenantScope widened = ResourceScopeContext.widenForSharedRead(current);
            if (widened != null) {
                TenantScopeHolder.start(widened);
            }
            List<Long> owners = ResourceScopeContext.inheritedOwnerOrder();
            if (owners.isEmpty()) {
                Long currentTenantId = TenantScopeHolder.currentTenantId();
                owners = currentTenantId == null ? List.of() : List.of(currentTenantId);
            }
            if (owners.isEmpty()) {
                return null;
            }
            List<AgentModelRoute> candidates = baseMapper.selectList(
                    com.baomidou.mybatisplus.core.toolkit.Wrappers.<AgentModelRoute>lambdaQuery()
                            .in(AgentModelRoute::getTenantId, owners)
                            .in(AgentModelRoute::getOwnerScope, ResourceScope.sharedScopes())
                            .eq(AgentModelRoute::getIsDefault, true));
            Map<Long, Integer> priority = new HashMap<>();
            for (int i = 0; i < owners.size(); i++) {
                priority.put(owners.get(i), i);
            }
            return candidates.stream()
                    .sorted(Comparator
                            .comparingInt((AgentModelRoute r) -> priority.getOrDefault(
                                    r.getTenantId(), Integer.MAX_VALUE))
                            .thenComparing(AgentModelRoute::getId,
                                    Comparator.nullsLast(Comparator.reverseOrder())))
                    .filter(r -> providerSelectable(r.getProviderId()))
                    .map(this::toSelectableVO)
                    .filter(java.util.Objects::nonNull)
                    .findFirst()
                    .orElse(null);
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    @Override
    public ModelRouteVO getUserDefaultRoute(String username) {
        if (username == null || username.isBlank()) {
            return null;
        }
        return toSelectableVO(baseMapper.selectUserDefault(username));
    }

    @Override
    public ModelRouteVO getTenantDefaultRoute(Long tenantId) {
        if (tenantId == null) {
            return null;
        }
        return toSelectableVO(baseMapper.selectTenantDefault(tenantId));
    }

    /**
     * Reads a route for display/runtime use. Tenant-owned routes may have been created by a system
     * or another admin user, so a normal self-only read misses them; user-owned routes still require
     * the caller to be the creator.
     */
    private AgentModelRoute loadRouteForRead(Long id) {
        AgentModelRoute route = getById(id);
        if (route != null) {
            return route;
        }
        AgentModelRoute shared = withSharedRead(() -> getById(id));
        if (shared == null) {
            return null;
        }
        if (OwnerScope.isTenant(shared.getOwnerScope())) {
            return shared;
        }
        String current = TenantScopeHolder.currentUsername();
        return current != null && current.equals(shared.getCreatedBy()) ? shared : null;
    }

    private ModelRouteVO toSelectableVO(AgentModelRoute route) {
        if (route == null || !providerSelectable(route.getProviderId(),
                OwnerScope.isTenant(route.getOwnerScope()))) {
            return null;
        }
        ModelRouteVO vo = routeConverter.toVO(route);
        enrichFallbackNames(vo);
        enrichApiKeyConfigured(vo);
        enrichProviderName(vo);
        return vo;
    }

    @Override
    @Transactional
    public ModelRouteVO updateRoute(Long id, CreateRouteDTO dto) {
        requireSelectableProvider(dto.getProviderId());
        validateFallbacks(id, dto);
        AgentModelRoute existing = loadRouteForRead(id);
        if (existing == null) {
            throw new BizException(ModelErrorCode.ROUTE_NOT_FOUND);
        }
        assertCanManageSharedResource(existing.getOwnerScope(), existing.getTenantId());
        if (Boolean.TRUE.equals(dto.getIsDefault())) {
            if (OwnerScope.isTenant(existing.getOwnerScope())) {
                baseMapper.clearTenantDefault(existing.getTenantId());
            } else {
                baseMapper.clearUserDefault(existing.getCreatedBy() == null
                        ? currentOwner() : existing.getCreatedBy());
            }
        }
        AgentModelRoute route = routeConverter.toDO(dto);
        route.setId(id);
        route.setOwnerScope(existing.getOwnerScope());
        route.setTenantId(existing.getTenantId());
        updateById(route);
        // Reasoning-strength overrides are three-state: null = inherit from provider/global. updateById ignores
        // null, so explicitly overwrite these four fields from the whole DTO to restore inheritance for the route.
        lambdaUpdate()
                .eq(AgentModelRoute::getId, id)
                .set(AgentModelRoute::getReasoningSupported, dto.getReasoningSupported())
                .set(AgentModelRoute::getReasoningMode, dto.getReasoningMode())
                .set(AgentModelRoute::getReasoningLevels, dto.getReasoningLevels())
                .set(AgentModelRoute::getReasoningAnswerReserveRatio, dto.getReasoningAnswerReserveRatio())
                .update();
        ModelRouteVO vo = routeConverter.toVO(route);
        enrichFallbackNames(vo);
        enrichApiKeyConfigured(vo);
        enrichProviderName(vo);
        return vo;
    }

    @Override
    public void deleteRoute(Long id) {
        AgentModelRoute existing = loadRouteForRead(id);
        if (existing == null) {
            throw new BizException(ModelErrorCode.ROUTE_NOT_FOUND);
        }
        assertCanManageSharedResource(existing.getOwnerScope(), existing.getTenantId());
        removeById(id);
    }

    @Override
    public List<ModelRouteVO> listRoutesByProvider(Long providerId, String keyword) {
        if (!providerExists(providerId)) {
            return List.of();
        }
        AgentModelProvider provider = findProviderVisible(providerId);
        boolean sharedProvider = provider != null && OwnerScope.isTenant(provider.getOwnerScope());
        List<AgentModelRoute> routes = sharedProvider
                ? withSharedRead(() -> lambdaQuery()
                        .eq(AgentModelRoute::getProviderId, providerId)
                        .like(keyword != null && !keyword.isBlank(),
                                AgentModelRoute::getModelName, keyword)
                        .orderByDesc(AgentModelRoute::getCreatedAt)
                        .list())
                : lambdaQuery()
                        .eq(AgentModelRoute::getProviderId, providerId)
                        .like(keyword != null && !keyword.isBlank(),
                                AgentModelRoute::getModelName, keyword)
                        .orderByDesc(AgentModelRoute::getCreatedAt)
                        .list();
        List<ModelRouteVO> vos = routes.stream().map(routeConverter::toVO).toList();
        enrichFallbackNames(vos);
        enrichApiKeyConfigured(vos);
        enrichProviderName(vos);
        return vos;
    }

    @Override
    public List<ModelRouteVO> listAllRoutes(String keyword) {
        TenantScope current = TenantScopeHolder.currentOrFallback();
        TenantScope previous = TenantScopeHolder.get();
        List<AgentModelRoute> routes = new java.util.ArrayList<>();
        try {
            routes.addAll(lambdaQuery()
                    .eq(AgentModelRoute::getOwnerScope, OwnerScope.USER)
                    .like(keyword != null && !keyword.isBlank(),
                            AgentModelRoute::getModelName, keyword)
                    .orderByDesc(AgentModelRoute::getCreatedAt)
                    .list());
            TenantScope widened = ResourceScopeContext.widenForSharedRead(current);
            if (widened != null) {
                TenantScopeHolder.start(widened);
            }
            routes.addAll(lambdaQuery()
                    .in(AgentModelRoute::getOwnerScope, ResourceScope.sharedScopes())
                    .like(keyword != null && !keyword.isBlank(),
                            AgentModelRoute::getModelName, keyword)
                    .orderByDesc(AgentModelRoute::getCreatedAt)
                    .list());
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
        Map<Long, AgentModelRoute> deduped = new java.util.LinkedHashMap<>();
        for (AgentModelRoute route : routes) {
            if (route != null && route.getId() != null) {
                deduped.putIfAbsent(route.getId(), route);
            }
        }
        // Routes whose provider was deleted (or disabled) must not be offered by any model
        // selector. Provider lookup applies logic-delete and the current tenant/owner scope.
        Set<Long> selectableProviders = selectableProviderIds(deduped.values().stream()
                .map(AgentModelRoute::getProviderId)
                .toList());
        List<ModelRouteVO> vos = deduped.values().stream()
                .filter(route -> selectableProviders.contains(route.getProviderId()))
                .map(routeConverter::toVO)
                .toList();
        enrichFallbackNames(vos);
        enrichApiKeyConfigured(vos);
        enrichProviderName(vos);
        return vos;
    }

    @Override
    public List<ModelRouteVO> listSystemRoutes() {
        // Audit view: shared routes belong to the owner scope, so the owner-created_by
        // restriction (self-only scale) must not hide routes created by another user.
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        TenantScope previous = TenantScopeHolder.get();
        try {
            TenantScope widened = ResourceScopeContext.widenForSharedRead(scope);
            if (widened != null) {
                TenantScopeHolder.start(widened);
            }
            List<AgentModelRoute> routes = lambdaQuery()
                    .in(AgentModelRoute::getOwnerScope, ResourceScope.sharedScopes())
                    .orderByAsc(AgentModelRoute::getTenantId)
                    .orderByAsc(AgentModelRoute::getId)
                    .list();
            List<ModelRouteVO> vos = routes.stream().map(routeConverter::toVO).toList();
            enrichFallbackNames(vos);
            enrichApiKeyConfigured(vos);
            enrichProviderName(vos);
            return vos;
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    private static String currentOwner() {
        String tenant = TenantUtil.get();
        if (tenant != null && !tenant.isBlank()) {
            return tenant;
        }
        String username = AuthContext.getUsername();
        if (username != null && !username.isBlank()) {
            return username;
        }
        return "system";
    }

    /** A route can only be selected/used while its provider still exists and is active. */
    private boolean providerSelectable(Long providerId) {
        return providerSelectable(providerId, false);
    }

    private boolean providerSelectable(Long providerId, boolean tenantShared) {
        AgentModelProvider provider = findProviderVisible(providerId);
        return provider != null && ModelProviderEnum.STATUS_ACTIVE.equals(provider.getStatus());
    }

    private AgentModelProvider findProviderVisible(Long providerId) {
        if (providerId == null) {
            return null;
        }
        AgentModelProvider provider = modelProviderMapper.selectById(providerId);
        if (provider != null) {
            return provider;
        }
        return withSharedRead(() -> modelProviderMapper.selectById(providerId));
    }

    private AgentModelProvider requireSelectableProvider(Long providerId) {
        AgentModelProvider provider = findProviderVisible(providerId);
        if (provider == null || !ModelProviderEnum.STATUS_ACTIVE.equals(provider.getStatus())) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        return provider;
    }

    /** Temporarily widens the scope to read inherited shared resources. */
    private <T> T withSharedRead(Supplier<T> supplier) {
        TenantScope scope = TenantScopeHolder.get();
        if (scope == null) {
            return supplier.get();
        }
        TenantScope shared = ResourceScopeContext.widenForSharedRead(scope);
        if (shared == null) {
            return supplier.get();
        }
        TenantScopeHolder.start(shared);
        try {
            return supplier.get();
        } finally {
            TenantScopeHolder.start(scope);
        }
    }

    private void assertCanManageSharedResource(String ownerScope, Long ownerTenantId) {
        String scope = ResourceScope.normalize(ownerScope);
        if (!ResourceScope.isShared(scope)) {
            return;
        }
        if (AuthContext.isSuperAdmin()) {
            return;
        }
        if (!AuthContext.hasPermission(PermissionCodes.MODEL_PROVIDER_TENANT)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Cannot operate on a shared model route");
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null || current.tenantKind() == null) {
            return;
        }
        String kind = TenantKind.normalize(current.tenantKind());
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            if (!TenantKind.ENTERPRISE.equals(kind)
                    || !Objects.equals(current.enterpriseId(), ownerTenantId)) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                        "Enterprise routes can only be maintained in their enterprise context");
            }
            return;
        }
        if (ResourceScope.ORGANIZATION.equals(scope)) {
            if (!TenantKind.ORGANIZATION.equals(kind)
                    || !Objects.equals(current.currentTenantId(), ownerTenantId)) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                        "Organization routes can only be maintained in their organization context");
            }
            return;
        }
        if (ResourceScope.PLATFORM.equals(scope) && !TenantKind.PLATFORM.equals(kind)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Platform routes can only be maintained in the platform context");
        }
    }

    /** Management list: a disabled provider's routes remain viewable, but a deleted provider's do not. */
    private boolean providerExists(Long providerId) {
        return findProviderVisible(providerId) != null;
    }

    /** Batch version of {@link #providerSelectable(Long)} for list endpoints. */
    private Set<Long> selectableProviderIds(Collection<Long> providerIds) {
        Set<Long> ids = providerIds.stream()
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Set.of();
        }
        List<AgentModelProvider> providers = withSharedRead(
                () -> modelProviderMapper.selectBatchIds(ids));
        return providers.stream()
                .filter(provider -> ModelProviderEnum.STATUS_ACTIVE.equals(provider.getStatus()))
                .map(AgentModelProvider::getId)
                .collect(Collectors.toSet());
    }

    private void enrichApiKeyConfigured(ModelRouteVO vo) {
        if (vo == null || vo.getProviderId() == null) return;
        AgentModelProvider provider = OwnerScope.isTenant(vo.getOwnerScope())
                ? withSharedRead(() -> modelProviderMapper.selectById(vo.getProviderId()))
                : findProviderVisible(vo.getProviderId());
        boolean keyExists = provider != null && provider.getApiKeyId() != null
                && (OwnerScope.isTenant(vo.getOwnerScope())
                    ? withSharedRead(() -> apiKeyExists(provider.getApiKeyId()))
                    : apiKeyExists(provider.getApiKeyId()));
        vo.setApiKeyConfigured(keyExists);
    }

    private boolean apiKeyExists(Long apiKeyId) {
        if (apiKeyId == null) return false;
        return apiKeyMapper.selectById(apiKeyId) != null;
    }

    private void enrichApiKeyConfigured(List<ModelRouteVO> vos) {
        if (vos == null || vos.isEmpty()) return;
        Set<Long> providerIds = vos.stream()
                .map(ModelRouteVO::getProviderId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (providerIds.isEmpty()) return;
        List<AgentModelProvider> providers = withSharedRead(
                () -> modelProviderMapper.selectBatchIds(providerIds));
        Map<Long, Long> providerKeyMap = providers.stream()
                .filter(p -> p.getApiKeyId() != null)
                .collect(Collectors.toMap(AgentModelProvider::getId, AgentModelProvider::getApiKeyId));
        Set<Long> validKeyIds = providerKeyMap.values().isEmpty() ? Collections.emptySet()
                : withSharedRead(() -> apiKeyMapper.selectBatchIds(providerKeyMap.values()))
                .stream().map(AgentApiKey::getId)
                .collect(Collectors.toSet());
        for (ModelRouteVO vo : vos) {
            if (vo.getProviderId() != null) {
                Long apiKeyId = providerKeyMap.get(vo.getProviderId());
                vo.setApiKeyConfigured(apiKeyId != null && validKeyIds.contains(apiKeyId));
            }
        }
    }

    private void enrichProviderName(ModelRouteVO vo) {
        if (vo == null || vo.getProviderId() == null) return;
        AgentModelProvider provider = findProviderVisible(vo.getProviderId());
        if (provider != null) vo.setProviderName(provider.getName());
    }

    private void enrichProviderName(List<ModelRouteVO> vos) {
        if (vos == null || vos.isEmpty()) return;
        Set<Long> providerIds = vos.stream()
                .map(ModelRouteVO::getProviderId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (providerIds.isEmpty()) return;
        List<AgentModelProvider> providers = withSharedRead(
                () -> modelProviderMapper.selectBatchIds(providerIds));
        Map<Long, String> nameMap = providers.stream()
                .collect(Collectors.toMap(AgentModelProvider::getId, AgentModelProvider::getName));
        for (ModelRouteVO vo : vos) {
            if (vo.getProviderId() != null)
                vo.setProviderName(nameMap.get(vo.getProviderId()));
        }
    }

    private void validateFallbacks(Long routeId, CreateRouteDTO dto) {
        String fallbackIds = dto.getFallbackIds();
        if (fallbackIds == null || fallbackIds.isBlank()) return;

        List<Long> fbIdList = Arrays.stream(fallbackIds.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Long::valueOf)
                .toList();

        if (fbIdList.isEmpty()) return;

        List<AgentModelRoute> allRoutes = lambdaQuery()
                .eq(AgentModelRoute::getProviderId, dto.getProviderId())
                .list();
        Map<Long, AgentModelRoute> routeMap = allRoutes.stream()
                .collect(Collectors.toMap(AgentModelRoute::getId, r -> r));

        for (Long fbId : fbIdList) {
            if (!routeMap.containsKey(fbId)) {
                throw new BizException(ModelErrorCode.ROUTE_FALLBACK_NOT_FOUND);
            }
        }

        Set<Long> visited = new HashSet<>();
        Queue<Long> queue = new LinkedList<>(fbIdList);

        while (!queue.isEmpty()) {
            Long current = queue.poll();
            if (current.equals(routeId)) {
                throw new BizException(ModelErrorCode.ROUTE_FALLBACK_CYCLE);
            }
            if (!visited.add(current)) continue;

            AgentModelRoute currentRoute = routeMap.get(current);
            if (currentRoute == null) continue;

            String fb = RouteConverter.fromJsonArray(currentRoute.getFallbackIds());
            if (fb != null && !fb.isBlank()) {
                Arrays.stream(fb.split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .map(Long::valueOf)
                        .forEach(queue::add);
            }
        }
    }

    private void enrichFallbackNames(ModelRouteVO vo) {
        if (vo.getFallbackIds() == null || vo.getFallbackIds().isBlank()) {
            vo.setFallbackNames("");
            return;
        }
        List<Long> ids = Arrays.stream(vo.getFallbackIds().split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Long::valueOf)
                .toList();
        if (ids.isEmpty()) {
            vo.setFallbackNames("");
            return;
        }
        List<AgentModelRoute> fallbackRoutes = lambdaQuery()
                .in(AgentModelRoute::getId, ids)
                .list();
        Map<Long, String> nameMap = fallbackRoutes.stream()
                .collect(Collectors.toMap(AgentModelRoute::getId, AgentModelRoute::getModelName));
        String names = ids.stream()
                .map(id -> {
                    String name = nameMap.getOrDefault(id, "?");
                    return name + "(ID:" + id + ")";
                })
                .collect(Collectors.joining(", "));
        vo.setFallbackNames(names);
    }

    private void enrichFallbackNames(List<ModelRouteVO> vos) {
        Set<Long> allIds = vos.stream()
                .filter(vo -> vo.getFallbackIds() != null && !vo.getFallbackIds().isBlank())
                .flatMap(vo -> Arrays.stream(vo.getFallbackIds().split(",")))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Long::valueOf)
                .collect(Collectors.toSet());
        if (allIds.isEmpty()) {
            vos.forEach(vo -> vo.setFallbackNames(""));
            return;
        }
        List<AgentModelRoute> fallbackRoutes = lambdaQuery()
                .in(AgentModelRoute::getId, allIds)
                .list();
        Map<Long, String> nameMap = fallbackRoutes.stream()
                .collect(Collectors.toMap(AgentModelRoute::getId, AgentModelRoute::getModelName));
        for (ModelRouteVO vo : vos) {
            if (vo.getFallbackIds() == null || vo.getFallbackIds().isBlank()) {
                vo.setFallbackNames("");
                continue;
            }
            String names = Arrays.stream(vo.getFallbackIds().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(Long::valueOf)
                    .map(id -> {
                        String name = nameMap.getOrDefault(id, "?");
                        return name + "(ID:" + id + ")";
                    })
                    .collect(Collectors.joining(", "));
            vo.setFallbackNames(names);
        }
    }
}
