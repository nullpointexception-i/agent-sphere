package com.buukle.agent.capability.skill.service.impl;

import com.buukle.agent.capability.skill.domain.CapabilitySkill;
import com.buukle.agent.capability.skill.domain.CapabilitySkillHub;
import com.buukle.agent.capability.skill.dtvo.dto.CreateSkillDTO;
import com.buukle.agent.capability.skill.dtvo.enums.SkillCapabilityEnum;
import com.buukle.agent.capability.skill.dtvo.enums.SkillSyncOutcome;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;
import com.buukle.agent.capability.skill.exception.CapabilitySkillErrorCode;
import com.buukle.agent.capability.skill.repository.SkillHubMapper;
import com.buukle.agent.capability.skill.repository.SkillMapper;
import com.buukle.agent.capability.skill.service.CapabilitySkillService;
import com.buukle.agent.capability.skill.service.converter.CapabilitySkillConverter;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.PersonalScope;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Primary
public class CapabilitySkillServiceImpl extends ServiceImpl<SkillMapper, CapabilitySkill> implements CapabilitySkillService {
    private final CapabilitySkillConverter capabilitySkillConverter;
    private final SkillHubMapper skillHubMapper;

    /** Operator used when auto-update syncs hub content (background tasks have no user context). */
    private static final String AUTO_UPDATE_OPERATOR = "skill-auto-update";
    private static final List<String> HUB_SCOPE_KINDS = List.of(
            ResourceScope.PLATFORM, ResourceScope.ENTERPRISE);

    @Override
    public SkillVO createSkill(CreateSkillDTO dto) {
        return createSkill(dto, null);
    }

    @Override
    public SkillVO createSkill(CreateSkillDTO dto, String createdBy) {
        validateDefinition(dto.getDefinition());
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        String creator = resolveActor(createdBy, scope.username(),
                "Cannot create a skill for another user");
        CapabilitySkill skill = capabilitySkillConverter.toDO(dto);
        skill.setVersion(1);
        skill.setTenantId(scope.tenantId());
        skill.setCreatedBy(creator);
        skill.setUpdatedBy(creator);
        save(skill);
        return capabilitySkillConverter.toVO(skill);
    }

    @Override
    public SkillVO getSkill(Long id) {
        return capabilitySkillConverter.toVO(requireOwnedSkill(id));
    }

    @Override
    public SkillVO getSkillForRuntime(Long id) {
        CapabilitySkill skill = withSharedRead(() -> id == null ? null : getById(id));
        if (skill == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        return capabilitySkillConverter.toVO(skill);
    }

    @Override
    public SkillVO updateSkill(Long id, CreateSkillDTO dto) {
        return updateSkill(id, dto, null);
    }

    @Override
    public SkillVO updateSkill(Long id, CreateSkillDTO dto, String updatedBy) {
        validateDefinition(dto.getDefinition());
        CapabilitySkill existing = requireOwnedSkill(id);
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        String actor = resolveActor(updatedBy, scope.username(),
                "Cannot update a skill as another user");
        CapabilitySkill skill = capabilitySkillConverter.toDO(dto);
        skill.setId(id);
        // Preserve the existing status: updating content must not reset DISABLED back to ENABLED
        skill.setStatus(existing.getStatus());
        // A content update counts as a new version: installed copies compare origin_version against it to trigger auto-update
        skill.setVersion(existing.getVersion() != null ? existing.getVersion() + 1 : 1);
        skill.setTenantId(existing.getTenantId());
        skill.setCreatedBy(existing.getCreatedBy());
        skill.setUpdatedBy(actor);
        updateById(skill);
        return capabilitySkillConverter.toVO(skill);
    }

    @Override
    public void deleteSkill(Long id) {
        requireOwnedSkill(id);
        removeById(id);
    }

    @Override
    public void batchDeleteSkill(java.util.List<Long> ids) {
        if (ids == null || ids.isEmpty()) return;
        for (Long id : ids) {
            requireOwnedSkill(id);
        }
        removeByIds(ids);
    }

    @Override
    public List<SkillVO> listSkills(String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        log.debug("listSkills called: keyword='{}', startTime={}, endTime={}", keyword, startTime, endTime);
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        List<CapabilitySkill> list = lambdaQuery()
                .eq(CapabilitySkill::getTenantId, scope.tenantId())
                .eq(CapabilitySkill::getCreatedBy, scope.username())
                .like(keyword != null && !keyword.isBlank(), CapabilitySkill::getName, keyword)
                .ge(startTime != null, CapabilitySkill::getCreatedAt, startTime)
                .le(endTime != null, CapabilitySkill::getCreatedAt, endTime)
                .orderByDesc(CapabilitySkill::getCreatedAt)
                .list();
        log.debug("listSkills result: {} rows", list.size());
        List<SkillVO> vos = list.stream().map(capabilitySkillConverter::toVO).collect(Collectors.toList());
        attachHubState(list, vos);
        return vos;
    }

    @Override
    public IPage<SkillVO> pageSkills(int page, int size, String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        Page<CapabilitySkill> p = lambdaQuery()
                .eq(CapabilitySkill::getTenantId, scope.tenantId())
                .eq(CapabilitySkill::getCreatedBy, scope.username())
                .like(keyword != null && !keyword.isBlank(), CapabilitySkill::getName, keyword)
                .ge(startTime != null, CapabilitySkill::getCreatedAt, startTime)
                .le(endTime != null, CapabilitySkill::getCreatedAt, endTime)
                .orderByDesc(CapabilitySkill::getCreatedAt)
                .page(new Page<>(page, size));
        List<SkillVO> vos = p.getRecords().stream()
                .map(capabilitySkillConverter::toVO).collect(Collectors.toList());
        attachHubState(p.getRecords(), vos);
        Page<SkillVO> result = new Page<>(p.getCurrent(), p.getSize(), p.getTotal());
        result.setRecords(vos);
        return result;
    }

    /** One extra query for the page: publish state shown by the "my skills" badges. */
    private void attachHubState(List<CapabilitySkill> skills, List<SkillVO> vos) {
        if (skills == null || skills.isEmpty() || vos == null || vos.isEmpty()) {
            return;
        }
        List<Long> ids = skills.stream().map(CapabilitySkill::getId).toList();
        Map<Long, CapabilitySkillHub> hubs = skillHubMapper.selectList(
                        Wrappers.<CapabilitySkillHub>lambdaQuery()
                                .in(CapabilitySkillHub::getSourceSkillId, ids)
                                .in(CapabilitySkillHub::getScopeKind, HUB_SCOPE_KINDS))
                .stream()
                .collect(Collectors.toMap(CapabilitySkillHub::getSourceSkillId, h -> h, (a, b) -> a));
        for (int i = 0; i < skills.size() && i < vos.size(); i++) {
            SkillVO vo = vos.get(i);
            CapabilitySkillHub hub = hubs.get(skills.get(i).getId());
            if (hub == null) {
                vo.setHasUnpublished(false);
                continue;
            }
            vo.setHubSkillId(hub.getId());
            vo.setHubVersion(hub.getVersion());
            vo.setPublishedVersion(hub.getSourceVersion());
            vo.setHasUnpublished((skills.get(i).getVersion() == null ? 0 : skills.get(i).getVersion())
                    > (hub.getSourceVersion() == null ? 0 : hub.getSourceVersion()));
        }
    }

    @Override
    public SkillVO updateStatus(Long id, String status) {
        CapabilitySkill skill = requireOwnedSkill(id);
        SkillCapabilityEnum.assertValidStatus(status);
        skill.setStatus(status);
        updateById(skill);
        return capabilitySkillConverter.toVO(skill);
    }

    @Override
    public void batchUpdateStatus(java.util.List<Long> ids, String status) {
        if (ids == null || ids.isEmpty()) {
            return;
        }
        SkillCapabilityEnum.assertValidStatus(status);
        for (Long id : ids) {
            requireOwnedSkill(id);
        }
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        lambdaUpdate()
                .in(CapabilitySkill::getId, ids)
                .eq(CapabilitySkill::getTenantId, scope.tenantId())
                .eq(CapabilitySkill::getCreatedBy, scope.username())
                .set(CapabilitySkill::getStatus, status)
                .update();
    }

    @Override
    public List<SkillVO> listSkillsByIds(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        return lambdaQuery()
                .eq(CapabilitySkill::getTenantId, scope.tenantId())
                .eq(CapabilitySkill::getCreatedBy, scope.username())
                .in(CapabilitySkill::getId, ids)
                .list().stream().map(capabilitySkillConverter::toVO).toList();
    }

    @Override
    public SkillVO setAutoUpdate(Long id, boolean enabled) {
        CapabilitySkill skill = requireOwnedSkill(id);
        if (skill.getHubSkillId() == null) {
            // Only installed hub copies have a hub entry to follow.
            throw new BizException(CapabilitySkillErrorCode.SKILL_FORBIDDEN,
                    "Original skills do not support auto-update");
        }
        skill.setAutoUpdate(enabled);
        updateById(skill);
        return capabilitySkillConverter.toVO(skill);
    }

    @Override
    public SkillSyncOutcome syncWithOutcome(CapabilitySkill copy) {
        if (copy.getHubSkillId() == null) {
            // Legacy copies created before the hub snapshot model have no hub entry to follow.
            return SkillSyncOutcome.NOT_PUBLIC;
        }
        return syncFromHub(copy);
    }

    /**
     * Installed copy of a hub entry: the hub has its own monotonically increasing version,
     * independent of the local source skill. Content is copied from the hub snapshot, the hub
     * row itself is never modified, and origin_version acts as the optimistic lock.
     */
    private SkillSyncOutcome syncFromHub(CapabilitySkill copy) {
        CapabilitySkillHub hub = skillHubMapper.selectById(copy.getHubSkillId());
        if (hub == null) {
            return SkillSyncOutcome.SOURCE_GONE;
        }
        if (!HUB_SCOPE_KINDS.contains(hub.getScopeKind())) {
            return SkillSyncOutcome.SOURCE_GONE;
        }
        int hubVersion = hub.getVersion() != null ? hub.getVersion() : 1;
        int originVersion = copy.getOriginVersion() != null ? copy.getOriginVersion() : 1;
        if (hubVersion <= originVersion) {
            return SkillSyncOutcome.VERSION_NOT_AHEAD;
        }
        boolean updated = lambdaUpdate()
                .eq(CapabilitySkill::getId, copy.getId())
                .eq(CapabilitySkill::getOriginVersion, copy.getOriginVersion())
                .set(CapabilitySkill::getName, hub.getName())
                .set(CapabilitySkill::getDescription, hub.getDescription())
                .set(CapabilitySkill::getDefinition, hub.getDefinition())
                .set(CapabilitySkill::getOriginVersion, hubVersion)
                .set(CapabilitySkill::getSyncedAt, LocalDateTime.now())
                .set(CapabilitySkill::getSyncedFromVersion, hubVersion)
                .set(CapabilitySkill::getUpdatedBy, AUTO_UPDATE_OPERATOR)
                .update();
        return updated ? SkillSyncOutcome.UPDATED : SkillSyncOutcome.CONCURRENT_UPDATE;
    }

    @Override
    public boolean syncFromOrigin(CapabilitySkill copy) {
        return syncWithOutcome(copy) == SkillSyncOutcome.UPDATED;
    }

    @Override
    public void stopAutoUpdateForHub(Long hubSkillId, Long sourceSkillId, String operator) {
        if (hubSkillId == null && sourceSkillId == null) {
            return;
        }
        String actor = operator != null && !operator.isBlank() ? operator : AUTO_UPDATE_OPERATOR;
        TenantScope savedScope = TenantScopeHolder.get();
        Long savedTenantId = TenantContext.get();
        TenantScopeHolder.clear();
        TenantContext.clear();
        try {
            lambdaUpdate()
                    .and(w -> {
                        if (hubSkillId != null) {
                            w.eq(CapabilitySkill::getHubSkillId, hubSkillId);
                        }
                        if (sourceSkillId != null) {
                            if (hubSkillId != null) {
                                w.or();
                            }
                            w.eq(CapabilitySkill::getOriginSkillId, sourceSkillId);
                        }
                    })
                    .set(CapabilitySkill::getAutoUpdate, false)
                    .set(CapabilitySkill::getUpdatedBy, actor)
                    .update();
        } finally {
            if (savedScope != null) {
                TenantScopeHolder.start(savedScope);
            }
            if (savedTenantId != null) {
                TenantContext.set(savedTenantId);
            }
        }
    }

    /** Resolves and validates an internal explicit actor against the authenticated user. */
    private String resolveActor(String explicitActor, String currentUsername, String deniedMessage) {
        if (explicitActor == null || explicitActor.isBlank()) {
            return currentUsername;
        }
        String actor = explicitActor.trim();
        if (!Objects.equals(actor, currentUsername)) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_FORBIDDEN, deniedMessage);
        }
        return actor;
    }

    private static <T> T withSharedRead(Supplier<T> supplier) {
        TenantScope previous = TenantScopeHolder.get();
        TenantScope widened = ResourceScopeContext.widenForSharedRead(
                TenantScopeHolder.currentOrFallback());
        if (widened != null) {
            TenantScopeHolder.start(widened);
        }
        try {
            return supplier.get();
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    private CapabilitySkill requireOwnedSkill(Long id) {
        CapabilitySkill skill = id == null ? null : getById(id);
        if (skill == null) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_NOT_FOUND);
        }
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        if (!Objects.equals(scope.username(), skill.getCreatedBy())
                || !Objects.equals(scope.tenantId(), skill.getTenantId())) {
            throw new BizException(CapabilitySkillErrorCode.SKILL_FORBIDDEN,
                    "Not allowed to operate on another user's skill");
        }
        return skill;
    }

    /** Validates definition on create/update (invalid input yields a clear error instead of being silently dropped). */
    private void validateDefinition(String definition) {
        // Shares the canonical validation in common: JSON shape + promptTemplate structure (# / ## stepN / ### stepN.M).
        // Both the UI form and the agent skill tool go through this service, so this is the single enforcement point.
        String error = com.buukle.agent.common.skill.SkillTemplateValidator.validate(definition);
        if (error != null) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID, error);
        }
    }
}
