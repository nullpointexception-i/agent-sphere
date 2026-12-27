package com.buukle.agent.capability.mcp.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.capability.mcp.domain.CapabilityMcp;
import com.buukle.agent.capability.mcp.domain.CapabilityMcpFollow;
import com.buukle.agent.capability.mcp.domain.CapabilityMcpHub;
import com.buukle.agent.capability.mcp.dtvo.enums.McpCapabilityEnum;
import com.buukle.agent.capability.mcp.dtvo.vo.McpHubVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpPublishStateVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpToolInfoVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.exception.CapabilityMcpErrorCode;
import com.buukle.agent.capability.mcp.repository.McpFollowMapper;
import com.buukle.agent.capability.mcp.repository.McpHubMapper;
import com.buukle.agent.capability.mcp.repository.McpMapper;
import com.buukle.agent.capability.mcp.service.McpHubService;
import com.buukle.agent.capability.mcp.service.converter.CapabilityMcpConverter;
import com.buukle.agent.capability.mcp.service.mcp.McpTransportClient;
import com.buukle.agent.capability.mcp.service.mcp.McpTransportFactory;
import com.buukle.agent.capability.mcp.spi.McpHubSpi;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * MCP Hub with two library levels: PLATFORM (platform tenant, global) and
 * ENTERPRISE (enterprise root tenant, visible to the enterprise and its organizations).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class McpHubServiceImpl implements McpHubService, McpHubSpi {

    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final List<String> HUB_SCOPE_KINDS = List.of(
            ResourceScope.PLATFORM, ResourceScope.ENTERPRISE);
    private static final String HUB_ADMIN_PERMISSION = PermissionCodes.INSTANCE_TENANT;
    private static final Long PLATFORM_TENANT_ID_VALUE = TenantKind.PLATFORM_TENANT_ID;
    private static final String PUBLISH_SCOPE_INVALID = "Hub publish scope must be PLATFORM or ENTERPRISE";

    private final McpMapper mcpMapper;
    private final McpHubMapper hubMapper;
    private final McpFollowMapper followMapper;
    private final TenantScopeSpi tenantScopeSpi;
    private final CapabilityMcpConverter converter;
    private final McpTransportFactory mcpTransportFactory;

    // ==================== publish ====================

    @Override
    @Transactional
    public McpHubVO publish(Long mcpId, String publishScope) {
        CapabilityMcp mcp = requireOwnedMcp(mcpId);
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        PublishTarget target = resolvePublishTarget(publishScope);
        Long tenantId = target.tenantId();
        CapabilityMcpHub hub = findBySource(tenantId, mcpId);
        boolean created = hub == null;
        if (created) {
            hub = new CapabilityMcpHub();
            hub.setTenantId(tenantId);
            hub.setSourceMcpId(mcpId);
            hub.setVersion(1);
            hub.setInstallCount(0);
            hub.setFollowCount(0);
            hub.setCreatedBy(operator);
        } else {
            hub.setVersion(next(hub.getVersion()));
        }
        hub.setScopeKind(target.scopeKind());
        hub.setStatus(STATUS_ACTIVE);
        hub.setPublisherUserId(AuthContext.getUserId());
        hub.setName(mcp.getName());
        hub.setDescription(mcp.getDescription());
        hub.setServerUrl(mcp.getServerUrl());
        hub.setServerType(mcp.getServerType());
        // The published snapshot keeps the auth config; it is only exposed through the hub entry.
        hub.setAuthConfig(mcp.getAuthConfig());
        hub.setToolDefinitions(mcp.getToolDefinitions());
        hub.setCompressEnabled(Boolean.TRUE.equals(mcp.getCompressEnabled()));
        hub.setAccessMode(mcp.getAccessMode());
        hub.setSecurityLevel(mcp.getSecurityLevel());
        hub.setApprovalScope(mcp.getApprovalScope());
        hub.setUpdatedBy(operator);
        hub.setUpdatedAt(LocalDateTime.now());
        if (created) {
            hubMapper.insert(hub);
        } else {
            hubMapper.updateById(hub);
        }
        return enrich(List.of(hub)).get(0);
    }

    @Override
    @Transactional
    public void withdraw(Long mcpId) {
        CapabilityMcp mcp = requireOwnedMcp(mcpId);
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        List<CapabilityMcpHub> hubs = findActiveHubsBySource(mcp.getId());
        for (CapabilityMcpHub hub : hubs) {
            hubMapper.deleteById(hub.getId());
            stopAutoUpdateForHub(hub.getId(), operator);
        }
    }

    @Override
    public McpPublishStateVO publishState(Long mcpId) {
        CapabilityMcp mcp = requireOwnedMcp(mcpId);
        McpPublishStateVO state = new McpPublishStateVO();
        state.setMcpId(mcp.getId());
        CapabilityMcpHub hub = findLatestActiveHubBySource(mcp.getId());
        boolean published = hub != null;
        state.setPublished(published);
        state.setHasUnpublished(false);
        if (hub != null) {
            state.setHubMcpId(hub.getId());
            state.setHubVersion(hub.getVersion());
            state.setScopeKind(hub.getScopeKind());
            state.setHasUnpublished(hasUnpublished(mcp, hub));
        }
        return state;
    }

    private PublishTarget resolvePublishTarget(String requestedScope) {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        String raw = requestedScope == null ? null : requestedScope.trim();
        String resolved;
        if (raw == null || raw.isEmpty()) {
            resolved = isPlatformContext(scope) ? ResourceScope.PLATFORM : ResourceScope.ENTERPRISE;
        } else {
            resolved = raw.toUpperCase(Locale.ROOT);
        }
        if (ResourceScope.PLATFORM.equals(resolved)) {
            ResourceAccessPolicy.assertPlatformAdmin(HUB_ADMIN_PERMISSION);
            return new PublishTarget(ResourceScope.PLATFORM, PLATFORM_TENANT_ID_VALUE);
        }
        if (ResourceScope.ENTERPRISE.equals(resolved)) {
            Long enterpriseId = resolveEnterpriseRootId(scope);
            if (enterpriseId == null) {
                throw new BizException(CommonErrorCode.FORBIDDEN,
                        "Enterprise library publish requires an enterprise context");
            }
            return new PublishTarget(ResourceScope.ENTERPRISE, enterpriseId);
        }
        throw new BizException(CommonErrorCode.PARAM_INVALID, PUBLISH_SCOPE_INVALID);
    }

    private record PublishTarget(String scopeKind, Long tenantId) {
    }

    // ==================== browse ====================

    @Override
    public IPage<McpHubVO> pageHubMcps(int page, int size, String keyword) {
        return pageHubMcps(page, size, keyword, null);
    }

    @Override
    public IPage<McpHubVO> pageHubMcps(int page, int size, String keyword, String scopeKind) {
        Page<CapabilityMcpHub> p = new Page<>(Math.max(1, page), Math.max(1, size));
        String normalizedScope = normalizeScopeFilter(scopeKind);
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        Long enterpriseRootId = resolveEnterpriseRootId(scope);
        LambdaQueryWrapper<CapabilityMcpHub> qw = Wrappers.<CapabilityMcpHub>lambdaQuery()
                .eq(CapabilityMcpHub::getStatus, STATUS_ACTIVE)
                .like(keyword != null && !keyword.isBlank(), CapabilityMcpHub::getName,
                        keyword == null ? null : keyword.trim())
                .orderByDesc(CapabilityMcpHub::getUpdatedAt)
                .orderByDesc(CapabilityMcpHub::getId);
        applyHubVisibility(qw, enterpriseRootId);
        if (normalizedScope != null) {
            qw.eq(CapabilityMcpHub::getScopeKind, normalizedScope);
        }
        IPage<CapabilityMcpHub> rows = hubMapper.selectPage(p, qw);
        Page<McpHubVO> result = new Page<>(rows.getCurrent(), rows.getSize(), rows.getTotal());
        result.setRecords(enrich(rows.getRecords()));
        return result;
    }

    @Override
    public McpHubVO getHub(Long hubId) {
        CapabilityMcpHub hub = requireVisibleHub(hubId);
        return enrich(List.of(hub)).get(0);
    }

    @Override
    public List<McpHubVO> listFollowed() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return List.of();
        }
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        List<Long> hubIds = followMapper.selectList(Wrappers.<CapabilityMcpFollow>lambdaQuery()
                        .eq(CapabilityMcpFollow::getUserId, userId))
                .stream().map(CapabilityMcpFollow::getHubMcpId).distinct().toList();
        if (hubIds.isEmpty()) {
            return List.of();
        }
        List<CapabilityMcpHub> hubs = hubMapper.selectBatchIds(hubIds).stream()
                .filter(h -> isVisibleHub(h, scope))
                .toList();
        return enrich(hubs);
    }

    // ==================== follow / install ====================

    @Override
    @Transactional
    public void follow(Long hubId) {
        CapabilityMcpHub hub = requireVisibleHub(hubId);
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        CapabilityMcpFollow existing = followMapper.selectOne(
                Wrappers.<CapabilityMcpFollow>lambdaQuery()
                        .eq(CapabilityMcpFollow::getUserId, userId)
                        .eq(CapabilityMcpFollow::getHubMcpId, hubId)
                        .last("LIMIT 1"));
        if (existing != null) {
            return;
        }
        CapabilityMcpFollow follow = new CapabilityMcpFollow();
        follow.setTenantId(ResourceAccessPolicy.requireCurrentTenantId());
        follow.setUserId(userId);
        follow.setHubMcpId(hubId);
        follow.setCreatedAt(LocalDateTime.now());
        followMapper.insert(follow);
        hubMapper.update(null, Wrappers.<CapabilityMcpHub>lambdaUpdate()
                .eq(CapabilityMcpHub::getId, hub.getId())
                .setSql("follow_count = COALESCE(follow_count, 0) + 1"));
    }

    @Override
    @Transactional
    public void unfollow(Long hubId) {
        CapabilityMcpHub hub = requireVisibleHub(hubId);
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return;
        }
        int removed = followMapper.delete(Wrappers.<CapabilityMcpFollow>lambdaQuery()
                .eq(CapabilityMcpFollow::getUserId, userId)
                .eq(CapabilityMcpFollow::getHubMcpId, hubId));
        if (removed > 0) {
            hubMapper.update(null, Wrappers.<CapabilityMcpHub>lambdaUpdate()
                    .eq(CapabilityMcpHub::getId, hub.getId())
                    .setSql("follow_count = GREATEST(COALESCE(follow_count, 0) - 1, 0)"));
        }
    }

    @Override
    @Transactional
    public McpVO install(Long hubId, Boolean autoUpdate) {
        CapabilityMcpHub hub = requireVisibleHub(hubId);
        if (isPublisher(hub)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Publisher cannot install their own hub MCP");
        }
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        Long tenantId = ResourceAccessPolicy.requireCurrentTenantId();
        CapabilityMcp copy = new CapabilityMcp();
        copy.setName(uniqueCopyName(hub.getName(), operator, tenantId));
        copy.setDescription(hub.getDescription());
        copy.setServerUrl(hub.getServerUrl());
        copy.setServerType(hub.getServerType());
        copy.setAuthConfig(hub.getAuthConfig());
        copy.setToolDefinitions(hub.getToolDefinitions());
        copy.setStatus(McpCapabilityEnum.STATUS_ENABLED);
        copy.setCompressEnabled(Boolean.TRUE.equals(hub.getCompressEnabled()));
        copy.setAccessMode(hub.getAccessMode());
        copy.setSecurityLevel(hub.getSecurityLevel());
        copy.setApprovalScope(hub.getApprovalScope());
        copy.setHubMcpId(hub.getId());
        copy.setAutoUpdate(Boolean.TRUE.equals(autoUpdate));
        copy.setOriginVersion(versionOf(hub.getVersion()));
        copy.setSyncedAt(LocalDateTime.now());
        copy.setTenantId(tenantId);
        copy.setCreatedBy(operator);
        copy.setUpdatedBy(operator);
        mcpMapper.insert(copy);

        hubMapper.update(null, Wrappers.<CapabilityMcpHub>lambdaUpdate()
                .eq(CapabilityMcpHub::getId, hub.getId())
                .setSql("install_count = COALESCE(install_count, 0) + 1"));
        return converter.toVO(copy);
    }

    @Override
    @Transactional
    public void takedown(Long hubId) {
        if (hubId == null) {
            throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
        }
        CapabilityMcpHub hub = hubMapper.selectById(hubId);
        if (hub == null || !STATUS_ACTIVE.equals(hub.getStatus())) {
            throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
        }
        authorizeHubGovernance(hub);
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        hubMapper.deleteById(hubId);
        stopAutoUpdateForHub(hubId, operator);
    }

    private void authorizeHubGovernance(CapabilityMcpHub hub) {
        if (ResourceScope.PLATFORM.equals(hub.getScopeKind())) {
            ResourceAccessPolicy.assertPlatformAdmin(HUB_ADMIN_PERMISSION);
            if (!PLATFORM_TENANT_ID_VALUE.equals(hub.getTenantId())) {
                throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
            }
            return;
        }
        if (ResourceScope.ENTERPRISE.equals(hub.getScopeKind())) {
            ResourceAccessPolicy.assertEnterpriseShared(
                    ResourceScope.ENTERPRISE, hub.getTenantId(), hub.getTenantId(),
                    HUB_ADMIN_PERMISSION);
            return;
        }
        throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
    }

    // ==================== runtime SPI ====================

    @Override
    public List<McpVO> listHubMcpsByIds(List<Long> hubIds) {
        if (hubIds == null || hubIds.isEmpty()) {
            return List.of();
        }
        TenantScope scope = runtimeScope();
        if (scope == null) {
            return List.of();
        }
        return hubMapper.selectBatchIds(hubIds).stream()
                .filter(h -> isVisibleHub(h, scope))
                .map(this::toMcpVO)
                .toList();
    }

    @Override
    public McpVO getHubMcp(Long hubId) {
        if (hubId == null) {
            return null;
        }
        TenantScope scope = runtimeScope();
        if (scope == null) {
            return null;
        }
        CapabilityMcpHub hub = hubMapper.selectById(hubId);
        if (!isVisibleHub(hub, scope)) {
            return null;
        }
        return toMcpVO(hub);
    }

    @Override
    public boolean isFollowedOrInstalled(Long hubId) {
        if (hubId == null) {
            return false;
        }
        Long userId = AuthContext.getUserId();
        if (userId != null) {
            Long followed = followMapper.selectCount(Wrappers.<CapabilityMcpFollow>lambdaQuery()
                    .eq(CapabilityMcpFollow::getUserId, userId)
                    .eq(CapabilityMcpFollow::getHubMcpId, hubId));
            if (followed != null && followed > 0) {
                return true;
            }
        }
        String username = AuthContext.getUsername();
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        Long tenantId = scope == null ? null : scope.currentTenantId();
        if (username == null || username.isBlank() || tenantId == null) {
            return false;
        }
        Long installed = mcpMapper.selectCount(Wrappers.<CapabilityMcp>lambdaQuery()
                .eq(CapabilityMcp::getCreatedBy, username)
                .eq(CapabilityMcp::getTenantId, tenantId)
                .eq(CapabilityMcp::getHubMcpId, hubId));
        return installed != null && installed > 0;
    }

    @Override
    public List<McpToolInfoVO> listHubTools(Long hubId) {
        McpVO hub = getHubMcp(hubId);
        if (hub == null) {
            return List.of();
        }
        try {
            // Negative cache key: hub ids and local MCP ids are independent sequences.
            McpTransportClient client = mcpTransportFactory.getOrCreateClient(
                    -hub.getId(), hub.getServerUrl(), hub.getServerType(), hub.getAuthConfig());
            return client.listTools();
        } catch (Exception e) {
            log.warn("Failed to list tools for hub MCP id={}: {}", hubId, e.getMessage());
            return List.of();
        }
    }

    @Override
    public McpVO findHubByServerUrl(String serverUrl) {
        if (serverUrl == null || serverUrl.isBlank()) {
            return null;
        }
        TenantScope scope = runtimeScope();
        if (scope == null) {
            return null;
        }
        LambdaQueryWrapper<CapabilityMcpHub> qw = Wrappers.<CapabilityMcpHub>lambdaQuery()
                .eq(CapabilityMcpHub::getStatus, STATUS_ACTIVE)
                .eq(CapabilityMcpHub::getServerUrl, serverUrl)
                .orderByDesc(CapabilityMcpHub::getUpdatedAt)
                .last("LIMIT 1");
        applyHubVisibility(qw, resolveEnterpriseRootId(scope));
        CapabilityMcpHub hub = hubMapper.selectOne(qw);
        return hub == null ? null : toMcpVO(hub);
    }

    // ==================== governance ====================

    private void stopAutoUpdateForHub(Long hubId, String operator) {
        if (hubId == null) {
            return;
        }
        TenantScope savedScope = TenantScopeHolder.get();
        Long savedTenantId = TenantContext.get();
        TenantScopeHolder.clear();
        TenantContext.clear();
        try {
            mcpMapper.update(null, Wrappers.<CapabilityMcp>lambdaUpdate()
                    .eq(CapabilityMcp::getHubMcpId, hubId)
                    .set(CapabilityMcp::getAutoUpdate, false)
                    .set(CapabilityMcp::getUpdatedBy, operator));
        } finally {
            if (savedScope != null) {
                TenantScopeHolder.start(savedScope);
            }
            if (savedTenantId != null) {
                TenantContext.set(savedTenantId);
            }
        }
    }

    // ==================== helpers ====================

    private CapabilityMcp requireOwnedMcp(Long mcpId) {
        CapabilityMcp mcp = mcpId == null ? null : mcpMapper.selectById(mcpId);
        if (mcp == null) {
            throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
        }
        ResourceAccessPolicy.assertPersonalOwnership(ResourceScope.USER,
                mcp.getCreatedBy(), mcp.getTenantId());
        return mcp;
    }

    private CapabilityMcpHub findBySource(Long tenantId, Long mcpId) {
        if (tenantId == null || mcpId == null) {
            return null;
        }
        return hubMapper.selectOne(Wrappers.<CapabilityMcpHub>lambdaQuery()
                .eq(CapabilityMcpHub::getTenantId, tenantId)
                .eq(CapabilityMcpHub::getSourceMcpId, mcpId)
                .last("LIMIT 1"));
    }

    private List<CapabilityMcpHub> findActiveHubsBySource(Long mcpId) {
        if (mcpId == null) {
            return List.of();
        }
        return hubMapper.selectList(Wrappers.<CapabilityMcpHub>lambdaQuery()
                .eq(CapabilityMcpHub::getSourceMcpId, mcpId)
                .in(CapabilityMcpHub::getScopeKind, HUB_SCOPE_KINDS)
                .orderByDesc(CapabilityMcpHub::getUpdatedAt)
                .orderByDesc(CapabilityMcpHub::getId));
    }

    private CapabilityMcpHub findLatestActiveHubBySource(Long mcpId) {
        if (mcpId == null) {
            return null;
        }
        List<CapabilityMcpHub> hubs = hubMapper.selectList(Wrappers.<CapabilityMcpHub>lambdaQuery()
                .eq(CapabilityMcpHub::getSourceMcpId, mcpId)
                .in(CapabilityMcpHub::getScopeKind, HUB_SCOPE_KINDS)
                .orderByDesc(CapabilityMcpHub::getUpdatedAt)
                .orderByDesc(CapabilityMcpHub::getId)
                .last("LIMIT 1"));
        return hubs == null || hubs.isEmpty() ? null : hubs.get(0);
    }

    private CapabilityMcpHub requireVisibleHub(Long hubId) {
        if (hubId == null) {
            throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
        }
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        CapabilityMcpHub hub = hubMapper.selectById(hubId);
        if (!isVisibleHub(hub, scope)) {
            throw new BizException(CapabilityMcpErrorCode.MCP_NOT_FOUND);
        }
        return hub;
    }

    private TenantScope runtimeScope() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope == null || scope.currentTenantId() == null) {
            return null;
        }
        return scope;
    }

    private boolean isVisibleHub(CapabilityMcpHub hub, TenantScope scope) {
        if (hub == null || !STATUS_ACTIVE.equals(hub.getStatus()) || scope == null) {
            return false;
        }
        if (ResourceScope.PLATFORM.equals(hub.getScopeKind())) {
            return PLATFORM_TENANT_ID_VALUE.equals(hub.getTenantId());
        }
        if (ResourceScope.ENTERPRISE.equals(hub.getScopeKind())) {
            Long enterpriseRootId = resolveEnterpriseRootId(scope);
            return enterpriseRootId != null && enterpriseRootId.equals(hub.getTenantId());
        }
        return false;
    }

    private void applyHubVisibility(LambdaQueryWrapper<CapabilityMcpHub> qw, Long enterpriseRootId) {
        qw.and(w -> {
            w.and(p -> p.eq(CapabilityMcpHub::getScopeKind, ResourceScope.PLATFORM)
                    .eq(CapabilityMcpHub::getTenantId, PLATFORM_TENANT_ID_VALUE));
            if (enterpriseRootId != null) {
                w.or(p -> p.eq(CapabilityMcpHub::getScopeKind, ResourceScope.ENTERPRISE)
                        .eq(CapabilityMcpHub::getTenantId, enterpriseRootId));
            }
        });
    }

    private String normalizeScopeFilter(String scopeKind) {
        if (scopeKind == null || scopeKind.isBlank()) {
            return null;
        }
        String normalized = scopeKind.trim().toUpperCase(Locale.ROOT);
        if (!HUB_SCOPE_KINDS.contains(normalized)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Hub scope filter must be PLATFORM or ENTERPRISE");
        }
        return normalized;
    }

    private static boolean isPlatformContext(TenantScope scope) {
        return scope.isPlatform()
                || (scope.tenantKind() == null
                && PLATFORM_TENANT_ID_VALUE.equals(scope.currentTenantId()));
    }

    private Long resolveEnterpriseRootId(TenantScope scope) {
        if (scope == null) {
            return null;
        }
        Long current = scope.currentTenantId();
        if (current == null || PLATFORM_TENANT_ID_VALUE.equals(current) || scope.isPlatform()) {
            return null;
        }
        if (scope.isEnterprise()) {
            return current;
        }
        if (scope.enterpriseId() != null) {
            return scope.enterpriseId();
        }
        List<Long> ancestors = tenantScopeSpi == null ? null : tenantScopeSpi.ancestorTenantIds(current);
        Long rootCandidate = null;
        if (ancestors != null) {
            for (Long ancestor : ancestors) {
                if (ancestor != null && !PLATFORM_TENANT_ID_VALUE.equals(ancestor)) {
                    rootCandidate = ancestor;
                }
            }
        }
        return rootCandidate;
    }

    private boolean isPublisher(CapabilityMcpHub hub) {
        Long userId = AuthContext.getUserId();
        if (hub.getPublisherUserId() != null && userId != null) {
            return Objects.equals(userId, hub.getPublisherUserId());
        }
        String username = AuthContext.getUsername();
        if (username == null || username.isBlank()) {
            return false;
        }
        CapabilityMcp source = hub.getSourceMcpId() == null ? null
                : mcpMapper.selectById(hub.getSourceMcpId());
        if (source != null) {
            return Objects.equals(username, source.getCreatedBy());
        }
        return Objects.equals(username, hub.getCreatedBy());
    }

    private List<McpHubVO> enrich(List<CapabilityMcpHub> hubs) {
        if (hubs == null || hubs.isEmpty()) {
            return List.of();
        }
        String username = AuthContext.getUsername();
        Long userId = AuthContext.getUserId();
        Set<Long> hubIds = hubs.stream().map(CapabilityMcpHub::getId)
                .filter(Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));

        Set<Long> followed = Collections.emptySet();
        if (userId != null && !hubIds.isEmpty()) {
            followed = followMapper.selectList(Wrappers.<CapabilityMcpFollow>lambdaQuery()
                            .eq(CapabilityMcpFollow::getUserId, userId)
                            .in(CapabilityMcpFollow::getHubMcpId, hubIds))
                    .stream().map(CapabilityMcpFollow::getHubMcpId).collect(Collectors.toSet());
        }

        Map<Long, CapabilityMcp> installed = Collections.emptyMap();
        if (username != null && !hubIds.isEmpty()) {
            Long tenantId = ResourceAccessPolicy.requireCurrentTenantId();
            installed = mcpMapper.selectList(Wrappers.<CapabilityMcp>lambdaQuery()
                            .eq(CapabilityMcp::getTenantId, tenantId)
                            .eq(CapabilityMcp::getCreatedBy, username)
                            .in(CapabilityMcp::getHubMcpId, hubIds))
                    .stream()
                    .filter(m -> m.getHubMcpId() != null)
                    .collect(Collectors.toMap(CapabilityMcp::getHubMcpId, Function.identity(),
                            (a, b) -> a));
        }

        List<Long> sourceIds = hubs.stream().map(CapabilityMcpHub::getSourceMcpId)
                .filter(Objects::nonNull).distinct().toList();
        Map<Long, CapabilityMcp> sources = sourceIds.isEmpty() ? Collections.emptyMap()
                : mcpMapper.selectBatchIds(sourceIds).stream()
                        .collect(Collectors.toMap(CapabilityMcp::getId, Function.identity(),
                                (a, b) -> a));

        List<McpHubVO> result = new ArrayList<>(hubs.size());
        for (CapabilityMcpHub hub : hubs) {
            McpHubVO vo = toVO(hub);
            CapabilityMcp source = hub.getSourceMcpId() == null ? null : sources.get(hub.getSourceMcpId());
            CapabilityMcp copy = installed.get(hub.getId());
            boolean mine = (hub.getPublisherUserId() != null
                    && Objects.equals(userId, hub.getPublisherUserId()))
                    || (source != null
                        ? Objects.equals(username, source.getCreatedBy())
                        : Objects.equals(username, hub.getCreatedBy()));
            vo.setMine(mine);
            vo.setFollowed(followed.contains(hub.getId()));
            vo.setInstalledMcpId(copy == null ? null : copy.getId());
            result.add(vo);
        }
        return result;
    }

    private McpHubVO toVO(CapabilityMcpHub hub) {
        McpHubVO vo = new McpHubVO();
        vo.setId(hub.getId());
        vo.setTenantId(hub.getTenantId());
        vo.setScopeKind(hub.getScopeKind());
        vo.setSourceMcpId(hub.getSourceMcpId());
        vo.setPublisherUserId(hub.getPublisherUserId());
        vo.setPublisherName(hub.getCreatedBy());
        vo.setName(hub.getName());
        vo.setDescription(hub.getDescription());
        vo.setServerUrl(hub.getServerUrl());
        vo.setServerType(hub.getServerType());
        vo.setAuthConfig(hub.getAuthConfig());
        vo.setToolDefinitions(hub.getToolDefinitions());
        vo.setCompressEnabled(Boolean.TRUE.equals(hub.getCompressEnabled()));
        vo.setAccessMode(hub.getAccessMode());
        vo.setSecurityLevel(hub.getSecurityLevel());
        vo.setApprovalScope(hub.getApprovalScope());
        vo.setVersion(hub.getVersion());
        vo.setSourceVersion(hub.getSourceVersion());
        vo.setInstallCount(hub.getInstallCount());
        vo.setFollowCount(hub.getFollowCount());
        vo.setCreatedAt(hub.getCreatedAt() == null ? null : hub.getCreatedAt().format(DTF));
        vo.setUpdatedAt(hub.getUpdatedAt() == null ? null : hub.getUpdatedAt().format(DTF));
        return vo;
    }

    private McpVO toMcpVO(CapabilityMcpHub hub) {
        McpVO vo = new McpVO();
        vo.setId(hub.getId());
        vo.setName(hub.getName());
        vo.setDescription(hub.getDescription());
        vo.setServerUrl(hub.getServerUrl());
        vo.setServerType(hub.getServerType());
        vo.setAuthConfig(hub.getAuthConfig());
        vo.setToolDefinitions(hub.getToolDefinitions());
        vo.setStatus(McpCapabilityEnum.STATUS_ENABLED);
        vo.setCompressEnabled(Boolean.TRUE.equals(hub.getCompressEnabled()));
        vo.setAccessMode(hub.getAccessMode());
        vo.setSecurityLevel(hub.getSecurityLevel());
        vo.setApprovalScope(hub.getApprovalScope());
        vo.setHubMcpId(hub.getId());
        vo.setHubVersion(hub.getVersion());
        vo.setOriginVersion(hub.getVersion());
        return vo;
    }

    private String uniqueCopyName(String base, String operator, Long tenantId) {
        String name = base == null || base.isBlank() ? "MCP" : base;
        String candidate = name.length() > 56 ? name.substring(0, 56) : name;
        if (countByName(candidate, operator, tenantId) == 0) {
            return candidate;
        }
        for (int i = 2; i < 100; i++) {
            String suffix = " (" + i + ")";
            String next = (candidate.length() + suffix.length() > 64
                    ? candidate.substring(0, 64 - suffix.length()) : candidate) + suffix;
            if (countByName(next, operator, tenantId) == 0) {
                return next;
            }
        }
        return candidate + "-" + System.currentTimeMillis();
    }

    private long countByName(String name, String operator, Long tenantId) {
        return mcpMapper.selectCount(Wrappers.<CapabilityMcp>lambdaQuery()
                .eq(CapabilityMcp::getTenantId, tenantId)
                .eq(CapabilityMcp::getCreatedBy, operator)
                .eq(CapabilityMcp::getName, name));
    }

    private static boolean hasUnpublished(CapabilityMcp mcp, CapabilityMcpHub hub) {
        return mcp.getUpdatedAt() != null && hub.getUpdatedAt() != null
                && mcp.getUpdatedAt().isAfter(hub.getUpdatedAt());
    }

    private static int versionOf(Integer version) {
        return version == null ? 0 : version;
    }

    private static int next(Integer version) {
        return versionOf(version) + 1;
    }
}
