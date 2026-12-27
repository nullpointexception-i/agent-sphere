package com.buukle.agent.capability.skill.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.capability.skill.domain.CapabilitySkill;
import com.buukle.agent.capability.skill.domain.CapabilitySkillFollow;
import com.buukle.agent.capability.skill.domain.CapabilitySkillHub;
import com.buukle.agent.capability.skill.dtvo.enums.SkillCapabilityEnum;
import com.buukle.agent.capability.skill.dtvo.vo.HubPublishStateVO;
import com.buukle.agent.capability.skill.dtvo.vo.HubSkillVO;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;
import com.buukle.agent.capability.skill.exception.CapabilitySkillErrorCode;
import com.buukle.agent.capability.skill.repository.SkillFollowMapper;
import com.buukle.agent.capability.skill.repository.SkillHubMapper;
import com.buukle.agent.capability.skill.service.CapabilitySkillService;
import com.buukle.agent.capability.skill.service.SkillHubService;
import com.buukle.agent.capability.skill.service.converter.CapabilitySkillConverter;
import com.buukle.agent.capability.skill.service.support.SkillCopyName;
import com.buukle.agent.capability.skill.spi.SkillHubSpi;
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
 * Two-level Skill Hub.
 *
 * <p>Only {@code PLATFORM} (platform tenant, globally visible) and {@code ENTERPRISE}
 * (enterprise root tenant, visible to the enterprise and its organizations) exist.
 *
 * <p>Hub versions only increase: every publish call bumps the hub version by one, including a
 * re-publish of older content. Withdrawing soft-deletes the hub entry and stops auto-updating
 * installed copies while keeping their snapshots.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SkillHubServiceImpl implements SkillHubService, SkillHubSpi {

    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final List<String> HUB_SCOPE_KINDS = List.of(
            ResourceScope.PLATFORM, ResourceScope.ENTERPRISE);
    private static final Long PLATFORM_TENANT_ID_VALUE = TenantKind.PLATFORM_TENANT_ID;
    private static final String HUB_ADMIN_PERMISSION = PermissionCodes.INSTANCE_TENANT;
    private static final String PUBLISH_SCOPE_INVALID = "Hub publish scope must be PLATFORM or ENTERPRISE";

    private final CapabilitySkillService skillService;
    private final SkillHubMapper hubMapper;
    private final SkillFollowMapper followMapper;
    private final TenantScopeSpi tenantScopeSpi;
    private final CapabilitySkillConverter converter;

    // ==================== publish ====================

    @Override
    @Transactional
    public HubSkillVO publish(Long skillId, String publishScope) {
        CapabilitySkill skill = skillId == null ? null : skillService.getById(skillId);
        if (skill == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        assertPersonalOwnership(skill);
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        PublishTarget target = resolvePublishTarget(publishScope);
        Long tenantId = target.tenantId();
        CapabilitySkillHub hub = findBySource(tenantId, skillId);
        boolean created = hub == null;
        if (created) {
            hub = new CapabilitySkillHub();
            hub.setTenantId(tenantId);
            hub.setSourceSkillId(skillId);
            hub.setVersion(1);
            hub.setInstallCount(0);
            hub.setFollowCount(0);
            hub.setCreatedBy(operator);
        } else {
            // Every publish bumps the version, even when content is restored from an older local version.
            hub.setVersion(next(hub.getVersion()));
        }
        hub.setScopeKind(target.scopeKind());
        hub.setPublisherUserId(AuthContext.getUserId());
        hub.setName(skill.getName());
        hub.setDescription(skill.getDescription());
        hub.setDefinition(skill.getDefinition());
        hub.setSourceVersion(skill.getVersion());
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
    public void withdraw(Long skillId) {
        CapabilitySkill skill = skillId == null ? null : skillService.getById(skillId);
        if (skill == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        assertPersonalOwnership(skill);
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        List<CapabilitySkillHub> hubs = findActiveHubsBySource(skillId);
        for (CapabilitySkillHub hub : hubs) {
            hubMapper.deleteById(hub.getId());
            skillService.stopAutoUpdateForHub(hub.getId(), skillId, operator);
        }
    }

    @Override
    public HubPublishStateVO publishState(Long skillId) {
        CapabilitySkill skill = skillId == null ? null : skillService.getById(skillId);
        if (skill == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        assertPersonalOwnership(skill);
        CapabilitySkillHub hub = findLatestActiveHubBySource(skillId);

        HubPublishStateVO state = new HubPublishStateVO();
        state.setSkillId(skillId);
        state.setPublished(hub != null);
        state.setLocalVersion(skill.getVersion());
        if (hub != null) {
            state.setHubSkillId(hub.getId());
            state.setHubVersion(hub.getVersion());
            state.setScopeKind(hub.getScopeKind());
            state.setHasUnpublished(versionOf(skill.getVersion()) > versionOf(hub.getSourceVersion()));
        } else {
            state.setHasUnpublished(false);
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
    public IPage<HubSkillVO> pageHubSkills(int page, int size, String keyword) {
        return pageHubSkills(page, size, keyword, null);
    }

    @Override
    public IPage<HubSkillVO> pageHubSkills(int page, int size, String keyword, String scopeKind) {
        Page<CapabilitySkillHub> p = new Page<>(Math.max(1, page), Math.max(1, size));
        String normalizedScope = normalizeScopeFilter(scopeKind);
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        Long enterpriseRootId = resolveEnterpriseRootId(scope);
        LambdaQueryWrapper<CapabilitySkillHub> qw = Wrappers.<CapabilitySkillHub>lambdaQuery()
                .like(keyword != null && !keyword.isBlank(), CapabilitySkillHub::getName,
                        keyword == null ? null : keyword.trim())
                .orderByDesc(CapabilitySkillHub::getUpdatedAt)
                .orderByDesc(CapabilitySkillHub::getId);
        applyHubVisibility(qw, enterpriseRootId);
        if (normalizedScope != null) {
            qw.eq(CapabilitySkillHub::getScopeKind, normalizedScope);
        }
        IPage<CapabilitySkillHub> rows = hubMapper.selectPage(p, qw);
        List<HubSkillVO> vos = enrich(rows.getRecords());
        Page<HubSkillVO> result = new Page<>(rows.getCurrent(), rows.getSize(), rows.getTotal());
        result.setRecords(vos);
        return result;
    }

    @Override
    public HubSkillVO getHub(Long hubId) {
        CapabilitySkillHub hub = requireVisibleHub(hubId);
        HubSkillVO vo = enrich(List.of(hub)).get(0);
        // The list deliberately omits the (potentially large) definition; the detail view needs it
        // to render promptTemplate/parameters.
        vo.setDefinition(hub.getDefinition());
        return vo;
    }

    @Override
    public List<HubSkillVO> listFollowed() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return List.of();
        }
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        List<Long> hubIds = followMapper.selectList(Wrappers.<CapabilitySkillFollow>lambdaQuery()
                        .eq(CapabilitySkillFollow::getUserId, userId))
                .stream().map(CapabilitySkillFollow::getHubSkillId).distinct().toList();
        if (hubIds.isEmpty()) {
            return List.of();
        }
        List<CapabilitySkillHub> hubs = hubMapper.selectBatchIds(hubIds).stream()
                .filter(h -> isVisibleHub(h, scope))
                .toList();
        List<HubSkillVO> vos = enrich(hubs);
        return vos.stream()
                .sorted((a, b) -> Long.compare(
                        b.getId() == null ? 0L : b.getId(), a.getId() == null ? 0L : a.getId()))
                .toList();
    }

    // ==================== follow / install ====================

    @Override
    @Transactional
    public void follow(Long hubId) {
        CapabilitySkillHub hub = requireVisibleHub(hubId);
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        CapabilitySkillFollow existing = followMapper.selectOne(
                Wrappers.<CapabilitySkillFollow>lambdaQuery()
                        .eq(CapabilitySkillFollow::getUserId, userId)
                        .eq(CapabilitySkillFollow::getHubSkillId, hubId)
                        .last("LIMIT 1"));
        if (existing != null) {
            return;
        }
        CapabilitySkillFollow follow = new CapabilitySkillFollow();
        follow.setTenantId(ResourceAccessPolicy.requireCurrentTenantId());
        follow.setUserId(userId);
        follow.setHubSkillId(hubId);
        follow.setCreatedAt(LocalDateTime.now());
        followMapper.insert(follow);
        hubMapper.update(null, Wrappers.<CapabilitySkillHub>lambdaUpdate()
                .eq(CapabilitySkillHub::getId, hub.getId())
                .setSql("follow_count = COALESCE(follow_count, 0) + 1"));
    }

    @Override
    @Transactional
    public void unfollow(Long hubId) {
        CapabilitySkillHub hub = requireVisibleHub(hubId);
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return;
        }
        int removed = followMapper.delete(Wrappers.<CapabilitySkillFollow>lambdaQuery()
                .eq(CapabilitySkillFollow::getUserId, userId)
                .eq(CapabilitySkillFollow::getHubSkillId, hubId));
        if (removed > 0) {
            hubMapper.update(null, Wrappers.<CapabilitySkillHub>lambdaUpdate()
                    .eq(CapabilitySkillHub::getId, hub.getId())
                    .setSql("follow_count = GREATEST(COALESCE(follow_count, 0) - 1, 0)"));
        }
    }

    @Override
    @Transactional
    public SkillVO install(Long hubId, Boolean autoUpdate) {
        CapabilitySkillHub hub = requireVisibleHub(hubId);
        if (isPublisher(hub)) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_FORBIDDEN,
                    "Publisher cannot install their own hub skill");
        }
        PersonalScope personal = ResourceAccessPolicy.personalScope();
        String operator = personal.username();
        Long tenantId = personal.tenantId();
        String name = SkillCopyName.resolve(hub.getName(),
                candidate -> countByName(candidate, tenantId, operator) > 0);
        int hubVersion = versionOf(hub.getVersion());

        CapabilitySkill copy = new CapabilitySkill();
        copy.setName(name);
        copy.setDescription(hub.getDescription());
        copy.setDefinition(hub.getDefinition());
        copy.setStatus(SkillCapabilityEnum.STATUS_ENABLED);
        copy.setOriginSkillId(hub.getSourceSkillId());
        copy.setHubSkillId(hub.getId());
        copy.setInstallCount(0);
        copy.setVersion(1);
        copy.setOriginVersion(hubVersion);
        copy.setAutoUpdate(Boolean.TRUE.equals(autoUpdate));
        copy.setSyncedAt(LocalDateTime.now());
        copy.setSyncedFromVersion(hubVersion);
        copy.setTenantId(tenantId);
        copy.setCreatedBy(operator);
        copy.setUpdatedBy(operator);
        skillService.save(copy);

        hubMapper.update(null, Wrappers.<CapabilitySkillHub>lambdaUpdate()
                .eq(CapabilitySkillHub::getId, hub.getId())
                .setSql("install_count = COALESCE(install_count, 0) + 1"));
        return converter.toVO(copy);
    }

    @Override
    @Transactional
    public void takedown(Long hubId) {
        if (hubId == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        CapabilitySkillHub hub = hubMapper.selectById(hubId);
        if (hub == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        authorizeHubGovernance(hub);
        String operator = ResourceAccessPolicy.requireCurrentUsername();
        hubMapper.deleteById(hubId);
        skillService.stopAutoUpdateForHub(hubId, hub.getSourceSkillId(), operator);
    }

    private void authorizeHubGovernance(CapabilitySkillHub hub) {
        if (ResourceScope.PLATFORM.equals(hub.getScopeKind())) {
            ResourceAccessPolicy.assertPlatformAdmin(HUB_ADMIN_PERMISSION);
            if (!PLATFORM_TENANT_ID_VALUE.equals(hub.getTenantId())) {
                throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
            }
            return;
        }
        if (ResourceScope.ENTERPRISE.equals(hub.getScopeKind())) {
            ResourceAccessPolicy.assertEnterpriseShared(
                    ResourceScope.ENTERPRISE, hub.getTenantId(), hub.getTenantId(),
                    HUB_ADMIN_PERMISSION);
            return;
        }
        throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
    }

    // ==================== runtime SPI ====================

    @Override
    public List<SkillVO> listHubSkillsByIds(List<Long> hubIds) {
        if (hubIds == null || hubIds.isEmpty()) {
            return List.of();
        }
        TenantScope scope = runtimeScope();
        if (scope == null) {
            return List.of();
        }
        return hubMapper.selectBatchIds(hubIds).stream()
                .filter(h -> isVisibleHub(h, scope))
                .map(this::toSkillVO)
                .toList();
    }

    @Override
    public SkillVO getHubSkill(Long hubId) {
        if (hubId == null) {
            return null;
        }
        TenantScope scope = runtimeScope();
        if (scope == null) {
            return null;
        }
        CapabilitySkillHub hub = hubMapper.selectById(hubId);
        if (!isVisibleHub(hub, scope)) {
            return null;
        }
        return toSkillVO(hub);
    }

    @Override
    public boolean isFollowedOrInstalled(Long hubId) {
        if (hubId == null) {
            return false;
        }
        Long userId = AuthContext.getUserId();
        if (userId != null) {
            Long followed = followMapper.selectCount(Wrappers.<CapabilitySkillFollow>lambdaQuery()
                    .eq(CapabilitySkillFollow::getUserId, userId)
                    .eq(CapabilitySkillFollow::getHubSkillId, hubId));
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
        return skillService.count(Wrappers.<CapabilitySkill>lambdaQuery()
                .eq(CapabilitySkill::getCreatedBy, username)
                .eq(CapabilitySkill::getTenantId, tenantId)
                .eq(CapabilitySkill::getHubSkillId, hubId)) > 0;
    }

    // ==================== helpers ====================

    private void assertPersonalOwnership(CapabilitySkill skill) {
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        if (!Objects.equals(scope.username(), skill.getCreatedBy())
                || !Objects.equals(scope.tenantId(), skill.getTenantId())) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_FORBIDDEN,
                    "Not allowed to operate on another user's skill");
        }
    }

    private TenantScope runtimeScope() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope == null || scope.currentTenantId() == null) {
            return null;
        }
        return scope;
    }

    private boolean isVisibleHub(CapabilitySkillHub hub, TenantScope scope) {
        if (hub == null || scope == null) {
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

    private void applyHubVisibility(LambdaQueryWrapper<CapabilitySkillHub> qw, Long enterpriseRootId) {
        qw.and(w -> {
            w.and(p -> p.eq(CapabilitySkillHub::getScopeKind, ResourceScope.PLATFORM)
                    .eq(CapabilitySkillHub::getTenantId, PLATFORM_TENANT_ID_VALUE));
            if (enterpriseRootId != null) {
                w.or(p -> p.eq(CapabilitySkillHub::getScopeKind, ResourceScope.ENTERPRISE)
                        .eq(CapabilitySkillHub::getTenantId, enterpriseRootId));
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

    private CapabilitySkillHub findBySource(Long tenantId, Long skillId) {
        if (tenantId == null || skillId == null) {
            return null;
        }
        return hubMapper.selectOne(Wrappers.<CapabilitySkillHub>lambdaQuery()
                .eq(CapabilitySkillHub::getTenantId, tenantId)
                .eq(CapabilitySkillHub::getSourceSkillId, skillId)
                .last("LIMIT 1"));
    }

    private List<CapabilitySkillHub> findActiveHubsBySource(Long skillId) {
        if (skillId == null) {
            return List.of();
        }
        return hubMapper.selectList(Wrappers.<CapabilitySkillHub>lambdaQuery()
                .eq(CapabilitySkillHub::getSourceSkillId, skillId)
                .in(CapabilitySkillHub::getScopeKind, HUB_SCOPE_KINDS)
                .orderByDesc(CapabilitySkillHub::getUpdatedAt)
                .orderByDesc(CapabilitySkillHub::getId));
    }

    private CapabilitySkillHub findLatestActiveHubBySource(Long skillId) {
        List<CapabilitySkillHub> hubs = hubMapper.selectList(Wrappers.<CapabilitySkillHub>lambdaQuery()
                .eq(CapabilitySkillHub::getSourceSkillId, skillId)
                .in(CapabilitySkillHub::getScopeKind, HUB_SCOPE_KINDS)
                .orderByDesc(CapabilitySkillHub::getUpdatedAt)
                .orderByDesc(CapabilitySkillHub::getId)
                .last("LIMIT 1"));
        return hubs == null || hubs.isEmpty() ? null : hubs.get(0);
    }

    private CapabilitySkillHub requireVisibleHub(Long hubId) {
        if (hubId == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        CapabilitySkillHub hub = hubMapper.selectById(hubId);
        if (!isVisibleHub(hub, scope)) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        return hub;
    }

    /** The publisher of a hub entry may not install a private copy of their own hub entry. */
    private boolean isPublisher(CapabilitySkillHub hub) {
        Long userId = AuthContext.getUserId();
        if (hub.getPublisherUserId() != null && userId != null) {
            return Objects.equals(userId, hub.getPublisherUserId());
        }
        String username = AuthContext.getUsername();
        if (username == null || username.isBlank()) {
            return false;
        }
        CapabilitySkill source = hub.getSourceSkillId() == null
                ? null : skillService.getById(hub.getSourceSkillId());
        if (source != null) {
            return Objects.equals(username, source.getCreatedBy());
        }
        return Objects.equals(username, hub.getCreatedBy());
    }

    private long countByName(String name, Long tenantId, String operator) {
        QueryWrapper<CapabilitySkill> qw = new QueryWrapper<>();
        qw.eq("name", name)
                .eq("tenant_id", tenantId)
                .eq("created_by", operator);
        return skillService.count(qw);
    }

    /** Batched enrichment so the hub list needs no per-row queries. */
    private List<HubSkillVO> enrich(List<CapabilitySkillHub> hubs) {
        if (hubs == null || hubs.isEmpty()) {
            return List.of();
        }
        String username = AuthContext.getUsername();
        Long userId = AuthContext.getUserId();
        Set<Long> hubIds = hubs.stream().map(CapabilitySkillHub::getId)
                .filter(Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));

        Set<Long> followed = Collections.emptySet();
        if (userId != null && !hubIds.isEmpty()) {
            followed = followMapper.selectList(Wrappers.<CapabilitySkillFollow>lambdaQuery()
                            .eq(CapabilitySkillFollow::getUserId, userId)
                            .in(CapabilitySkillFollow::getHubSkillId, hubIds))
                    .stream().map(CapabilitySkillFollow::getHubSkillId)
                    .collect(Collectors.toSet());
        }

        Map<Long, CapabilitySkill> installed = Collections.emptyMap();
        if (username != null && !hubIds.isEmpty()) {
            Long tenantId = ResourceAccessPolicy.requireCurrentTenantId();
            installed = skillService.list(Wrappers.<CapabilitySkill>lambdaQuery()
                            .eq(CapabilitySkill::getTenantId, tenantId)
                            .eq(CapabilitySkill::getCreatedBy, username)
                            .in(CapabilitySkill::getHubSkillId, hubIds))
                    .stream()
                    .filter(s -> s.getHubSkillId() != null)
                    .filter(s -> Objects.equals(s.getCreatedBy(), username))
                    .collect(Collectors.toMap(CapabilitySkill::getHubSkillId, Function.identity(),
                            (a, b) -> a));
        }

        List<Long> sourceIds = hubs.stream().map(CapabilitySkillHub::getSourceSkillId)
                .filter(Objects::nonNull).distinct().toList();
        Map<Long, CapabilitySkill> sources = sourceIds.isEmpty()
                ? Collections.emptyMap()
                : skillService.listByIds(sourceIds).stream()
                        .collect(Collectors.toMap(CapabilitySkill::getId, Function.identity(),
                                (a, b) -> a));

        List<HubSkillVO> result = new ArrayList<>(hubs.size());
        for (CapabilitySkillHub hub : hubs) {
            HubSkillVO vo = toVO(hub);
            CapabilitySkill source = hub.getSourceSkillId() == null ? null
                    : sources.get(hub.getSourceSkillId());
            CapabilitySkill copy = installed.get(hub.getId());
            boolean ownsSource = source != null && Objects.equals(username, source.getCreatedBy());
            boolean mine = (hub.getPublisherUserId() != null
                    && Objects.equals(userId, hub.getPublisherUserId()))
                    || (source != null
                        ? ownsSource
                        : Objects.equals(username, hub.getCreatedBy()));
            vo.setMine(mine);
            vo.setFollowed(followed.contains(hub.getId()));
            vo.setInstalledSkillId(copy == null ? null : copy.getId());
            vo.setLocalVersion(ownsSource ? source.getVersion() : null);
            vo.setHasUnpublished(ownsSource
                    && versionOf(source.getVersion()) > versionOf(hub.getSourceVersion()));
            result.add(vo);
        }
        return result;
    }

    private HubSkillVO toVO(CapabilitySkillHub hub) {
        HubSkillVO vo = new HubSkillVO();
        vo.setId(hub.getId());
        vo.setTenantId(hub.getTenantId());
        vo.setScopeKind(hub.getScopeKind());
        vo.setSourceSkillId(hub.getSourceSkillId());
        vo.setPublisherUserId(hub.getPublisherUserId());
        vo.setPublisherName(hub.getCreatedBy());
        vo.setName(hub.getName());
        vo.setDescription(hub.getDescription());
        vo.setVersion(hub.getVersion());
        vo.setSourceVersion(hub.getSourceVersion());
        vo.setInstallCount(hub.getInstallCount());
        vo.setFollowCount(hub.getFollowCount());
        vo.setCreatedAt(hub.getCreatedAt() == null ? null : hub.getCreatedAt().format(DTF));
        vo.setUpdatedAt(hub.getUpdatedAt() == null ? null : hub.getUpdatedAt().format(DTF));
        return vo;
    }

    private SkillVO toSkillVO(CapabilitySkillHub hub) {
        SkillVO vo = new SkillVO();
        vo.setId(hub.getId());
        vo.setName(hub.getName());
        vo.setDescription(hub.getDescription());
        vo.setDefinition(hub.getDefinition());
        vo.setStatus(SkillCapabilityEnum.STATUS_ENABLED);
        vo.setVersion(hub.getVersion());
        vo.setCreatedBy(hub.getCreatedBy());
        vo.setUpdatedBy(hub.getUpdatedBy());
        vo.setCreatedAt(hub.getCreatedAt() == null ? null : hub.getCreatedAt().format(DTF));
        vo.setUpdatedAt(hub.getUpdatedAt() == null ? null : hub.getUpdatedAt().format(DTF));
        return vo;
    }

    private static int versionOf(Integer version) {
        return version == null ? 0 : version;
    }

    private static int next(Integer version) {
        return versionOf(version) + 1;
    }
}
