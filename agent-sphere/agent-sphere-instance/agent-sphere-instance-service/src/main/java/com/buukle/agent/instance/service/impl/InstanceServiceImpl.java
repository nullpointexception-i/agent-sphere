package com.buukle.agent.instance.service.impl;


import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.constant.CompletionProtocol;
import com.buukle.agent.common.constant.GroupRouterPrompt;
import com.buukle.agent.common.constant.OwnerScope;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.ProjectRouterPrompt;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.event.InstanceDeletedEvent;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.AvatarGenerator;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceEnum;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.exception.InstanceErrorCode;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.service.InstanceService;
import com.buukle.agent.instance.service.converter.InstanceConverter;
import com.buukle.agent.model.spi.RouteSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class InstanceServiceImpl extends ServiceImpl<InstanceMapper, AgentInstance> implements InstanceService {
    private static final String INSTANCE_STATUS_ENABLED = "ENABLED";
    private static final int CANDIDATE_LIMIT = 200;

    private final InstanceConverter instanceConverter;
    private final RouteSpi routeSpi;
    private final ApplicationEventPublisher eventPublisher;
    private final ProjectRouterProvisioner projectRouterProvisioner;

    @Override
    public InstanceVO createInstance(CreateInstanceDTO dto) {
        assertOwnerScopeContext(dto.getOwnerScope());
        prepareImage(dto);
        AgentInstance instance = instanceConverter.toDO(dto);
        save(instance);
        return instanceConverter.toVO(instance);
    }

    private void assertOwnerScopeContext(String rawScope) {
        String scope = ResourceScope.normalize(rawScope);
        if (!ResourceScope.isShared(scope)) {
            return;
        }
        if (AuthContext.isSuperAdmin()) {
            return;
        }
        if (!AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Cannot create a shared instance");
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null || current.tenantKind() == null) {
            return;
        }
        String kind = TenantKind.normalize(current.tenantKind());
        if (ResourceScope.ENTERPRISE.equals(scope) && !TenantKind.ENTERPRISE.equals(kind)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Enterprise instances require an enterprise context");
        }
        if (ResourceScope.ORGANIZATION.equals(scope) && !TenantKind.ORGANIZATION.equals(kind)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Organization instances require an organization context");
        }
        if (ResourceScope.PLATFORM.equals(scope) && !TenantKind.PLATFORM.equals(kind)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Platform instances require the platform context");
        }
    }

    @Override
    public InstanceVO createManagedInstance(CreateInstanceDTO dto, String ownerUsername) {
        prepareImage(dto);
        AgentInstance instance = instanceConverter.toDO(dto);
        if (ownerUsername != null && !ownerUsername.isBlank()) {
            instance.setCreatedBy(ownerUsername);
            instance.setUpdatedBy(ownerUsername);
        }
        save(instance);
        return instanceConverter.toVO(instance);
    }

    private static void prepareImage(CreateInstanceDTO dto) {
        if (dto.getImage() == null || dto.getImage().isBlank()) {
            dto.setImage(AvatarGenerator.generateBase64());
            return;
        }
        byte[] decoded = java.util.Base64.getDecoder().decode(
                dto.getImage().contains(",") ? dto.getImage().split(",")[1] : dto.getImage());
        if (decoded.length > 2 * 1024 * 1024) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID,
                    "Image too large, max 2MB");
        }
    }

    @Override
    public InstanceVO updateInstance(Long id, CreateInstanceDTO dto) {
        requireOwnership(id);
        AgentInstance existing = getById(id);
        if (existing == null) {
            throw new BizException(InstanceErrorCode.INSTANCE_NOT_FOUND);
        }
        if (dto.getImage() != null && !dto.getImage().isBlank()) {
            byte[] decoded = java.util.Base64.getDecoder().decode(dto.getImage().contains(",") ? dto.getImage().split(",")[1] : dto.getImage());
            if (decoded.length > 2 * 1024 * 1024) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID, "Image too large, max 2MB");
            }
        }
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
        AgentInstance saved = getById(id);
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
        requireOwnership(id);
        if (baseMapper.countAsCurrent(id) > 0) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID,
                    "The current tenant instance cannot be deleted");
        }
        removeById(id);
        eventPublisher.publishEvent(new InstanceDeletedEvent(id));
    }

    @Override
    @Transactional
    public void batchDeleteInstances(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return;
        for (Long id : ids) {
            requireOwnership(id);
            if (baseMapper.countAsCurrent(id) > 0) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID,
                        "The current tenant instance cannot be deleted");
            }
        }
        removeByIds(ids);
        for (Long id : ids) {
            eventPublisher.publishEvent(new InstanceDeletedEvent(id));
        }
    }

    private void requireOwnership(Long id) {
        if (com.buukle.agent.common.context.AuthContext.isSuperAdmin()) {
            return;
        }
        AgentInstance existing = getById(id);
        if (existing == null) {
            throw new BizException(InstanceErrorCode.INSTANCE_NOT_FOUND);
        }
        String ownerScope = ResourceScope.normalize(existing.getOwnerScope());
        if (ResourceScope.isShared(ownerScope)) {
            if (!com.buukle.agent.common.context.AuthContext.hasPermission(
                    com.buukle.agent.common.constant.PermissionCodes.INSTANCE_TENANT)) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                        "Cannot operate on a shared instance");
            }
            TenantScope current = TenantScopeHolder.currentOrFallback();
            if (current != null && current.tenantKind() != null) {
                String kind = TenantKind.normalize(current.tenantKind());
                if (ResourceScope.ENTERPRISE.equals(ownerScope)) {
                    if (!TenantKind.ENTERPRISE.equals(kind)
                            || !java.util.Objects.equals(
                                    current.enterpriseId(), existing.getTenantId())) {
                        throw new BizException(
                                com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                                "Enterprise instances can only be maintained in their enterprise context");
                    }
                    return;
                }
                if (ResourceScope.ORGANIZATION.equals(ownerScope)) {
                    if (!TenantKind.ORGANIZATION.equals(kind)
                            || !java.util.Objects.equals(
                                    current.currentTenantId(), existing.getTenantId())) {
                        throw new BizException(
                                com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                                "Organization instances can only be maintained in their organization context");
                    }
                    return;
                }
                if (ResourceScope.PLATFORM.equals(ownerScope)
                        && !TenantKind.PLATFORM.equals(kind)) {
                    throw new BizException(
                            com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                            "Platform instances can only be maintained in the platform context");
                }
            }
            // Legacy TENANT resources or requests without tenant metadata keep the old admin rule.
            return;
        }
        String owner = com.buukle.agent.common.context.AuthContext.getUsername();
        if (!java.util.Objects.equals(owner, existing.getCreatedBy())) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN, "Cannot operate on another user's instance");
        }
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
    public InstanceVO getInstance(Long id) {
        AgentInstance instance = getById(id);
        if (instance == null) throw new BizException(InstanceErrorCode.INSTANCE_NOT_FOUND);
        return instanceConverter.toVO(instance);
    }

    @Override
    public InstanceVO getInstanceShared(Long id) {
        TenantScope previous = TenantScopeHolder.get();
        try {
            TenantScopeHolder.clear();
            return getInstance(id);
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    @Override
    public List<InstanceVO> listInstances(String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        log.info("listInstances called: keyword='{}', startTime={}, endTime={}", keyword, startTime, endTime);
        List<AgentInstance> instances = lambdaQuery()
                .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value())
                .like(keyword != null && !keyword.isBlank(), AgentInstance::getName, keyword)
                .ge(startTime != null, AgentInstance::getCreatedAt, startTime)
                .le(endTime != null, AgentInstance::getCreatedAt, endTime)
                .orderByDesc(AgentInstance::getCreatedAt)
                .list();
        log.info("listInstances result: {} rows", instances.size());
        return instances.stream().map(instanceConverter::toVO).toList();
    }

    @Override
    public IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        return pageInstances(page, size, keyword, startTime, endTime, null);
    }

    @Override
    public IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime,
                                           LocalDateTime endTime, String instanceRole) {
        return pageInstances(page, size, keyword, startTime, endTime, instanceRole, null);
    }

    @Override
    public IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime,
                                           LocalDateTime endTime, String instanceRole, String scope) {
        TenantScope currentScope = TenantScopeHolder.currentOrFallback();
        String resolvedScope = ResourceScope.resolveRequested(
                scope, currentScope == null ? null : currentScope.tenantKind());
        boolean sharedScope = OwnerScope.isTenant(resolvedScope);
        String requestedRole = instanceRole == null || instanceRole.isBlank()
                ? (sharedScope ? "ALL" : InstanceRole.CHAT.value()) : instanceRole.trim().toUpperCase();
        boolean allRoles = "ALL".equals(requestedRole);
        String role = allRoles ? null : InstanceRole.normalize(requestedRole);
        TenantScope previousScope = TenantScopeHolder.get();
        try {
            // Shared resources belong to the owner scope, not to one creator: the audit view
            // must not be narrowed by the self-only created_by filter and must see inherited scopes.
            if (sharedScope) {
                TenantScope widened = ResourceScopeContext.widenForSharedRead(currentScope);
                if (widened != null) {
                    TenantScopeHolder.start(widened);
                }
            }
            var query = lambdaQuery()
                    .eq(!allRoles, AgentInstance::getInstanceRole, role)
                    .like(keyword != null && !keyword.isBlank(), AgentInstance::getName, keyword)
                    .ge(startTime != null, AgentInstance::getCreatedAt, startTime)
                    .le(endTime != null, AgentInstance::getCreatedAt, endTime)
                    .orderByDesc(AgentInstance::getCreatedAt);
            if (sharedScope) {
                if (ResourceScope.LEGACY_TENANT.equals(resolvedScope)) {
                    query.in(AgentInstance::getOwnerScope, ResourceScope.sharedScopes());
                } else {
                    query.eq(AgentInstance::getOwnerScope, resolvedScope);
                }
                Long ownerTenantId = ResourceScopeContext.ownerTenantIdFor(resolvedScope, currentScope);
                if (ownerTenantId != null) {
                    query.eq(AgentInstance::getTenantId, ownerTenantId);
                }
            } else {
                query.eq(AgentInstance::getOwnerScope, OwnerScope.USER);
            }
            Page<AgentInstance> p = query.page(new Page<>(page, size));
            return p.convert(instanceConverter::toVO);
        } finally {
            if (previousScope == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previousScope);
            }
        }
    }

    @Override
    public List<InstanceVO> listChatInstances(String ownerScope, String ownerUsername) {
        boolean tenantScope = OwnerScope.isTenant(ownerScope);
        TenantScope previous = TenantScopeHolder.get();
        TenantScope current = TenantScopeHolder.currentOrFallback();
        boolean widenSelfOnly = current != null
                && (tenantScope || (current.selfOnly() && ownerUsername != null && !ownerUsername.isBlank()
                && !ownerUsername.equals(current.username())));
        try {
            if (tenantScope) {
                TenantScope widened = ResourceScopeContext.widenForSharedRead(current);
                if (widened != null) {
                    TenantScopeHolder.start(widened);
                }
            } else if (widenSelfOnly) {
                TenantScopeHolder.start(new TenantScope(
                        current.userId(), current.username(), current.currentTenantId(),
                        current.visibleTenantIds(), false,
                        current.manageableTenantIds(), current.subtreeVisible()));
            }
            var query = lambdaQuery()
                    .in(tenantScope, AgentInstance::getOwnerScope, ResourceScope.sharedScopes())
                    .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value())
                    .eq(AgentInstance::getStatus, INSTANCE_STATUS_ENABLED)
                    .isNotNull(AgentInstance::getModelRouteId)
                    .orderByAsc(AgentInstance::getName)
                    .orderByAsc(AgentInstance::getId);
            if (!tenantScope) {
                query.eq(AgentInstance::getOwnerScope, OwnerScope.USER)
                        .eq(ownerUsername != null && !ownerUsername.isBlank(),
                                AgentInstance::getCreatedBy, ownerUsername);
            }
            return query.last("LIMIT " + CANDIDATE_LIMIT)
                    .list()
                    .stream()
                    .map(instanceConverter::toVO)
                    .toList();
        } finally {
            if (widenSelfOnly || tenantScope) {
                if (previous == null) {
                    TenantScopeHolder.clear();
                } else {
                    TenantScopeHolder.start(previous);
                }
            }
        }
    }

    @Override
    public InstanceVO setModelRoute(Long id, Long modelRouteId) {
        AgentInstance instance = getById(id);
        if (instance == null) throw new BizException(InstanceErrorCode.INSTANCE_NOT_FOUND);
        if (modelRouteId != null) {
            var route = routeSpi.getRoute(modelRouteId);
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
        int limit = Math.min(Math.max(n, 1), 32);
        List<AgentInstance> instances = lambdaQuery()
                .eq(AgentInstance::getInstanceRole, InstanceRole.CHAT.value())
                .orderByDesc(AgentInstance::getCreatedAt)
                .last("LIMIT " + limit)
                .list();
        return instances.stream().map(instanceConverter::toVO).toList();
    }
}
