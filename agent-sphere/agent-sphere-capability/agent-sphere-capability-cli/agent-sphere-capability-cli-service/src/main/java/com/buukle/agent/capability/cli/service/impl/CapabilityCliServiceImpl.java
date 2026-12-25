package com.buukle.agent.capability.cli.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import com.buukle.agent.capability.cli.dtvo.constants.CliConstants;
import com.buukle.agent.capability.cli.dtvo.dto.CreateCliDTO;
import com.buukle.agent.capability.cli.dtvo.enums.CliCapabilityEnum;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncOutcome;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.exception.CapabilityCliErrorCode;
import com.buukle.agent.capability.cli.repository.CliHubMapper;
import com.buukle.agent.capability.cli.repository.CliMapper;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.capability.cli.service.converter.CapabilityCliConverter;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.PersonalScope;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Supplier;

@Slf4j
@Service
@Primary
public class CapabilityCliServiceImpl extends ServiceImpl<CliMapper, CapabilityCli> implements CapabilityCliService {

    private final CapabilityCliConverter capabilityCliConverter;
    private final CliHubMapper cliHubMapper;

    @Autowired
    public CapabilityCliServiceImpl(CapabilityCliConverter capabilityCliConverter, CliHubMapper cliHubMapper) {
        this.capabilityCliConverter = capabilityCliConverter;
        this.cliHubMapper = cliHubMapper;
    }

    /** Convenience constructor for isolated unit tests that do not need hub state enrichment. */
    public CapabilityCliServiceImpl(CapabilityCliConverter capabilityCliConverter) {
        this(capabilityCliConverter, null);
    }

    @Override
    public CliVO createCli(CreateCliDTO dto) {
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        CapabilityCli cli = capabilityCliConverter.toDO(dto);
        cli.setTenantId(scope.tenantId());
        cli.setCreatedBy(scope.username());
        cli.setUpdatedBy(scope.username());
        cli.setStatus(CliCapabilityEnum.STATUS_ENABLED);
        cli.setVersion(1);
        cli.setAutoUpdate(false);
        save(cli);
        return capabilityCliConverter.toVO(cli);
    }

    @Override
    public CliVO getCli(Long id) {
        CapabilityCli cli = requireOwnedCli(id);
        CliVO vo = capabilityCliConverter.toVO(cli);
        attachHubState(List.of(cli), List.of(vo));
        return vo;
    }

    @Override
    public CliVO getCliForRuntime(Long id) {
        CapabilityCli cli = withSharedRead(() -> id == null ? null : getById(id));
        if (cli == null) {
            throw new BizException(CapabilityCliErrorCode.CLI_NOT_FOUND);
        }
        CliVO vo = capabilityCliConverter.toVO(cli);
        attachHubState(List.of(cli), List.of(vo));
        return vo;
    }

    @Override
    public CliVO updateCli(Long id, CreateCliDTO dto) {
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        CapabilityCli existing = requireOwnedCli(id, scope);
        CapabilityCli cli = capabilityCliConverter.toDO(dto);
        cli.setId(id);
        cli.setTenantId(existing.getTenantId());
        cli.setCreatedBy(existing.getCreatedBy());
        cli.setCreatedAt(existing.getCreatedAt());
        cli.setStatus(existing.getStatus());
        cli.setVersion(nextVersion(existing.getVersion()));
        cli.setHubCliId(existing.getHubCliId());
        cli.setAutoUpdate(existing.getAutoUpdate());
        cli.setOriginVersion(existing.getOriginVersion());
        cli.setSyncedAt(existing.getSyncedAt());
        cli.setSyncedFromVersion(existing.getSyncedFromVersion());
        cli.setUpdatedBy(scope.username());
        updateById(cli);
        CliVO vo = capabilityCliConverter.toVO(cli);
        attachHubState(List.of(cli), List.of(vo));
        return vo;
    }

    @Override
    public void deleteCli(Long id) {
        requireOwnedCli(id);
        removeById(id);
    }

    @Override
    public void batchDeleteCli(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return;
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        for (Long id : ids) {
            requireOwnedCli(id, scope);
        }
        removeByIds(ids);
    }

    @Override
    public List<CliVO> listClis(String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        log.debug("listClis called: keyword='{}', startTime={}, endTime={}", keyword, startTime, endTime);
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        LambdaQueryWrapper<CapabilityCli> qw = Wrappers.<CapabilityCli>lambdaQuery()
                .eq(CapabilityCli::getTenantId, scope.tenantId())
                .eq(CapabilityCli::getCreatedBy, scope.username())
                .like(keyword != null && !keyword.isBlank(), CapabilityCli::getName, keyword)
                .ge(startTime != null, CapabilityCli::getCreatedAt, startTime)
                .le(endTime != null, CapabilityCli::getCreatedAt, endTime)
                .orderByDesc(CapabilityCli::getCreatedAt);
        List<CapabilityCli> list = getBaseMapper().selectList(qw);
        if (list == null) {
            list = List.of();
        }
        log.debug("listClis result: {} rows", list.size());
        List<CliVO> vos = list.stream().map(capabilityCliConverter::toVO).toList();
        attachHubState(list, vos);
        return vos;
    }

    @Override
    public IPage<CliVO> pageClis(int page, int size, String keyword, LocalDateTime startTime, LocalDateTime endTime) {
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        LambdaQueryWrapper<CapabilityCli> qw = Wrappers.<CapabilityCli>lambdaQuery()
                .eq(CapabilityCli::getTenantId, scope.tenantId())
                .eq(CapabilityCli::getCreatedBy, scope.username())
                .like(keyword != null && !keyword.isBlank(), CapabilityCli::getName, keyword)
                .ge(startTime != null, CapabilityCli::getCreatedAt, startTime)
                .le(endTime != null, CapabilityCli::getCreatedAt, endTime)
                .orderByDesc(CapabilityCli::getCreatedAt);
        Page<CapabilityCli> p = getBaseMapper().selectPage(new Page<>(page, size), qw);
        List<CapabilityCli> records = p == null || p.getRecords() == null ? List.of() : p.getRecords();
        List<CliVO> vos = records.stream().map(capabilityCliConverter::toVO).toList();
        attachHubState(records, vos);
        Page<CliVO> result = p == null ? new Page<>(page, size, 0)
                : new Page<>(p.getCurrent(), p.getSize(), p.getTotal());
        result.setRecords(vos);
        return result;
    }

    @Override
    public List<CliVO> listClisByIds(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        LambdaQueryWrapper<CapabilityCli> qw = Wrappers.<CapabilityCli>lambdaQuery()
                .eq(CapabilityCli::getTenantId, scope.tenantId())
                .eq(CapabilityCli::getCreatedBy, scope.username())
                .in(CapabilityCli::getId, ids);
        List<CapabilityCli> list = getBaseMapper().selectList(qw);
        if (list == null) {
            return List.of();
        }
        return list.stream().map(capabilityCliConverter::toVO).toList();
    }

    @Override
    public CliVO updateStatus(Long id, String status) {
        CliCapabilityEnum.assertValidStatus(status);
        CapabilityCli cli = requireOwnedCli(id);
        cli.setStatus(status);
        updateById(cli);
        CliVO vo = capabilityCliConverter.toVO(cli);
        attachHubState(List.of(cli), List.of(vo));
        return vo;
    }

    @Override
    public void batchUpdateStatus(List<Long> ids, String status) {
        if (ids == null || ids.isEmpty()) return;
        CliCapabilityEnum.assertValidStatus(status);
        PersonalScope scope = ResourceAccessPolicy.personalScope();
        for (Long id : ids) {
            requireOwnedCli(id, scope);
        }
        LambdaUpdateWrapper<CapabilityCli> update = Wrappers.<CapabilityCli>lambdaUpdate()
                .in(CapabilityCli::getId, ids)
                .eq(CapabilityCli::getTenantId, scope.tenantId())
                .eq(CapabilityCli::getCreatedBy, scope.username())
                .set(CapabilityCli::getStatus, status)
                .set(CapabilityCli::getUpdatedBy, scope.username());
        getBaseMapper().update(null, update);
    }

    @Override
    public CliVO setAutoUpdate(Long id, boolean enabled) {
        CapabilityCli cli = requireOwnedCli(id);
        if (cli.getHubCliId() == null) {
            throw new BizException(CapabilityCliErrorCode.CLI_FORBIDDEN,
                    "Original CLI tools do not support auto-update");
        }
        cli.setAutoUpdate(enabled);
        updateById(cli);
        return capabilityCliConverter.toVO(cli);
    }

    @Override
    public CliSyncOutcome syncWithOutcome(CapabilityCli copy) {
        if (copy == null || copy.getId() == null || copy.getHubCliId() == null) {
            return CliSyncOutcome.SOURCE_GONE;
        }
        CapabilityCliHub hub = cliHubMapper == null ? null : cliHubMapper.selectById(copy.getHubCliId());
        if (hub == null || !isReadableHubScope(hub.getScopeKind())) {
            return CliSyncOutcome.SOURCE_GONE;
        }
        int hubVersion = versionOf(hub.getVersion());
        int copyOriginVersion = copy.getOriginVersion() == null ? 0 : copy.getOriginVersion();
        if (hubVersion <= copyOriginVersion) {
            return CliSyncOutcome.VERSION_NOT_AHEAD;
        }
        LambdaUpdateWrapper<CapabilityCli> update = Wrappers.<CapabilityCli>lambdaUpdate()
                .eq(CapabilityCli::getId, copy.getId());
        if (copy.getOriginVersion() == null) {
            update.isNull(CapabilityCli::getOriginVersion);
        } else {
            update.eq(CapabilityCli::getOriginVersion, copy.getOriginVersion());
        }
        // Version condition protects local concurrent edits made after this copy was scanned.
        update.eq(CapabilityCli::getVersion, copy.getVersion());
        update.set(CapabilityCli::getName, hub.getName())
                .set(CapabilityCli::getCommandTemplate, hub.getCommandTemplate())
                .set(CapabilityCli::getParamSchema, hub.getParamSchema())
                .set(CapabilityCli::getWorkingDir, hub.getWorkingDir())
                .set(CapabilityCli::getCompressEnabled, Boolean.TRUE.equals(hub.getCompressEnabled()))
                .set(CapabilityCli::getAccessMode, hub.getAccessMode())
                .set(CapabilityCli::getSecurityLevel, hub.getSecurityLevel())
                .set(CapabilityCli::getApprovalScope, hub.getApprovalScope())
                .set(CapabilityCli::getOriginVersion, hubVersion)
                .set(CapabilityCli::getSyncedAt, LocalDateTime.now())
                .set(CapabilityCli::getSyncedFromVersion, hubVersion)
                .set(CapabilityCli::getVersion, nextVersion(copy.getVersion()))
                .set(CapabilityCli::getUpdatedBy, CliConstants.AUTO_UPDATE_OPERATOR);
        int updated = getBaseMapper().update(null, update);
        return updated > 0 ? CliSyncOutcome.UPDATED : CliSyncOutcome.CONCURRENT_UPDATE;
    }

    private boolean isReadableHubScope(String scopeKind) {
        return scopeKind == null
                || ResourceScope.PLATFORM.equals(scopeKind)
                || ResourceScope.ENTERPRISE.equals(scopeKind);
    }

    private void attachHubState(List<CapabilityCli> clis, List<CliVO> vos) {
        if (clis == null || clis.isEmpty() || vos == null || vos.isEmpty()) {
            return;
        }
        if (cliHubMapper == null) {
            vos.forEach(vo -> {
                if (vo.getHasUnpublished() == null) {
                    vo.setHasUnpublished(false);
                }
            });
            return;
        }
        List<Long> ids = clis.stream().map(CapabilityCli::getId).filter(Objects::nonNull).toList();
        Map<Long, CapabilityCliHub> hubsBySource = new LinkedHashMap<>();
        if (!ids.isEmpty()) {
            List<CapabilityCliHub> hubs = cliHubMapper.selectList(
                    Wrappers.<CapabilityCliHub>lambdaQuery()
                            .in(CapabilityCliHub::getSourceCliId, ids));
            if (hubs != null) {
                Map<Long, CapabilityCliHub> collected = new LinkedHashMap<>();
                for (CapabilityCliHub hub : hubs) {
                    if (hub != null && hub.getSourceCliId() != null) {
                        collected.putIfAbsent(hub.getSourceCliId(), hub);
                    }
                }
                hubsBySource.putAll(collected);
            }
        }
        for (int i = 0; i < clis.size() && i < vos.size(); i++) {
            CliVO vo = vos.get(i);
            CapabilityCliHub hub = hubsBySource.get(clis.get(i).getId());
            if (hub == null) {
                vo.setHasUnpublished(false);
                continue;
            }
            vo.setHubCliId(hub.getId());
            vo.setHubVersion(hub.getVersion());
            vo.setPublishedVersion(hub.getSourceVersion());
            vo.setHasUnpublished(versionOf(clis.get(i).getVersion()) > versionOf(hub.getSourceVersion()));
        }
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

    private CapabilityCli requireOwnedCli(Long id) {
        return requireOwnedCli(id, ResourceAccessPolicy.personalScope());
    }

    private CapabilityCli requireOwnedCli(Long id, PersonalScope scope) {
        CapabilityCli cli = id == null ? null : getById(id);
        if (cli == null) {
            throw new BizException(CapabilityCliErrorCode.CLI_NOT_FOUND);
        }
        if (!Objects.equals(scope.username(), cli.getCreatedBy())
                || (cli.getTenantId() != null
                    && !Objects.equals(scope.tenantId(), cli.getTenantId()))) {
            throw new BizException(CapabilityCliErrorCode.CLI_FORBIDDEN,
                    "Not allowed to access another user's CLI tool");
        }
        return cli;
    }

    private static int versionOf(Integer version) {
        return version == null ? 0 : version;
    }

    private static int nextVersion(Integer version) {
        return versionOf(version) + 1;
    }
}
