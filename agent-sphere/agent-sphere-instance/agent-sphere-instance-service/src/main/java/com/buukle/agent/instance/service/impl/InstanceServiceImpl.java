package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.constant.CompletionProtocol;
import com.buukle.agent.common.constant.GroupRouterPrompt;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ProjectRouterPrompt;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.event.InstanceDeletedEvent;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.PersonalScope;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import com.buukle.agent.common.util.AvatarGenerator;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.enums.InstanceUsageKind;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.exception.InstanceErrorCode;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.service.InstanceService;
import com.buukle.agent.instance.service.converter.InstanceConverter;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class InstanceServiceImpl extends ServiceImpl<InstanceMapper, AgentInstance>
        implements InstanceService {
    private static final String INSTANCE_STATUS_ENABLED = InstanceEnum.STATUS_ENABLED;
    private static final int CANDIDATE_LIMIT = 200;
    private static final String ALL_ROLES = "ALL";
    private static final String BUSINESS_TYPE_APPLICATION = "APPLICATION";
    private static final long MAX_IMAGE_BYTES = 2L * 1024 * 1024;

    private final InstanceConverter instanceConverter;
    private final RouteSpi routeSpi;
    private final ApplicationEventPublisher eventPublisher;
    private final ProjectRouterProvisioner projectRouterProvisioner;

    @Override
    public InstanceVO createInstance(CreateInstanceDTO dto) {
        return createInstanceInternal(dto, null, false, null, null);
    }

    @Override
    public InstanceVO createManagedInstance(CreateInstanceDTO dto, String ownerUsername) {
        return createInstanceInternal(dto, ownerUsername, true, null, null);
    }

    private InstanceVO createInstanceInternal(CreateInstanceDTO dto, String ownerUsername,
                                              boolean managed, Long applicationId, Long sceneId) {
        String scope = resolveCreationScope(dto.getOwnerScope());
        assertPersonalRoleAllowed(scope, dto.getInstanceRole());
        prepareImage(dto);
        AgentInstance instance = instanceConverter.toDO(dto);
        if (ResourceScope.USER.equals(scope)) {
            if (managed) {
                Long tenantId = ResourceAccessPolicy.requireCurrentTenantId();
                String owner = ownerUsername != null && !ownerUsername.isBlank()
                        ? ownerUsername.trim()
                        : ResourceAccessPolicy.requireCurrentUsername();
                instance.setOwnerScope(ResourceScope.USER);
                instance.setTenantId(tenantId);
                instance.setCreatedBy(owner);
                instance.setUpdatedBy(owner);
                assertPersonalRouteBindable(dto.getModelRouteId(), owner, tenantId, false);
            } else {
                PersonalScope personal = ResourceAccessPolicy.personalScope();
                instance.setOwnerScope(ResourceScope.USER);
                instance.setTenantId(personal.tenantId());
                instance.setCreatedBy(personal.username());
                instance.setUpdatedBy(personal.username());
                assertPersonalRouteBindable(dto.getModelRouteId(), personal.username(),
                        personal.tenantId(), true);
            }
        } else {
            Long ownerTenantId = authorizeSharedCreation(scope);
            instance.setOwnerScope(scope);
            instance.setTenantId(ownerTenantId);
            assertSharedRouteBindable(dto.getModelRouteId(), scope, ownerTenantId);
        }
        if (applicationId != null && sceneId != null) {
            instance.setUsageKind(InstanceUsageKind.SCENE.value());
            instance.setManagedApplicationId(applicationId);
            instance.setManagedSceneId(sceneId);
        }
        save(instance);
        return instanceConverter.toVO(instance);
    }

    @Override
    @Transactional
    public InstanceVO createSceneInstance(CreateInstanceDTO dto, String ownerUsername,
                                          Long applicationId, Long sceneId) {
        if (applicationId == null || sceneId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "applicationId and sceneId are required for a scene instance");
        }
        return createInstanceInternal(dto, ownerUsername, ownerUsername != null,
                applicationId, sceneId);
    }

    @Override
    @Transactional
    public void repairSceneInstanceOwnership(Long id, Long applicationId, Long sceneId) {
        if (id == null || applicationId == null || sceneId == null) {
            return;
        }
        lambdaUpdate()
                .eq(AgentInstance::getId, id)
                .set(AgentInstance::getUsageKind, InstanceUsageKind.SCENE.value())
                .set(AgentInstance::getManagedApplicationId, applicationId)
                .set(AgentInstance::getManagedSceneId, sceneId)
                .update();
    }

    @Override
    @Transactional
    public void archiveSceneInstance(Long id, Long applicationId, Long sceneId) {
        if (id == null) {
            return;
        }
        AgentInstance existing = loadInstance(id);
        if (existing == null) {
            return;
        }
        if (!InstanceUsageKind.SCENE.value().equals(InstanceUsageKind.normalize(existing.getUsageKind()))
                || (applicationId != null
                && !Objects.equals(applicationId, existing.getManagedApplicationId()))
                || (sceneId != null && !Objects.equals(sceneId, existing.getManagedSceneId()))) {
            // An ordinary assistant or another scene's instance is never touched by this hook.
            return;
        }
        removeById(id);
        eventPublisher.publishEvent(new InstanceDeletedEvent(id));
    }

    private static String resolveCreationScope(String rawScope) {
        if (rawScope == null || rawScope.isBlank()) {
            return ResourceScope.USER;
        }
        String value = rawScope.trim().toUpperCase(Locale.ROOT);
        if (ResourceScope.USER.equals(value)
                || ResourceScope.ENTERPRISE.equals(value)
                || ResourceScope.PLATFORM.equals(value)) {
            return value;
        }
        throw forbidden("Unsupported instance owner scope: " + value);
    }

    private static void assertPersonalRoleAllowed(String scope, String rawRole) {
        if (!ResourceScope.USER.equals(scope)) {
            return;
        }
        InstanceRole role = InstanceRole.from(rawRole);
        if (role == InstanceRole.GROUP_ROUTER || role == InstanceRole.PROJECT_ROUTER) {
            throw forbidden("Personal instances cannot use role " + role.value());
        }
    }

    private static Long authorizeSharedCreation(String scope) {
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            Long enterpriseRootId = resolveCurrentEnterpriseRoot(current);
            if (enterpriseRootId == null) {
                throw forbidden("Enterprise root metadata is required to create shared instances");
            }
            ResourceAccessPolicy.assertEnterpriseShared(ResourceScope.ENTERPRISE,
                    enterpriseRootId, enterpriseRootId, PermissionCodes.INSTANCE_TENANT);
            return enterpriseRootId;
        }
        if (ResourceScope.PLATFORM.equals(scope)) {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.INSTANCE_TENANT);
            if (!current.isPlatform()) {
                throw forbidden("Platform instances require a platform context");
            }
            return current.currentTenantId();
        }
        throw forbidden("Unsupported instance owner scope: " + scope);
    }

    private static void prepareImage(CreateInstanceDTO dto) {
        if (dto.getImage() == null || dto.getImage().isBlank()) {
            dto.setImage(AvatarGenerator.generateBase64());
            return;
        }
        decodeAndValidateImage(dto.getImage());
    }

    private static void decodeAndValidateImage(String image) {
        byte[] decoded = java.util.Base64.getDecoder().decode(
                image.contains(",") ? image.split(",")[1] : image);
        if (decoded.length > MAX_IMAGE_BYTES) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Image too large, max 2MB");
        }
    }

    @Override
    public InstanceVO updateInstance(Long id, CreateInstanceDTO dto) {
        AgentInstance existing = requireInstance(id);
        assertWritable(existing);
        if (dto.getImage() != null && !dto.getImage().isBlank()) {
            decodeAndValidateImage(dto.getImage());
        }
        assertRouteBindingAllowed(existing.getOwnerScope(), existing.getTenantId(),
                dto.getModelRouteId(), null, true);
        boolean clearLoop = dto.getMaxLoopCount() != null && dto.getMaxLoopCount() == 0;
        boolean clearSystemPrompt = Boolean.TRUE.equals(dto.getClearSystemPrompt());
        // A Group Router prompt equal to the built-in default is not persisted unless it changed:
        // leaving the column empty keeps the "system default" state.
        if (!clearSystemPrompt && (existing.getSystemPrompt() == null || existing.getSystemPrompt().isBlank())
                && (GroupRouterPrompt.isDefault(dto.getSystemPrompt())
                || ProjectRouterPrompt.isDefault(dto.getSystemPrompt()))) {
            dto.setSystemPrompt(null);
        }
        // MODEL_DEFAULT / blank = clear the instance override and follow the model route again.
        boolean clearCompletionProtocol = dto.getCompletionProtocol() != null
                && CompletionProtocol.isInherit(dto.getCompletionProtocol());
        AgentInstance instance = instanceConverter.toDO(dto);
        instance.setId(id);
        // Role, system ownership and lifecycle status are managed by the Super-Agent lifecycle,
        // not by the generic instance edit form (which does not submit these fields).
        instance.setInstanceRole(existing.getInstanceRole());
        instance.setUsageKind(InstanceUsageKind.normalize(existing.getUsageKind()));
        instance.setManagedApplicationId(existing.getManagedApplicationId());
        instance.setManagedSceneId(existing.getManagedSceneId());
        instance.setOwnerScope(existing.getOwnerScope());
        instance.setStatus(existing.getStatus());
        updateById(instance);
        if (clearLoop) {
            // 0 = clear the override (set NULL); updateById ignores null fields, so an explicit set is required
            lambdaUpdate()
                    .eq(AgentInstance::getId, id)
                    .set(AgentInstance::getMaxLoopCount, null)
                    .update();
        }
        if (clearSystemPrompt) {
            lambdaUpdate()
                    .eq(AgentInstance::getId, id)
                    .set(AgentInstance::getSystemPrompt, null)
                    .update();
        }
        if (clearCompletionProtocol) {
            // updateById ignores null fields, so clearing the override needs an explicit SET NULL.
            lambdaUpdate()
                    .eq(AgentInstance::getId, id)
                    .set(AgentInstance::getCompletionProtocol, null)
                    .update();
        }
        if (dto.getConfig() != null && dto.getConfig().isBlank()) {
            // Empty string = clear the config override (set NULL to use the global fallback)
            lambdaUpdate()
                    .eq(AgentInstance::getId, id)
                    .set(AgentInstance::getConfig, null)
                    .update();
        }
        if (dto.getActiveInputMode() != null && dto.getActiveInputMode().isBlank()) {
            // Empty string = clear the active-run input mode override (inherit)
            lambdaUpdate()
                    .eq(AgentInstance::getId, id)
                    .set(AgentInstance::getActiveInputMode, null)
                    .update();
        }
        AgentInstance saved = loadInstance(id);
        return instanceConverter.toVO(saved);
    }

    @Override
    public void updateSystemPrompt(Long id, String systemPrompt) {
        if (id == null || systemPrompt == null) {
            return;
        }
        // Internal system maintenance (startup prompt refresh): no request context/owner here.
        lambdaUpdate()
                .eq(AgentInstance::getId, id)
                .set(AgentInstance::getSystemPrompt, systemPrompt)
                .update();
    }

    @Override
    public void updateInstanceConfig(Long id, String config) {
        if (id == null) {
            return;
        }
        // Internal system maintenance (application instance provisioning): no request context/owner here.
        lambdaUpdate()
                .eq(AgentInstance::getId, id)
                .set(AgentInstance::getConfig, config)
                .update();
    }

    @Override
    @Transactional
    public void deleteInstance(Long id) {
        AgentInstance existing = requireInstance(id);
        assertWritable(existing);
        assertNotBuiltin(existing);
        if (baseMapper.countAsCurrent(id) > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "The current tenant instance cannot be deleted");
        }
        removeById(id);
        eventPublisher.publishEvent(new InstanceDeletedEvent(id));
    }

    @Override
    @Transactional
    public void batchDeleteInstances(List<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return;
        }
        for (Long id : ids) {
            AgentInstance existing = requireInstance(id);
            assertWritable(existing);
            assertNotBuiltin(existing);
            if (baseMapper.countAsCurrent(id) > 0) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "The current tenant instance cannot be deleted");
            }
        }
        removeByIds(ids);
        for (Long id : ids) {
            eventPublisher.publishEvent(new InstanceDeletedEvent(id));
        }
    }

    private static void assertNotBuiltin(AgentInstance instance) {
        String role = instance == null ? null : instance.getInstanceRole();
        if (InstanceRole.GROUP_ROUTER.value().equals(role)
                || InstanceRole.PROJECT_ROUTER.value().equals(role)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "System built-in instances cannot be deleted");
        }
    }

    private AgentInstance requireInstance(Long id) {
        AgentInstance instance = loadInstance(id);
        if (instance == null) {
            throw new BizException(InstanceErrorCode.INSTANCE_NOT_FOUND);
        }
        return instance;
    }

    /**
     * Loads an instance by id without tenant pre-filtering so ownership can be validated explicitly.
     */
    private AgentInstance loadInstance(Long id) {
        if (id == null) {
            return null;
        }
        TenantScope previousScope = TenantScopeHolder.get();
        Long previousTenantId = TenantContext.get();
        try {
            TenantScopeHolder.clear();
            TenantContext.clear();
            return getById(id);
        } finally {
            if (previousTenantId != null) {
                TenantContext.set(previousTenantId);
            }
            if (previousScope != null) {
                TenantScopeHolder.start(previousScope);
            }
        }
    }

    private static String requireSupportedInstanceScope(String rawScope) {
        if (rawScope == null || rawScope.isBlank()) {
            throw forbidden("Instance owner scope is missing");
        }
        String value = rawScope.trim().toUpperCase(Locale.ROOT);
        if (!ResourceScope.USER.equals(value)
                && !ResourceScope.ENTERPRISE.equals(value)
                && !ResourceScope.PLATFORM.equals(value)) {
            throw forbidden("Unsupported instance owner scope: " + value);
        }
        return value;
    }

    private static void assertReadable(AgentInstance existing) {
        String scope = requireSupportedInstanceScope(existing.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    existing.getOwnerScope(), existing.getCreatedBy(), existing.getTenantId());
            return;
        }
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            ResourceAccessPolicy.assertEnterpriseShared(scope, existing.getTenantId(),
                    existing.getTenantId(), false);
            return;
        }
        assertPlatformInstanceReadable(existing);
    }

    private static void assertWritable(AgentInstance existing) {
        if (InstanceUsageKind.SCENE.value().equals(InstanceUsageKind.normalize(existing.getUsageKind()))) {
            throw forbidden("Scene instances are managed by their application scene");
        }
        String scope = requireSupportedInstanceScope(existing.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    existing.getOwnerScope(), existing.getCreatedBy(), existing.getTenantId());
            return;
        }
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            ResourceAccessPolicy.assertEnterpriseShared(scope, existing.getTenantId(),
                    existing.getTenantId(), PermissionCodes.INSTANCE_TENANT);
            return;
        }
        TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
        ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.INSTANCE_TENANT);
        if (!current.isPlatform()
                || !Objects.equals(current.currentTenantId(), existing.getTenantId())) {
            throw forbidden("Platform instances can only be maintained in their platform context");
        }
    }

    private static void assertPlatformInstanceReadable(AgentInstance existing) {
        TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
        ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.INSTANCE_TENANT);
        if (!current.isPlatform()
                || !Objects.equals(current.currentTenantId(), existing.getTenantId())) {
            throw forbidden("Platform instances can only be accessed in their platform context");
        }
    }

    private static Long requireCurrentEnterpriseRoot(TenantScope scope) {
        if (scope == null || scope.isPlatform()) {
            throw forbidden("Enterprise context is required");
        }
        Long root = resolveCurrentEnterpriseRoot(scope);
        if (root == null) {
            throw forbidden("Enterprise root metadata is missing from tenant context");
        }
        return root;
    }

    private static Long resolveCurrentEnterpriseRoot(TenantScope scope) {
        if (scope == null || scope.isPlatform()) {
            return null;
        }
        if (scope.enterpriseId() != null) {
            return scope.enterpriseId();
        }
        if (scope.isEnterprise()) {
            return scope.currentTenantId();
        }
        return null;
    }

    private void assertPersonalRouteBindable(Long routeId, String owner, Long tenantId,
                                             boolean requireCurrentOwner) {
        if (routeId == null) {
            return;
        }
        ModelRouteVO route = requireRoute(routeId);
        if (requireCurrentOwner) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    route.getOwnerScope(), route.getCreatedBy(), route.getTenantId());
            return;
        }
        if (!ResourceScope.USER.equals(normalizeScope(route.getOwnerScope()))
                || !Objects.equals(owner, route.getCreatedBy())
                || !Objects.equals(tenantId, route.getTenantId())) {
            throw forbidden("Personal instances can only bind the owner's personal routes");
        }
    }

    private void assertSharedRouteBindable(Long routeId, String scope, Long ownerTenantId) {
        if (routeId == null) {
            return;
        }
        ModelRouteVO route = requireRoute(routeId);
        assertSharedRouteOwnership(route, scope, ownerTenantId);
    }

    private static void assertSharedRouteOwnership(ModelRouteVO route, String scope,
                                                   Long ownerTenantId) {
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            ResourceAccessPolicy.assertEnterpriseShared(route.getOwnerScope(),
                    route.getTenantId(), ownerTenantId, false);
            return;
        }
        if (ResourceScope.PLATFORM.equals(scope)) {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.INSTANCE_TENANT);
            if (!current.isPlatform()
                    || !ResourceScope.PLATFORM.equals(normalizeScope(route.getOwnerScope()))
                    || !Objects.equals(ownerTenantId, route.getTenantId())) {
                throw forbidden("Platform instances can only bind platform shared routes");
            }
            return;
        }
        throw forbidden("Unsupported instance owner scope for route binding");
    }

    private void assertRouteBindingAllowed(String rawScope, Long ownerTenantId,
                                           Long routeId, String personalOwner,
                                           boolean requireCurrentOwner) {
        if (routeId == null) {
            return;
        }
        String scope = requireSupportedInstanceScope(rawScope);
        ModelRouteVO route = requireRoute(routeId);
        if (ResourceScope.USER.equals(scope)) {
            if (requireCurrentOwner) {
                ResourceAccessPolicy.assertPersonalOwnership(
                        route.getOwnerScope(), route.getCreatedBy(), route.getTenantId());
            } else if (!ResourceScope.USER.equals(normalizeScope(route.getOwnerScope()))
                    || !Objects.equals(personalOwner, route.getCreatedBy())
                    || !Objects.equals(ownerTenantId, route.getTenantId())) {
                throw forbidden("Personal instances can only bind the owner's personal routes");
            }
            return;
        }
        assertSharedRouteOwnership(route, scope, ownerTenantId);
    }

    private ModelRouteVO requireRoute(Long routeId) {
        if (routeId == null) {
            return null;
        }
        ModelRouteVO route = routeSpi.getRoute(routeId);
        if (route == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Model route not found");
        }
        return route;
    }

    private static String normalizeScope(String raw) {
        return raw == null ? null : raw.trim().toUpperCase(Locale.ROOT);
    }

    private static BizException forbidden(String message) {
        return new BizException(CommonErrorCode.FORBIDDEN, message);
    }

    @Override
    public InstanceVO findCurrentGroupRouter(Long tenantId) {
        if (tenantId == null) {
            return null;
        }
        AgentInstance instance = baseMapper.selectCurrentByTenant(tenantId);
        return instance == null ? null : instanceConverter.toVO(instance);
    }

    @Override
    public InstanceVO findByRole(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        Long tenantId = TenantContext.get();
        if (tenantId == null) {
            return null;
        }
        AgentInstance instance = lambdaQuery()
                .eq(AgentInstance::getTenantId, tenantId)
                .eq(AgentInstance::getInstanceRole, InstanceRole.from(role).value())
                .orderByAsc(AgentInstance::getId)
                .last("LIMIT 1")
                .one();
        return instance == null ? null : instanceConverter.toVO(instance);
    }

    @Override
    public InstanceVO ensureProjectRouter(Long tenantId) {
        Long effectiveTenant = tenantId != null ? tenantId : TenantContext.get();
        return projectRouterProvisioner.ensure(effectiveTenant);
    }

    @Override
    public KeyedList<Long, String> instanceNames(Collection<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return KeyedList.empty();
        }
        List<Long> distinctIds = ids.stream().filter(Objects::nonNull).distinct().toList();
        if (distinctIds.isEmpty()) {
            return KeyedList.empty();
        }
        TenantScope previousScope = TenantScopeHolder.get();
        Long previousTenantId = TenantContext.get();
        try {
            TenantScopeHolder.clear();
            TenantContext.clear();
            List<KeyedValue<Long, String>> entries = new ArrayList<>();
            for (AgentInstance instance : getBaseMapper().selectBatchIds(distinctIds)) {
                if (instance != null && instance.getId() != null) {
                    entries.add(new KeyedValue<>(instance.getId(), instance.getName()));
                }
            }
            return KeyedList.fromEntries(entries);
        } finally {
            if (previousTenantId != null) {
                TenantContext.set(previousTenantId);
            }
            if (previousScope != null) {
                TenantScopeHolder.start(previousScope);
            }
        }
    }

    @Override
    public InstanceVO getInstance(Long id) {
        AgentInstance instance = requireInstance(id);
        assertReadable(instance);
        return instanceConverter.toVO(instance);
    }

    @Override
    public InstanceVO getInstanceShared(Long id) {
        // Internal cross-user read within the current tenant scope. Public reads go through
        // getInstance(id), which enforces personal/shared ownership.
        TenantScope previous = TenantScopeHolder.get();
        try {
            TenantScope widened = ResourceScopeContext.widenForSharedRead(previous);
            if (widened != null) {
                TenantScopeHolder.start(widened);
            } else {
                TenantScopeHolder.clear();
            }
            AgentInstance instance = id == null ? null : getById(id);
            if (instance == null) {
                throw new BizException(InstanceErrorCode.INSTANCE_NOT_FOUND);
            }
            return instanceConverter.toVO(instance);
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    @Override
    public InstanceVO getWritableInstance(Long id) {
        AgentInstance instance = requireInstance(id);
        assertWritable(instance);
        return instanceConverter.toVO(instance);
    }

    @Override
    public List<InstanceVO> listInstances(String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        log.debug("listInstances called: keyword='{}', startTime={}, endTime={}", keyword, startTime, endTime);
        List<AgentInstance> instances = lambdaQuery()
                .eq(AgentInstance::getOwnerScope, ResourceScope.USER)
                .eq(AgentInstance::getCreatedBy, personal.username())
                .eq(AgentInstance::getTenantId, personal.tenantId())
                .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value())
                .eq(AgentInstance::getUsageKind, InstanceUsageKind.ASSISTANT.value())
                .and(w -> w.isNull(AgentInstance::getBusinessType)
                        .or().ne(AgentInstance::getBusinessType, BUSINESS_TYPE_APPLICATION))
                .eq(AgentInstance::getStatus, INSTANCE_STATUS_ENABLED)
                .isNotNull(AgentInstance::getModelRouteId)
                .like(keyword != null && !keyword.isBlank(), AgentInstance::getName, keyword)
                .ge(startTime != null, AgentInstance::getCreatedAt, startTime)
                .le(endTime != null, AgentInstance::getCreatedAt, endTime)
                .orderByDesc(AgentInstance::getCreatedAt)
                .list();
        log.debug("listInstances result: {} rows", instances.size());
        return instances.stream().map(instanceConverter::toVO).toList();
    }

    @Override
    public IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        return pageInstances(page, size, keyword, startTime, endTime, null, null);
    }

    @Override
    public IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime,
                                           LocalDateTime endTime, String instanceRole) {
        return pageInstances(page, size, keyword, startTime, endTime, instanceRole, null);
    }

    @Override
    public IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime,
                                           LocalDateTime endTime, String instanceRole, String scope) {
        String resolvedScope = resolveListScope(scope);
        var query = lambdaQuery()
                .eq(AgentInstance::getUsageKind, InstanceUsageKind.ASSISTANT.value())
                .and(w -> w.isNull(AgentInstance::getBusinessType)
                        .or().ne(AgentInstance::getBusinessType, BUSINESS_TYPE_APPLICATION))
                .like(keyword != null && !keyword.isBlank(), AgentInstance::getName, keyword)
                .ge(startTime != null, AgentInstance::getCreatedAt, startTime)
                .le(endTime != null, AgentInstance::getCreatedAt, endTime);
        if (ResourceScope.USER.equals(resolvedScope)) {
            PersonalScope personal = ResourceAccessPolicy.personalScope();
            query.eq(AgentInstance::getOwnerScope, ResourceScope.USER)
                    .eq(AgentInstance::getCreatedBy, personal.username())
                    .eq(AgentInstance::getTenantId, personal.tenantId())
                    .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value());
        } else if (ResourceScope.ENTERPRISE.equals(resolvedScope)) {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            Long enterpriseRootId = requireCurrentEnterpriseRoot(current);
            ResourceAccessPolicy.assertEnterpriseShared(ResourceScope.ENTERPRISE,
                    enterpriseRootId, enterpriseRootId, false);
            if (!ResourceAccessPolicy.hasManagePermission(PermissionCodes.INSTANCE_TENANT)) {
                throw forbidden("Management permission is required for enterprise shared instances");
            }
            String requestedRole = instanceRole == null || instanceRole.isBlank()
                    ? ALL_ROLES : instanceRole.trim().toUpperCase(Locale.ROOT);
            boolean allRoles = ALL_ROLES.equals(requestedRole);
            query.eq(AgentInstance::getOwnerScope, ResourceScope.ENTERPRISE)
                    .eq(AgentInstance::getTenantId, enterpriseRootId)
                    .eq(!allRoles, AgentInstance::getInstanceRole,
                            allRoles ? null : InstanceRole.normalize(requestedRole));
        } else {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.INSTANCE_TENANT);
            if (!current.isPlatform()) {
                throw forbidden("Platform instances require a platform context");
            }
            String requestedRole = instanceRole == null || instanceRole.isBlank()
                    ? ALL_ROLES : instanceRole.trim().toUpperCase(Locale.ROOT);
            boolean allRoles = ALL_ROLES.equals(requestedRole);
            query.eq(AgentInstance::getOwnerScope, ResourceScope.PLATFORM)
                    .eq(AgentInstance::getTenantId, current.currentTenantId())
                    .eq(!allRoles, AgentInstance::getInstanceRole,
                            allRoles ? null : InstanceRole.normalize(requestedRole));
        }
        query.orderByDesc(AgentInstance::getCreatedAt);
        Page<AgentInstance> result = query.page(new Page<>(page, size));
        return result.convert(instanceConverter::toVO);
    }

    private static String resolveListScope(String rawScope) {
        if (rawScope == null || rawScope.isBlank()) {
            return ResourceScope.USER;
        }
        String value = rawScope.trim().toUpperCase(Locale.ROOT);
        if (ResourceScope.USER.equals(value)
                || ResourceScope.ENTERPRISE.equals(value)
                || ResourceScope.PLATFORM.equals(value)) {
            return value;
        }
        throw forbidden("Unsupported instance scope: " + value);
    }

    @Override
    public List<InstanceVO> listAccessibleChatInstances() {
        Map<Long, InstanceVO> merged = new LinkedHashMap<>();
        addChatInstancesSafely(merged, ResourceScope.USER, null);
        addChatInstancesSafely(merged, ResourceScope.ENTERPRISE, null);
        return new ArrayList<>(merged.values());
    }

    private void addChatInstancesSafely(Map<Long, InstanceVO> target, String scope, String owner) {
        try {
            List<InstanceVO> instances = listChatInstances(scope, owner);
            if (instances == null) {
                return;
            }
            for (InstanceVO instance : instances) {
                if (instance != null && instance.getId() != null) {
                    target.putIfAbsent(instance.getId(), instance);
                }
            }
        } catch (BizException e) {
            log.debug("Skipping chat instance scope {} for current context: {}", scope, e.getMessage());
        }
    }

    @Override
    public List<InstanceVO> listChatInstances(String ownerScope, String ownerUsername) {
        String resolvedScope = resolveChatListScope(ownerScope);
        var query = lambdaQuery()
                .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value())
                .eq(AgentInstance::getUsageKind, InstanceUsageKind.ASSISTANT.value())
                .and(w -> w.isNull(AgentInstance::getBusinessType)
                        .or().ne(AgentInstance::getBusinessType, BUSINESS_TYPE_APPLICATION))
                .eq(AgentInstance::getStatus, INSTANCE_STATUS_ENABLED)
                .isNotNull(AgentInstance::getModelRouteId)
                .orderByAsc(AgentInstance::getName)
                .orderByAsc(AgentInstance::getId);
        if (ResourceScope.USER.equals(resolvedScope)) {
            PersonalScope personal = ResourceAccessPolicy.personalScope();
            if (ownerUsername != null && !ownerUsername.isBlank()
                    && !personal.username().equals(ownerUsername.trim())) {
                throw forbidden("Personal instances are only visible to their owner");
            }
            query.eq(AgentInstance::getOwnerScope, ResourceScope.USER)
                    .eq(AgentInstance::getCreatedBy, personal.username())
                    .eq(AgentInstance::getTenantId, personal.tenantId());
        } else if (ResourceScope.ENTERPRISE.equals(resolvedScope)) {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            Long enterpriseRootId = requireCurrentEnterpriseRoot(current);
            ResourceAccessPolicy.assertEnterpriseShared(ResourceScope.ENTERPRISE,
                    enterpriseRootId, enterpriseRootId, false);
            query.eq(AgentInstance::getOwnerScope, ResourceScope.ENTERPRISE)
                    .eq(AgentInstance::getTenantId, enterpriseRootId);
        } else {
            TenantScope current = ResourceAccessPolicy.requireCurrentTenantScope();
            ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.INSTANCE_TENANT);
            if (!current.isPlatform()) {
                throw forbidden("Platform instances require a platform context");
            }
            query.eq(AgentInstance::getOwnerScope, ResourceScope.PLATFORM)
                    .eq(AgentInstance::getTenantId, current.currentTenantId());
        }
        return query.last("LIMIT " + CANDIDATE_LIMIT)
                .list()
                .stream()
                .map(instanceConverter::toVO)
                .toList();
    }

    private static String resolveChatListScope(String rawScope) {
        if (rawScope == null || rawScope.isBlank()) {
            return ResourceScope.USER;
        }
        String value = rawScope.trim().toUpperCase(Locale.ROOT);
        if (ResourceScope.USER.equals(value)
                || ResourceScope.ENTERPRISE.equals(value)
                || ResourceScope.PLATFORM.equals(value)) {
            return value;
        }
        throw forbidden("Unsupported instance scope: " + value);
    }

    @Override
    public InstanceVO setModelRoute(Long id, Long modelRouteId) {
        AgentInstance instance = requireInstance(id);
        assertWritable(instance);
        assertRouteBindingAllowed(instance.getOwnerScope(), instance.getTenantId(),
                modelRouteId, null, true);
        if (modelRouteId != null) {
            ModelRouteVO route = requireRoute(modelRouteId);
            if (route.getApiKeyConfigured() != null && !route.getApiKeyConfigured()) {
                throw new BizException(InstanceErrorCode.ROUTE_NO_API_KEY);
            }
        }
        instance.setModelRouteId(modelRouteId);
        updateById(instance);
        return instanceConverter.toVO(instance);
    }

    @Override
    public List<InstanceVO> listLatestNInstances(int n) {
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        int limit = Math.min(Math.max(n, 1), 32);
        List<AgentInstance> instances = lambdaQuery()
                .eq(AgentInstance::getOwnerScope, ResourceScope.USER)
                .eq(AgentInstance::getCreatedBy, personal.username())
                .eq(AgentInstance::getTenantId, personal.tenantId())
                .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value())
                .eq(AgentInstance::getUsageKind, InstanceUsageKind.ASSISTANT.value())
                .and(w -> w.isNull(AgentInstance::getBusinessType)
                        .or().ne(AgentInstance::getBusinessType, BUSINESS_TYPE_APPLICATION))
                .orderByDesc(AgentInstance::getCreatedAt)
                .last("LIMIT " + limit)
                .list();
        return instances.stream().map(instanceConverter::toVO).toList();
    }
}
