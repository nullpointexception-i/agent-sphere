package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.PersonalScope;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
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
import com.buukle.agent.model.service.support.ModelResourceScopeSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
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
        AgentModelProvider provider = requireSelectableProviderForCreate(dto.getProviderId());
        String ownerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(
                provider.getOwnerScope());
        Long tenantId = provider.getTenantId();
        String ownerCreatedBy = ResourceScope.USER.equals(ownerScope) ? provider.getCreatedBy() : null;
        validateFallbacks(null, dto, ownerScope, tenantId, ownerCreatedBy);
        if (Boolean.TRUE.equals(dto.getIsDefault())) {
            clearDefaultRoute(ownerScope, tenantId, ownerCreatedBy);
        }
        AgentModelRoute route = routeConverter.toDO(dto);
        route.setOwnerScope(ownerScope);
        route.setTenantId(tenantId);
        if (ResourceScope.USER.equals(ownerScope)) {
            route.setCreatedBy(ownerCreatedBy);
        } else {
            route.setCreatedBy(ModelResourceScopeSupport.currentActorUsername());
        }
        if (route.getIsDefault() == null) {
            route.setIsDefault(false);
        }
        save(route);
        return toRouteVO(route, provider);
    }

    @Override
    public ModelRouteVO getRoute(Long id) {
        AgentModelRoute route = requireRoute(id);
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null) {
            ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        } else {
            assertRouteReadable(route);
        }
        AgentModelProvider provider = requireMatchingProviderForRoute(route, true);
        return toRouteVO(route, provider);
    }

    @Override
    public ModelRouteVO getRouteForRuntime(Long id) {
        AgentModelRoute route = requireRoute(id);
        ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        AgentModelProvider provider = requireMatchingProviderForRoute(route, true);
        return toRouteVO(route, provider);
    }

    @Override
    @Transactional
    public ModelRouteVO setDefault(Long id) {
        AgentModelRoute route = requireRoute(id);
        assertRouteWritable(route);
        AgentModelProvider provider = requireMatchingProviderForRoute(route, true);
        String ownerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        clearDefaultRoute(ownerScope, route.getTenantId(),
                ResourceScope.USER.equals(ownerScope) ? route.getCreatedBy() : null);
        baseMapper.update(null, Wrappers.<AgentModelRoute>lambdaUpdate()
                .eq(AgentModelRoute::getId, id)
                .set(AgentModelRoute::getIsDefault, true));
        route.setIsDefault(true);
        return toRouteVO(route, provider);
    }

    @Override
    public ModelRouteVO getDefaultRoute() {
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null) {
            return null;
        }
        String username = current.username();
        if (username == null || username.isBlank()) {
            username = ModelResourceScopeSupport.currentActorUsername();
        }
        Long tenantId = current.currentTenantId();
        // System/provisioning scopes have no user id and represent shared/enterprise
        // execution, so they must never resolve a personal default route.
        if (current.userId() != null && username != null && !username.isBlank()
                && tenantId != null) {
            ModelRouteVO personal = loadPersonalDefault(username, tenantId);
            if (personal != null) {
                return personal;
            }
        }
        Long enterpriseRootId = ModelResourceScopeSupport.resolveEnterpriseRootId(current);
        if (enterpriseRootId == null) {
            return null;
        }
        return loadEnterpriseDefault(enterpriseRootId);
    }

    @Override
    public ModelRouteVO resolveDefaultRouteForPersonal(String username, Long tenantId) {
        if (username == null || username.isBlank() || tenantId == null) {
            return null;
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null || current.isPlatform()
                || !Objects.equals(tenantId, current.currentTenantId())) {
            return null;
        }
        String currentUsername = current.username();
        if (currentUsername != null && !currentUsername.isBlank()
                && !currentUsername.equals(username)) {
            return null;
        }
        ModelRouteVO personal = loadPersonalDefault(username, tenantId);
        if (personal != null) {
            return personal;
        }
        Long enterpriseRootId = ModelResourceScopeSupport.resolveEnterpriseRootId(current);
        return enterpriseRootId == null ? null : loadEnterpriseDefault(enterpriseRootId);
    }

    @Override
    public ModelRouteVO resolveEnterpriseDefaultRoute(Long enterpriseRootId) {
        if (enterpriseRootId == null) {
            return null;
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current != null) {
            Long currentRootId = ModelResourceScopeSupport.resolveEnterpriseRootId(current);
            if (currentRootId == null || !currentRootId.equals(enterpriseRootId)) {
                return null;
            }
        }
        return loadEnterpriseDefault(enterpriseRootId);
    }

    @Override
    public ModelRouteVO getUserDefaultRoute(String username) {
        if (username == null || username.isBlank()) {
            return null;
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null || current.isPlatform()) {
            return null;
        }
        String currentUsername = current.username();
        if (currentUsername == null || currentUsername.isBlank()) {
            currentUsername = ModelResourceScopeSupport.currentActorUsername();
        }
        if (currentUsername != null && !currentUsername.isBlank()
                && !currentUsername.equals(username)) {
            return null;
        }
        Long tenantId = current.currentTenantId();
        if (tenantId == null) {
            return null;
        }
        return loadPersonalDefault(username, tenantId);
    }

    @Override
    public ModelRouteVO getTenantDefaultRoute(Long tenantId) {
        return resolveEnterpriseDefaultRoute(tenantId);
    }

    private ModelRouteVO loadPersonalDefault(String username, Long tenantId) {
        AgentModelRoute route = baseMapper.selectUserDefault(username, tenantId);
        return toSelectableRouteVO(route, ResourceScope.USER, tenantId, username);
    }

    private ModelRouteVO loadEnterpriseDefault(Long enterpriseRootId) {
        AgentModelRoute route = baseMapper.selectEnterpriseDefault(enterpriseRootId);
        return toSelectableRouteVO(route, ResourceScope.ENTERPRISE, enterpriseRootId, null);
    }

    private ModelRouteVO toSelectableRouteVO(AgentModelRoute route, String expectedScope,
                                             Long expectedTenantId, String expectedCreatedBy) {
        if (route == null) {
            return null;
        }
        String routeScope;
        try {
            routeScope = ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        } catch (BizException ignored) {
            return null;
        }
        if (!expectedScope.equals(routeScope)
                || !Objects.equals(expectedTenantId, route.getTenantId())
                || (ResourceScope.USER.equals(expectedScope)
                && !Objects.equals(expectedCreatedBy, route.getCreatedBy()))) {
            return null;
        }
        AgentModelProvider provider = findProvider(route.getProviderId());
        if (!providerMatchesRouteOwner(provider, routeScope, expectedTenantId, expectedCreatedBy)
                || !isProviderActive(provider)) {
            return null;
        }
        return toRouteVO(route, provider);
    }

    @Override
    @Transactional
    public ModelRouteVO updateRoute(Long id, CreateRouteDTO dto) {
        AgentModelRoute existing = requireRoute(id);
        assertRouteWritable(existing);
        String ownerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(
                existing.getOwnerScope());
        AgentModelProvider provider = requireSelectableProviderForCreate(dto.getProviderId());
        assertProviderOwnershipMatchesRoute(existing, provider);
        assertProviderWritable(provider);
        String ownerCreatedBy = ResourceScope.USER.equals(ownerScope) ? existing.getCreatedBy() : null;
        validateFallbacks(id, dto, ownerScope, existing.getTenantId(), ownerCreatedBy);
        if (Boolean.TRUE.equals(dto.getIsDefault())) {
            clearDefaultRoute(ownerScope, existing.getTenantId(), ownerCreatedBy);
        }
        AgentModelRoute route = routeConverter.toDO(dto);
        route.setId(id);
        route.setOwnerScope(existing.getOwnerScope());
        route.setTenantId(existing.getTenantId());
        updateById(route);
        // Reasoning-strength overrides are three-state: null = inherit from provider/global. updateById ignores
        // null, so explicitly overwrite these four fields from the whole DTO to restore inheritance for the route.
        baseMapper.update(null, Wrappers.<AgentModelRoute>lambdaUpdate()
                .eq(AgentModelRoute::getId, id)
                .set(AgentModelRoute::getReasoningSupported, dto.getReasoningSupported())
                .set(AgentModelRoute::getReasoningMode, dto.getReasoningMode())
                .set(AgentModelRoute::getReasoningLevels, dto.getReasoningLevels())
                .set(AgentModelRoute::getReasoningAnswerReserveRatio, dto.getReasoningAnswerReserveRatio()));
        route.setCreatedBy(existing.getCreatedBy());
        route.setTenantId(existing.getTenantId());
        return toRouteVO(route, provider);
    }

    @Override
    public void deleteRoute(Long id) {
        AgentModelRoute existing = requireRoute(id);
        assertRouteWritable(existing);
        removeById(id);
    }

    @Override
    public List<ModelRouteVO> listRoutesByProvider(Long providerId, String keyword) {
        if (providerId == null) {
            return List.of();
        }
        AgentModelProvider provider = findProvider(providerId);
        if (provider == null) {
            return List.of();
        }
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(provider.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            if (TenantScopeHolder.currentOrFallback() != null) {
                ResourceAccessPolicy.assertPersonalOwnership(
                        scope, provider.getCreatedBy(), provider.getTenantId());
            }
            return listRoutes(providerId, keyword, scope, provider.getTenantId(),
                    provider.getCreatedBy(), false);
        }
        ModelResourceScopeSupport.assertEnterpriseRead(scope, provider.getTenantId());
        return listRoutes(providerId, keyword, scope, provider.getTenantId(), null, false);
    }

    @Override
    public List<ModelRouteVO> listRoutesByProvider(Long providerId, String keyword, String scope) {
        if (providerId == null) {
            return List.of();
        }
        String resolvedScope = ModelResourceScopeSupport.resolveScope(scope);
        AgentModelProvider provider = findProvider(providerId);
        if (provider == null) {
            return List.of();
        }
        String providerScope;
        try {
            providerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(
                    provider.getOwnerScope());
        } catch (BizException ignored) {
            return List.of();
        }
        if (!resolvedScope.equals(providerScope)) {
            return List.of();
        }
        if (ResourceScope.USER.equals(resolvedScope)) {
            PersonalScope personal = ModelResourceScopeSupport.requirePersonalScope();
            if (!Objects.equals(personal.tenantId(), provider.getTenantId())
                    || !Objects.equals(personal.username(), provider.getCreatedBy())) {
                return List.of();
            }
            return listRoutes(providerId, keyword, ResourceScope.USER, personal.tenantId(),
                    personal.username(), false);
        }
        Long rootId = ModelResourceScopeSupport.requireEnterpriseReadRoot();
        if (!Objects.equals(rootId, provider.getTenantId())) {
            return List.of();
        }
        return listRoutes(providerId, keyword, ResourceScope.ENTERPRISE, rootId, null, false);
    }

    @Override
    public List<ModelRouteVO> listAllRoutes(String keyword) {
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null) {
            return List.of();
        }
        Long rootId = ModelResourceScopeSupport.requireEnterpriseReadRoot();
        return listRoutes(null, keyword, ResourceScope.ENTERPRISE, rootId, null, true);
    }

    @Override
    public List<ModelRouteVO> listAllRoutes(String keyword, String scope) {
        String resolvedScope = ModelResourceScopeSupport.resolveScope(scope);
        if (ResourceScope.USER.equals(resolvedScope)) {
            PersonalScope personal = ModelResourceScopeSupport.requirePersonalScope();
            return listRoutes(null, keyword, ResourceScope.USER, personal.tenantId(),
                    personal.username(), true);
        }
        Long rootId = ModelResourceScopeSupport.requireEnterpriseReadRoot();
        return listRoutes(null, keyword, ResourceScope.ENTERPRISE, rootId, null, true);
    }

    private List<ModelRouteVO> listRoutes(Long providerId, String keyword, String scope,
                                          Long tenantId, String createdBy,
                                          boolean requireActiveProvider) {
        var query = Wrappers.<AgentModelRoute>lambdaQuery()
                .eq(providerId != null, AgentModelRoute::getProviderId, providerId)
                .eq(AgentModelRoute::getOwnerScope, scope)
                .eq(AgentModelRoute::getTenantId, tenantId)
                .eq(ResourceScope.USER.equals(scope) && createdBy != null,
                        AgentModelRoute::getCreatedBy, createdBy)
                .like(keyword != null && !keyword.isBlank(),
                        AgentModelRoute::getModelName, keyword)
                .orderByDesc(AgentModelRoute::getCreatedAt);
        List<AgentModelRoute> routes = baseMapper.selectList(query);
        if (routes.isEmpty()) {
            return List.of();
        }
        List<AgentModelRoute> ownedRoutes = routes.stream()
                .filter(route -> scope.equals(safeOwnerScope(route.getOwnerScope()))
                        && Objects.equals(tenantId, route.getTenantId())
                        && (!ResourceScope.USER.equals(scope)
                        || createdBy == null || Objects.equals(createdBy, route.getCreatedBy())))
                .toList();
        if (ownedRoutes.isEmpty()) {
            return List.of();
        }
        Map<Long, AgentModelProvider> providerMap = loadProvidersByIds(
                ownedRoutes.stream().map(AgentModelRoute::getProviderId)
                        .filter(Objects::nonNull).collect(Collectors.toSet()),
                scope, tenantId, ResourceScope.USER.equals(scope) ? createdBy : null);
        List<ModelRouteVO> vos = ownedRoutes.stream()
                .filter(route -> {
                    AgentModelProvider provider = providerMap.get(route.getProviderId());
                    if (!providerMatchesRouteOwner(provider, scope, tenantId, createdBy)) {
                        return false;
                    }
                    return !requireActiveProvider || isProviderActive(provider);
                })
                .map(route -> {
                    ModelRouteVO vo = routeConverter.toVO(route);
                    vo.setProviderName(providerMap.get(route.getProviderId()).getName());
                    return vo;
                })
                .toList();
        enrichFallbackNames(vos);
        enrichApiKeyConfigured(vos, ownedRoutes, providerMap);
        return vos;
    }

    @Override
    public List<ModelRouteVO> listSystemRoutes() {
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null) {
            throw ModelResourceScopeSupport.forbidden(
                    "Enterprise or platform administrator context is required");
        }
        List<AgentModelRoute> routes;
        if (current.isPlatform()) {
            ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.MODEL_PROVIDER_TENANT);
            routes = baseMapper.selectList(Wrappers.<AgentModelRoute>lambdaQuery()
                    .eq(AgentModelRoute::getOwnerScope, ResourceScope.ENTERPRISE)
                    .orderByAsc(AgentModelRoute::getTenantId)
                    .orderByAsc(AgentModelRoute::getId));
        } else {
            Long rootId = ModelResourceScopeSupport.resolveEnterpriseRootId(current);
            boolean enterpriseRootContext = rootId != null
                    && Objects.equals(rootId, current.currentTenantId())
                    && (current.tenantKind() == null || current.isEnterprise());
            if (!enterpriseRootContext
                    || !ResourceAccessPolicy.hasManagePermission(PermissionCodes.MODEL_PROVIDER_TENANT)) {
                throw ModelResourceScopeSupport.forbidden(
                        "Enterprise administrator context is required");
            }
            routes = baseMapper.selectList(Wrappers.<AgentModelRoute>lambdaQuery()
                    .eq(AgentModelRoute::getOwnerScope, ResourceScope.ENTERPRISE)
                    .eq(AgentModelRoute::getTenantId, rootId)
                    .orderByAsc(AgentModelRoute::getTenantId)
                    .orderByAsc(AgentModelRoute::getId));
        }
        if (routes.isEmpty()) {
            return List.of();
        }
        Set<Long> providerIds = routes.stream()
                .map(AgentModelRoute::getProviderId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Set<Long> tenantIds = routes.stream()
                .map(AgentModelRoute::getTenantId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, AgentModelProvider> providerMap = loadProvidersByTenantIds(
                providerIds, tenantIds, ResourceScope.ENTERPRISE);
        List<ModelRouteVO> vos = routes.stream()
                .map(route -> {
                    ModelRouteVO vo = routeConverter.toVO(route);
                    AgentModelProvider provider = providerMap.get(route.getProviderId());
                    if (provider != null) {
                        vo.setProviderName(provider.getName());
                    }
                    return vo;
                })
                .toList();
        enrichFallbackNames(vos);
        enrichApiKeyConfigured(vos, routes, providerMap);
        return vos;
    }

    private AgentModelProvider requireProvider(Long providerId) {
        if (providerId == null) {
            return null;
        }
        return ModelResourceScopeSupport.withSharedRead(
                () -> modelProviderMapper.selectById(providerId));
    }

    private AgentModelProvider findProvider(Long providerId) {
        AgentModelProvider provider = requireProvider(providerId);
        if (provider == null) {
            return null;
        }
        try {
            ModelResourceScopeSupport.requireSupportedOwnerScope(provider.getOwnerScope());
        } catch (BizException ignored) {
            return null;
        }
        return provider;
    }

    private AgentModelProvider requireSelectableProviderForCreate(Long providerId) {
        AgentModelProvider provider = requireProvider(providerId);
        if (provider == null) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        assertProviderWritable(provider);
        if (!isProviderActive(provider)) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        return provider;
    }

    private AgentModelProvider requireMatchingProviderForRoute(AgentModelRoute route,
                                                               boolean requireActive) {
        AgentModelProvider provider = requireProvider(route.getProviderId());
        if (provider == null) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        String expectedCreatedBy = ResourceScope.USER.equals(scope) ? route.getCreatedBy() : null;
        if (!providerMatchesRouteOwner(provider, scope, route.getTenantId(), expectedCreatedBy)) {
            throw new BizException(ModelErrorCode.ROUTE_PROVIDER_SCOPE_MISMATCH);
        }
        if (requireActive && !isProviderActive(provider)) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        return provider;
    }

    private void assertProviderOwnershipMatchesRoute(AgentModelRoute route,
                                                     AgentModelProvider provider) {
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        String expectedCreatedBy = ResourceScope.USER.equals(scope) ? route.getCreatedBy() : null;
        if (!providerMatchesRouteOwner(provider, scope, route.getTenantId(), expectedCreatedBy)) {
            throw new BizException(ModelErrorCode.ROUTE_PROVIDER_SCOPE_MISMATCH);
        }
    }

    private void assertProviderWritable(AgentModelProvider provider) {
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(provider.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    scope, provider.getCreatedBy(), provider.getTenantId());
        } else {
            ModelResourceScopeSupport.assertEnterpriseManage(
                    scope, provider.getTenantId(), PermissionCodes.MODEL_PROVIDER_TENANT);
        }
    }

    private void assertRouteReadable(AgentModelRoute route) {
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    scope, route.getCreatedBy(), route.getTenantId());
        } else {
            ModelResourceScopeSupport.assertEnterpriseRead(scope, route.getTenantId());
        }
    }

    private void assertRouteWritable(AgentModelRoute route) {
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(route.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    scope, route.getCreatedBy(), route.getTenantId());
        } else {
            ModelResourceScopeSupport.assertEnterpriseManage(
                    scope, route.getTenantId(), PermissionCodes.MODEL_PROVIDER_TENANT);
        }
    }

    private void clearDefaultRoute(String scope, Long tenantId, String ownerCreatedBy) {
        if (ResourceScope.USER.equals(scope)) {
            baseMapper.clearUserDefault(ownerCreatedBy, tenantId);
        } else {
            baseMapper.clearEnterpriseDefault(tenantId);
        }
    }

    private AgentModelRoute requireRoute(Long id) {
        AgentModelRoute route = ModelResourceScopeSupport.withSharedRead(() -> getById(id));
        if (route == null) {
            throw new BizException(ModelErrorCode.ROUTE_NOT_FOUND);
        }
        return route;
    }

    private static String safeOwnerScope(String ownerScope) {
        return ownerScope == null ? null : ownerScope.trim().toUpperCase(Locale.ROOT);
    }

    private static boolean isProviderActive(AgentModelProvider provider) {
        return provider != null && ModelProviderEnum.STATUS_ACTIVE.equals(provider.getStatus());
    }

    private static boolean providerMatchesRouteOwner(AgentModelProvider provider, String scope,
                                                     Long tenantId, String createdBy) {
        if (provider == null) {
            return false;
        }
        String providerScope;
        try {
            providerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(
                    provider.getOwnerScope());
        } catch (BizException ignored) {
            return false;
        }
        if (!scope.equals(providerScope) || !Objects.equals(tenantId, provider.getTenantId())) {
            return false;
        }
        return !ResourceScope.USER.equals(scope) || Objects.equals(createdBy, provider.getCreatedBy());
    }

    private HashMap<Long, AgentModelProvider> loadProvidersByIds(Set<Long> providerIds, String scope,
                                                                 Long tenantId, String createdBy) {
        if (providerIds.isEmpty()) {
            return new HashMap<>();
        }
        var wrapper = Wrappers.<AgentModelProvider>lambdaQuery()
                .in(AgentModelProvider::getId, providerIds)
                .eq(AgentModelProvider::getOwnerScope, scope)
                .eq(AgentModelProvider::getTenantId, tenantId);
        if (ResourceScope.USER.equals(scope) && createdBy != null) {
            wrapper.eq(AgentModelProvider::getCreatedBy, createdBy);
        }
        return modelProviderMapper.selectList(wrapper).stream()
                .filter(provider -> providerMatchesRouteOwner(provider, scope, tenantId, createdBy))
                .collect(Collectors.toMap(AgentModelProvider::getId, provider -> provider,
                        (left, right) -> left, HashMap::new));
    }

    private HashMap<Long, AgentModelProvider> loadProvidersByTenantIds(Set<Long> providerIds,
                                                                       Set<Long> tenantIds,
                                                                       String scope) {
        if (providerIds.isEmpty() || tenantIds.isEmpty()) {
            return new HashMap<>();
        }
        var wrapper = Wrappers.<AgentModelProvider>lambdaQuery()
                .in(AgentModelProvider::getId, providerIds)
                .in(AgentModelProvider::getTenantId, tenantIds)
                .eq(AgentModelProvider::getOwnerScope, scope);
        return modelProviderMapper.selectList(wrapper).stream()
                .collect(Collectors.toMap(AgentModelProvider::getId, provider -> provider,
                        (left, right) -> left, HashMap::new));
    }

    private void enrichApiKeyConfigured(List<ModelRouteVO> vos, List<AgentModelRoute> routes,
                                        Map<Long, AgentModelProvider> providerMap) {
        if (vos == null || vos.isEmpty()) {
            return;
        }
        Map<Long, AgentModelRoute> routeById = routes.stream()
                .filter(route -> route.getId() != null)
                .collect(Collectors.toMap(AgentModelRoute::getId, route -> route,
                        (left, right) -> left));
        Map<Long, AgentApiKey> keyMap = loadApiKeysForProviders(providerMap.values(), routes);
        for (ModelRouteVO vo : vos) {
            AgentModelRoute route = routeById.get(vo.getId());
            AgentModelProvider provider = route == null ? null
                    : providerMap.get(route.getProviderId());
            boolean configured = provider != null
                    && provider.getApiKeyId() != null
                    && keyMatchesProvider(keyMap.get(provider.getApiKeyId()), provider);
            vo.setApiKeyConfigured(configured);
        }
    }

    private HashMap<Long, AgentApiKey> loadApiKeysForProviders(Collection<AgentModelProvider> providers,
                                                               List<AgentModelRoute> routes) {
        Set<Long> keyIds = providers.stream()
                .map(AgentModelProvider::getApiKeyId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Set<Long> tenantIds = routes.stream()
                .map(AgentModelRoute::getTenantId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (keyIds.isEmpty()) {
            return new HashMap<>();
        }
        if (tenantIds.isEmpty()) {
            return apiKeyMapper.selectList(Wrappers.<AgentApiKey>lambdaQuery()
                            .in(AgentApiKey::getId, keyIds))
                    .stream()
                    .collect(Collectors.toMap(AgentApiKey::getId, key -> key,
                            (left, right) -> left, HashMap::new));
        }
        return apiKeyMapper.selectList(Wrappers.<AgentApiKey>lambdaQuery()
                        .in(AgentApiKey::getId, keyIds)
                        .in(AgentApiKey::getTenantId, tenantIds))
                .stream()
                .collect(Collectors.toMap(AgentApiKey::getId, key -> key,
                        (left, right) -> left, HashMap::new));
    }

    private static boolean keyMatchesProvider(AgentApiKey key, AgentModelProvider provider) {
        if (key == null || provider == null) {
            return false;
        }
        String keyScope;
        try {
            keyScope = ModelResourceScopeSupport.requireSupportedOwnerScope(key.getOwnerScope());
        } catch (BizException ignored) {
            return false;
        }
        String providerScope;
        try {
            providerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(
                    provider.getOwnerScope());
        } catch (BizException ignored) {
            return false;
        }
        return keyScope.equals(providerScope)
                && Objects.equals(key.getTenantId(), provider.getTenantId())
                && Objects.equals(key.getProviderId(), provider.getId())
                && (!ResourceScope.USER.equals(keyScope)
                || Objects.equals(key.getCreatedBy(), provider.getCreatedBy()));
    }

    private ModelRouteVO toRouteVO(AgentModelRoute route, AgentModelProvider provider) {
        ModelRouteVO vo = routeConverter.toVO(route);
        if (provider != null) {
            vo.setProviderName(provider.getName());
        }
        enrichFallbackNames(vo, route.getTenantId());
        boolean configured = provider != null
                && provider.getApiKeyId() != null
                && keyMatchesProvider(findApiKey(provider.getApiKeyId()), provider);
        vo.setApiKeyConfigured(configured);
        return vo;
    }

    private AgentApiKey findApiKey(Long apiKeyId) {
        if (apiKeyId == null) {
            return null;
        }
        return ModelResourceScopeSupport.withSharedRead(
                () -> apiKeyMapper.selectById(apiKeyId));
    }

    private void validateFallbacks(Long routeId, CreateRouteDTO dto,
                                   String ownerScope, Long tenantId, String createdBy) {
        String fallbackIds = dto.getFallbackIds();
        if (fallbackIds == null || fallbackIds.isBlank()) {
            return;
        }
        List<Long> fbIdList = Arrays.stream(fallbackIds.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Long::valueOf)
                .toList();
        if (fbIdList.isEmpty()) {
            return;
        }
        var wrapper = Wrappers.<AgentModelRoute>lambdaQuery()
                .eq(AgentModelRoute::getProviderId, dto.getProviderId())
                .eq(AgentModelRoute::getOwnerScope, ownerScope)
                .eq(AgentModelRoute::getTenantId, tenantId);
        if (ResourceScope.USER.equals(ownerScope) && createdBy != null) {
            wrapper.eq(AgentModelRoute::getCreatedBy, createdBy);
        }
        List<AgentModelRoute> allRoutes = baseMapper.selectList(wrapper);
        Map<Long, AgentModelRoute> routeMap = allRoutes.stream()
                .collect(Collectors.toMap(AgentModelRoute::getId, r -> r, (left, right) -> left));
        for (Long fbId : fbIdList) {
            if (!routeMap.containsKey(fbId)) {
                throw new BizException(ModelErrorCode.ROUTE_FALLBACK_NOT_FOUND);
            }
        }
        Set<Long> visited = new HashSet<>();
        Queue<Long> queue = new LinkedList<>(fbIdList);
        while (!queue.isEmpty()) {
            Long current = queue.poll();
            if (routeId != null && current.equals(routeId)) {
                throw new BizException(ModelErrorCode.ROUTE_FALLBACK_CYCLE);
            }
            if (!visited.add(current)) {
                continue;
            }
            AgentModelRoute currentRoute = routeMap.get(current);
            if (currentRoute == null) {
                continue;
            }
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

    private void enrichFallbackNames(ModelRouteVO vo, Long tenantId) {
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
        Map<Long, String> nameMap = loadFallbackNames(ids, tenantId == null ? Set.of() : Set.of(tenantId));
        String names = ids.stream()
                .map(id -> nameMap.getOrDefault(id, "?") + "(ID:" + id + ")")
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
        Set<Long> tenantIds = vos.stream()
                .map(ModelRouteVO::getTenantId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> nameMap = loadFallbackNames(allIds, tenantIds);
        for (ModelRouteVO vo : vos) {
            if (vo.getFallbackIds() == null || vo.getFallbackIds().isBlank()) {
                vo.setFallbackNames("");
                continue;
            }
            String names = Arrays.stream(vo.getFallbackIds().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(Long::valueOf)
                    .map(id -> nameMap.getOrDefault(id, "?") + "(ID:" + id + ")")
                    .collect(Collectors.joining(", "));
            vo.setFallbackNames(names);
        }
    }

    private HashMap<Long, String> loadFallbackNames(Collection<Long> ids, Set<Long> tenantIds) {
        if (ids.isEmpty()) {
            return new HashMap<>();
        }
        var wrapper = Wrappers.<AgentModelRoute>lambdaQuery()
                .in(AgentModelRoute::getId, ids)
                .in(AgentModelRoute::getOwnerScope,
                        ResourceScope.USER, ResourceScope.ENTERPRISE);
        if (!tenantIds.isEmpty()) {
            wrapper.in(AgentModelRoute::getTenantId, tenantIds);
        }
        return baseMapper.selectList(wrapper).stream()
                .filter(route -> route.getId() != null)
                .collect(Collectors.toMap(AgentModelRoute::getId, AgentModelRoute::getModelName,
                        (left, right) -> left, HashMap::new));
    }
}
