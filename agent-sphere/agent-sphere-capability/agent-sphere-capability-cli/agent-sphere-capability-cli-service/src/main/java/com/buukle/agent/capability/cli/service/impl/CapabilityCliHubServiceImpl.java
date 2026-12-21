package com.buukle.agent.capability.cli.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.domain.CapabilityCliFollow;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import com.buukle.agent.capability.cli.dtvo.constants.CliConstants;
import com.buukle.agent.capability.cli.dtvo.enums.CliCapabilityEnum;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubCliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubPublishStateVO;
import com.buukle.agent.capability.cli.exception.CapabilityCliErrorCode;
import com.buukle.agent.capability.cli.repository.CliFollowMapper;
import com.buukle.agent.capability.cli.repository.CliHubMapper;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.capability.cli.service.CliHubService;
import com.buukle.agent.capability.cli.service.converter.CapabilityCliConverter;
import com.buukle.agent.capability.cli.service.support.CliCopyName;
import com.buukle.agent.capability.cli.spi.CliHubSpi;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.PersonalScope;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * CLI Hub service with two level scopes only (PLATFORM / ENTERPRISE).
 *
 * <p>Enterprise hub rows always live under the enterprise root tenant. Organization users
 * publish and update into that root automatically. Platform hub rows require a platform
 * administrator context.
 */
@Slf4j
@Service
public class CapabilityCliHubServiceImpl implements CliHubService, CliHubSpi {

    private final CapabilityCliService cliService;
    private final CliHubMapper hubMapper;
    private final CliFollowMapper followMapper;
    private final TenantScopeSpi tenantScopeSpi;
    private final CapabilityCliConverter converter;

    @Autowired
    public CapabilityCliHubServiceImpl(CapabilityCliService cliService,
                                       CliHubMapper hubMapper,
                                       CliFollowMapper followMapper,
                                       TenantScopeSpi tenantScopeSpi,
                                       CapabilityCliConverter converter) {
        this.cliService = cliService;
        this.hubMapper = hubMapper;
        this.followMapper = followMapper;
        this.tenantScopeSpi = tenantScopeSpi;
        this.converter = converter;
    }

    /** Convenience constructor for isolated tests without a tenant-scope SPI. */
    public CapabilityCliHubServiceImpl(CapabilityCliService cliService,
                                       CliHubMapper hubMapper,
                                       CliFollowMapper followMapper,
                                       CapabilityCliConverter converter) {
        this(cliService, hubMapper, followMapper, null, converter);
    }

    // ==================== publish ====================

    @Override
    @Transactional
    public HubCliVO publish(Long cliId, String publishScope) {
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        CapabilityCli cli = requireOwnedCli(cliId, personal);
        PublishTarget target = resolvePublishTarget(publishScope);
        String operator = personal.username();
        CapabilityCliHub hub = findBySource(target.tenantId(), cliId);
        boolean created = hub == null;
        LocalDateTime now = LocalDateTime.now();
        if (created) {
            hub = new CapabilityCliHub();
            hub.setTenantId(target.tenantId());
            hub.setSourceCliId(cliId);
            hub.setVersion(1);
            hub.setInstallCount(0);
            hub.setFollowCount(0);
            hub.setStatus(CliConstants.STATUS_ACTIVE);
            hub.setCreatedBy(operator);
            hub.setCreatedAt(now);
        } else {
            hub.setVersion(nextVersion(hub.getVersion()));
            hub.setStatus(CliConstants.STATUS_ACTIVE);
        }
        hub.setScopeKind(target.scopeKind());
        hub.setPublisherUserId(AuthContext.getUserId());
        hub.setName(cli.getName());
        hub.setCommandTemplate(cli.getCommandTemplate());
        hub.setParamSchema(cli.getParamSchema());
        hub.setWorkingDir(cli.getWorkingDir());
        hub.setCompressEnabled(Boolean.TRUE.equals(cli.getCompressEnabled()));
        hub.setAccessMode(cli.getAccessMode());
        hub.setSecurityLevel(cli.getSecurityLevel());
        hub.setApprovalScope(cli.getApprovalScope());
        hub.setSourceVersion(cli.getVersion());
        hub.setUpdatedBy(operator);
        hub.setUpdatedAt(now);
        if (created) {
            hubMapper.insert(hub);
        } else {
            hubMapper.updateById(hub);
        }
        return enrich(List.of(hub)).get(0);
    }

    @Override
    @Transactional
    public void withdraw(Long cliId) {
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        requireOwnedCli(cliId, personal);
        Long hubTenantId = resolveCurrentHubTenantId();
        CapabilityCliHub hub = findBySource(hubTenantId, cliId);
        if (hub == null) {
            return;
        }
        hubMapper.deleteById(hub.getId());
        cliService.update(Wrappers.<CapabilityCli>lambdaUpdate()
                .eq(CapabilityCli::getHubCliId, hub.getId())
                .set(CapabilityCli::getAutoUpdate, false));
    }

    @Override
    public HubPublishStateVO publishState(Long cliId) {
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        CapabilityCli cli = requireOwnedCli(cliId, personal);
        Long hubTenantId = resolveCurrentHubTenantId();
        CapabilityCliHub hub = findBySource(hubTenantId, cliId);
        HubPublishStateVO state = new HubPublishStateVO();
        state.setCliId(cliId);
        state.setPublished(hub != null);
        state.setLocalVersion(cli.getVersion());
        if (hub != null) {
            state.setHubCliId(hub.getId());
            state.setHubVersion(hub.getVersion());
            state.setScopeKind(hub.getScopeKind());
            state.setHasUnpublished(versionOf(cli.getVersion()) > versionOf(hub.getSourceVersion()));
        } else {
            state.setHasUnpublished(false);
        }
        return state;
    }

    private PublishTarget resolvePublishTarget(String requestedScope) {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        String resolved = normalizePublishScope(requestedScope, scope);
        if (ResourceScope.PLATFORM.equals(resolved)) {
            ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.CAPABILITY_CLI_PUBLISH);
            return new PublishTarget(ResourceScope.PLATFORM, TenantKind.PLATFORM_TENANT_ID);
        }
        if (scope.isPlatform()) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Enterprise hub publish requires an enterprise context");
        }
        Long enterpriseId = resolveEnterpriseId(scope);
        if (enterpriseId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Enterprise context is required to publish to the enterprise hub");
        }
        requirePermission(PermissionCodes.CAPABILITY_CLI_PUBLISH);
        return new PublishTarget(ResourceScope.ENTERPRISE, enterpriseId);
    }

    private String normalizePublishScope(String requestedScope, TenantScope scope) {
        if (requestedScope == null || requestedScope.isBlank()) {
            return scope != null && scope.isPlatform() ? ResourceScope.PLATFORM : ResourceScope.ENTERPRISE;
        }
        String value = requestedScope.trim().toUpperCase(Locale.ROOT);
        if (ResourceScope.PLATFORM.equals(value) || ResourceScope.ENTERPRISE.equals(value)) {
            return value;
        }
        throw new BizException(CommonErrorCode.PARAM_INVALID,
                "Hub publish scope must be PLATFORM or ENTERPRISE");
    }

    private record PublishTarget(String scopeKind, Long tenantId) {
    }

    // ==================== browse ====================

    @Override
    public IPage<HubCliVO> pageHubClis(int page, int size, String keyword, String scopeKind) {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        Set<Long> enterpriseTenantIds = visibleEnterpriseTenants(scope);
        String normalizedScope = scopeKind == null ? null : scopeKind.trim().toUpperCase(Locale.ROOT);
        LambdaQueryWrapper<CapabilityCliHub> qw = Wrappers.<CapabilityCliHub>lambdaQuery()
                .in(CapabilityCliHub::getScopeKind, List.of(ResourceScope.PLATFORM, ResourceScope.ENTERPRISE))
                .and(w -> {
                    w.eq(CapabilityCliHub::getScopeKind, ResourceScope.PLATFORM);
                    if (!enterpriseTenantIds.isEmpty()) {
                        w.or(n -> n.eq(CapabilityCliHub::getScopeKind, ResourceScope.ENTERPRISE)
                                .in(CapabilityCliHub::getTenantId, enterpriseTenantIds));
                    }
                })
                .eq(normalizedScope != null, CapabilityCliHub::getScopeKind, normalizedScope)
                .like(keyword != null && !keyword.isBlank(), CapabilityCliHub::getName,
                        keyword == null ? null : keyword.trim())
                .orderByDesc(CapabilityCliHub::getUpdatedAt)
                .orderByDesc(CapabilityCliHub::getId);
        Page<CapabilityCliHub> p = new Page<>(Math.max(1, page), Math.max(1, size));
        IPage<CapabilityCliHub> rows = hubMapper.selectPage(p, qw);
        List<HubCliVO> vos = enrich(rows.getRecords());
        Page<HubCliVO> result = new Page<>(rows.getCurrent(), rows.getSize(), rows.getTotal());
        result.setRecords(vos);
        return result;
    }

    @Override
    public HubCliVO getHub(Long hubId) {
        CapabilityCliHub hub = requireVisibleHub(hubId);
        return enrich(List.of(hub)).get(0);
    }

    @Override
    public List<HubCliVO> listFollowed() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return List.of();
        }
        List<CapabilityCliFollow> follows = followMapper.selectList(Wrappers.<CapabilityCliFollow>lambdaQuery()
                .eq(CapabilityCliFollow::getUserId, userId));
        if (follows == null) {
            return List.of();
        }
        List<Long> hubIds = follows
                .stream().map(CapabilityCliFollow::getHubCliId).filter(Objects::nonNull).distinct().toList();
        if (hubIds.isEmpty()) {
            return List.of();
        }
        List<CapabilityCliHub> hubs = hubMapper.selectByIds(hubIds);
        if (hubs == null || hubs.isEmpty()) {
            return List.of();
        }
        List<CapabilityCliHub> visible = hubs.stream()
                .filter(this::isVisibleHub)
                .sorted((a, b) -> Long.compare(b.getId() == null ? 0L : b.getId(),
                        a.getId() == null ? 0L : a.getId()))
                .toList();
        return enrich(visible);
    }

    // ==================== follow / install ====================

    @Override
    @Transactional
    public void follow(Long hubId) {
        CapabilityCliHub hub = requireVisibleHub(hubId);
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        Long tenantId = ResourceAccessPolicy.requireCurrentTenantId();
        CapabilityCliFollow existing = followMapper.selectOne(
                Wrappers.<CapabilityCliFollow>lambdaQuery()
                        .eq(CapabilityCliFollow::getTenantId, tenantId)
                        .eq(CapabilityCliFollow::getUserId, userId)
                        .eq(CapabilityCliFollow::getHubCliId, hubId)
                        .last("LIMIT 1"));
        if (existing != null) {
            return;
        }
        CapabilityCliFollow follow = new CapabilityCliFollow();
        follow.setTenantId(tenantId);
        follow.setUserId(userId);
        follow.setHubCliId(hubId);
        follow.setCreatedAt(LocalDateTime.now());
        followMapper.insert(follow);
        hubMapper.update(null, Wrappers.<CapabilityCliHub>lambdaUpdate()
                .eq(CapabilityCliHub::getId, hub.getId())
                .setSql("follow_count = COALESCE(follow_count, 0) + 1"));
    }

    @Override
    @Transactional
    public void unfollow(Long hubId) {
        CapabilityCliHub hub = requireVisibleHub(hubId);
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return;
        }
        Long tenantId = ResourceAccessPolicy.requireCurrentTenantId();
        int removed = followMapper.delete(Wrappers.<CapabilityCliFollow>lambdaQuery()
                .eq(CapabilityCliFollow::getTenantId, tenantId)
                .eq(CapabilityCliFollow::getUserId, userId)
                .eq(CapabilityCliFollow::getHubCliId, hubId));
        if (removed > 0) {
            hubMapper.update(null, Wrappers.<CapabilityCliHub>lambdaUpdate()
                    .eq(CapabilityCliHub::getId, hub.getId())
                    .setSql("follow_count = GREATEST(COALESCE(follow_count, 0) - 1, 0)"));
        }
    }

    @Override
    @Transactional
    public CliVO install(Long hubId, Boolean autoUpdate) {
        CapabilityCliHub hub = requireVisibleHub(hubId);
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        if (isPublisher(hub, personal)) {
            throw new BizException(CapabilityCliErrorCode.CLI_FORBIDDEN,
                    "Publisher cannot install their own hub CLI");
        }
        requirePermission(PermissionCodes.CAPABILITY_CLI_INSTALL);
        String operator = personal.username();
        String name = CliCopyName.resolve(hub.getName(),
                candidate -> countByName(candidate, personal) > 0);
        int hubVersion = versionOf(hub.getVersion());
        CapabilityCli copy = new CapabilityCli();
        copy.setName(name);
        copy.setCommandTemplate(hub.getCommandTemplate());
        copy.setParamSchema(hub.getParamSchema());
        copy.setWorkingDir(hub.getWorkingDir());
        copy.setStatus(CliCapabilityEnum.STATUS_ENABLED);
        copy.setCompressEnabled(Boolean.TRUE.equals(hub.getCompressEnabled()));
        copy.setAccessMode(hub.getAccessMode());
        copy.setSecurityLevel(hub.getSecurityLevel());
        copy.setApprovalScope(hub.getApprovalScope());
        copy.setVersion(1);
        copy.setHubCliId(hub.getId());
        copy.setOriginVersion(hubVersion);
        copy.setAutoUpdate(Boolean.TRUE.equals(autoUpdate));
        copy.setSyncedAt(LocalDateTime.now());
        copy.setSyncedFromVersion(hubVersion);
        copy.setTenantId(personal.tenantId());
        copy.setCreatedBy(operator);
        copy.setUpdatedBy(operator);
        cliService.save(copy);
        hubMapper.update(null, Wrappers.<CapabilityCliHub>lambdaUpdate()
                .eq(CapabilityCliHub::getId, hub.getId())
                .setSql("install_count = COALESCE(install_count, 0) + 1"));
        return converter.toVO(copy);
    }

    // ==================== runtime SPI ====================

    @Override
    public List<CliVO> listHubClisByIds(List<Long> hubIds) {
        if (hubIds == null || hubIds.isEmpty()) {
            return List.of();
        }
        List<CapabilityCliHub> hubs = hubMapper.selectByIds(hubIds);
        if (hubs == null || hubs.isEmpty()) {
            return List.of();
        }
        return hubs.stream()
                .filter(this::runtimeVisibleHub)
                .map(converter::toHubCliVO)
                .toList();
    }

    @Override
    public CliVO getHubCli(Long hubId) {
        if (hubId == null) {
            return null;
        }
        CapabilityCliHub hub = hubMapper.selectById(hubId);
        if (hub == null || !runtimeVisibleHub(hub)) {
            return null;
        }
        return converter.toHubCliVO(hub);
    }

    private boolean runtimeVisibleHub(CapabilityCliHub hub) {
        if (!isReadableHubScope(hub.getScopeKind())) {
            return false;
        }
        if (ResourceScope.PLATFORM.equals(hub.getScopeKind())) {
            return true;
        }
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope == null) {
            return true;
        }
        return visibleEnterpriseTenants(scope).contains(hub.getTenantId());
    }

    // ==================== helpers ====================

    private CapabilityCli requireOwnedCli(Long cliId, PersonalScope personal) {
        CapabilityCli cli = cliId == null ? null : cliService.getById(cliId);
        if (cli == null) {
            throw new BizException(CapabilityCliErrorCode.CLI_NOT_FOUND);
        }
        if (!Objects.equals(personal.username(), cli.getCreatedBy())
                || (cli.getTenantId() != null
                    && !Objects.equals(personal.tenantId(), cli.getTenantId()))) {
            throw new BizException(CapabilityCliErrorCode.CLI_FORBIDDEN,
                    "Not allowed to operate on another user's CLI");
        }
        return cli;
    }

    private CapabilityCliHub findBySource(Long tenantId, Long cliId) {
        if (tenantId == null || cliId == null) {
            return null;
        }
        return hubMapper.selectOne(Wrappers.<CapabilityCliHub>lambdaQuery()
                .eq(CapabilityCliHub::getTenantId, tenantId)
                .eq(CapabilityCliHub::getSourceCliId, cliId)
                .last("LIMIT 1"));
    }

    private Long resolveCurrentHubTenantId() {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        if (scope.isPlatform()) {
            return TenantKind.PLATFORM_TENANT_ID;
        }
        return resolveEnterpriseId(scope);
    }

    private Long resolveEnterpriseId(TenantScope scope) {
        if (scope == null) {
            return null;
        }
        if (scope.enterpriseId() != null) {
            return scope.enterpriseId();
        }
        if (scope.isPlatform()) {
            return null;
        }
        if (scope.isEnterprise()) {
            return scope.currentTenantId();
        }
        Long fromAncestors = enterpriseRootFromAncestors(scope.currentTenantId());
        if (fromAncestors != null) {
            return fromAncestors;
        }
        if (scope.isOrganization()) {
            return null;
        }
        return scope.currentTenantId();
    }

    /** Last non-platform ancestor in rootward order is the enterprise root tenant. */
    private Long enterpriseRootFromAncestors(Long tenantId) {
        if (tenantId == null || tenantScopeSpi == null) {
            return null;
        }
        List<Long> ancestors = tenantScopeSpi.ancestorTenantIds(tenantId);
        if (ancestors == null || ancestors.isEmpty()) {
            return null;
        }
        Long candidate = null;
        for (Long id : ancestors) {
            if (id == null) {
                continue;
            }
            if (id == TenantKind.PLATFORM_TENANT_ID) {
                continue;
            }
            candidate = id;
        }
        return candidate;
    }

    private Set<Long> visibleEnterpriseTenants(TenantScope scope) {
        if (scope == null || scope.isPlatform()) {
            return Set.of();
        }
        Long enterpriseId = resolveEnterpriseId(scope);
        if (enterpriseId != null) {
            return Set.of(enterpriseId);
        }
        Long current = scope.currentTenantId();
        if (current != null && tenantScopeSpi != null) {
            List<Long> ancestorIds = tenantScopeSpi.ancestorTenantIds(current);
            if (ancestorIds != null && !ancestorIds.isEmpty()) {
                return new LinkedHashSet<>(ancestorIds);
            }
        }
        return current == null ? Set.of() : Set.of(current);
    }

    private boolean isVisibleHub(CapabilityCliHub hub) {
        if (hub == null || !isReadableHubScope(hub.getScopeKind())) {
            return false;
        }
        if (hub.getStatus() != null && !CliConstants.STATUS_ACTIVE.equals(hub.getStatus())) {
            return false;
        }
        if (ResourceScope.PLATFORM.equals(hub.getScopeKind())) {
            return true;
        }
        if (hub.getTenantId() == null && hub.getScopeKind() == null) {
            return true;
        }
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        return visibleEnterpriseTenants(scope).contains(hub.getTenantId());
    }

    private boolean isReadableHubScope(String scopeKind) {
        return scopeKind == null
                || ResourceScope.PLATFORM.equals(scopeKind)
                || ResourceScope.ENTERPRISE.equals(scopeKind);
    }

    private CapabilityCliHub requireVisibleHub(Long hubId) {
        if (hubId == null) {
            throw new BizException(CapabilityCliErrorCode.CLI_NOT_FOUND);
        }
        CapabilityCliHub hub = hubMapper.selectById(hubId);
        if (hub == null || !isVisibleHub(hub)) {
            throw new BizException(CapabilityCliErrorCode.CLI_NOT_FOUND);
        }
        return hub;
    }

    private boolean isPublisher(CapabilityCliHub hub, PersonalScope personal) {
        Long userId = AuthContext.getUserId();
        if (hub.getPublisherUserId() != null && userId != null) {
            return Objects.equals(userId, hub.getPublisherUserId());
        }
        String username = personal.username();
        if (Objects.equals(username, hub.getCreatedBy())) {
            return true;
        }
        if (hub.getSourceCliId() != null) {
            CapabilityCli source = cliService.getById(hub.getSourceCliId());
            return source != null && Objects.equals(username, source.getCreatedBy());
        }
        return false;
    }

    private long countByName(String name, PersonalScope personal) {
        return cliService.count(Wrappers.<CapabilityCli>lambdaQuery()
                .eq(CapabilityCli::getName, name)
                .eq(CapabilityCli::getTenantId, personal.tenantId())
                .eq(CapabilityCli::getCreatedBy, personal.username()));
    }

    private void requirePermission(String code) {
        if (AuthContext.isSuperAdmin()) {
            return;
        }
        if (code == null || code.isBlank() || !AuthContext.hasPermission(code)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Missing required permission: " + code);
        }
    }

    /** Batched enrichment so the hub list needs no per-row queries. */
    private List<HubCliVO> enrich(List<CapabilityCliHub> hubs) {
        if (hubs == null || hubs.isEmpty()) {
            return List.of();
        }
        String username = AuthContext.getUsername();
        Long userId = AuthContext.getUserId();
        Set<Long> hubIds = hubs.stream().map(CapabilityCliHub::getId)
                .filter(Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));

        Set<Long> followed = Collections.emptySet();
        if (userId != null && !hubIds.isEmpty()) {
            List<CapabilityCliFollow> follows = followMapper.selectList(
                    Wrappers.<CapabilityCliFollow>lambdaQuery()
                            .eq(CapabilityCliFollow::getUserId, userId)
                            .in(CapabilityCliFollow::getHubCliId, hubIds));
            if (follows != null) {
                followed = follows.stream().map(CapabilityCliFollow::getHubCliId)
                        .filter(Objects::nonNull).collect(Collectors.toSet());
            }
        }

        Map<Long, CapabilityCli> installed = Collections.emptyMap();
        if (username != null && !hubIds.isEmpty()) {
            List<CapabilityCli> copies = cliService.list(Wrappers.<CapabilityCli>lambdaQuery()
                    .eq(CapabilityCli::getCreatedBy, username)
                    .in(CapabilityCli::getHubCliId, hubIds));
            if (copies != null) {
                installed = copies.stream()
                        .filter(c -> c.getHubCliId() != null)
                        .filter(c -> Objects.equals(c.getCreatedBy(), username))
                        .collect(Collectors.toMap(CapabilityCli::getHubCliId, Function.identity(),
                                (a, b) -> a));
            }
        }

        List<Long> sourceIds = hubs.stream().map(CapabilityCliHub::getSourceCliId)
                .filter(Objects::nonNull).distinct().toList();
        Map<Long, CapabilityCli> sources = Collections.emptyMap();
        if (!sourceIds.isEmpty()) {
            List<CapabilityCli> loaded = cliService.listByIds(sourceIds);
            if (loaded != null) {
                sources = loaded.stream()
                        .filter(s -> s.getId() != null)
                        .collect(Collectors.toMap(CapabilityCli::getId, Function.identity(),
                                (a, b) -> a));
            }
        }

        List<HubCliVO> result = new ArrayList<>(hubs.size());
        for (CapabilityCliHub hub : hubs) {
            HubCliVO vo = converter.toHubVO(hub);
            CapabilityCli source = hub.getSourceCliId() == null ? null : sources.get(hub.getSourceCliId());
            CapabilityCli copy = installed.get(hub.getId());
            boolean mine = (hub.getPublisherUserId() != null && userId != null
                    && Objects.equals(userId, hub.getPublisherUserId()))
                    || (source != null
                        ? Objects.equals(username, source.getCreatedBy())
                        : Objects.equals(username, hub.getCreatedBy()));
            vo.setMine(mine);
            vo.setFollowed(followed.contains(hub.getId()));
            vo.setInstalledCliId(copy == null ? null : copy.getId());
            boolean ownSource = source != null && Objects.equals(username, source.getCreatedBy());
            vo.setLocalVersion(ownSource ? source.getVersion() : null);
            vo.setHasUnpublished(ownSource
                    && versionOf(source.getVersion()) > versionOf(hub.getSourceVersion()));
            result.add(vo);
        }
        return result;
    }

    private static int versionOf(Integer version) {
        return version == null ? 0 : version;
    }

    private static int nextVersion(Integer version) {
        return versionOf(version) + 1;
    }
}
