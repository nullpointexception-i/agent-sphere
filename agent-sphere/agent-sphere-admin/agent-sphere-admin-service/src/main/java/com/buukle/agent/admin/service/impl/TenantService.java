package com.buukle.agent.admin.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.constant.TenantConstants;
import com.buukle.agent.admin.domain.SysRole;
import com.buukle.agent.admin.domain.SysRolePermission;
import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.domain.SysUserRole;
import com.buukle.agent.admin.domain.SysUserTenant;
import com.buukle.agent.admin.dtvo.dto.TenantSaveReq;
import com.buukle.agent.admin.dtvo.dto.UserTenantAssignReq;
import com.buukle.agent.admin.dtvo.vo.TenantSwitchVO;
import com.buukle.agent.admin.dtvo.vo.TenantVO;
import com.buukle.agent.admin.dtvo.vo.UserTenantVO;
import com.buukle.agent.admin.spi.TenantProvisioningSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi.ProvisionedTenant;
import com.buukle.agent.admin.spi.TenantProvisioningSpi.TenantInfo;
import com.buukle.agent.admin.repository.SysRoleMapper;
import com.buukle.agent.admin.repository.SysRolePermissionMapper;
import com.buukle.agent.admin.repository.SysTenantMapper;
import com.buukle.agent.admin.repository.SysUserRoleMapper;
import com.buukle.agent.admin.repository.SysUserTenantMapper;
import com.buukle.agent.admin.repository.TenantCountRow;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.event.UserTenantChangedEvent;
import com.buukle.agent.common.exception.BizException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Tenant tree, user assignment and current-tenant switching.
 *
 * <p>Writes are always constrained by the caller's manageable tenant set. A
 * platform administrator gets the whole tree through TENANT_SUBTREE; a tenant
 * administrator only sees and manages their own subtree.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TenantService implements TenantProvisioningSpi {

    private static final String PATH_SEPARATOR = "/";
    private static final int MAX_TREE_DEPTH = 32;

    private final SysTenantMapper tenantMapper;
    private final SysUserTenantMapper userTenantMapper;
    private final SysUserRoleMapper userRoleMapper;
    private final SysRoleMapper roleMapper;
    private final SysRolePermissionMapper rolePermissionMapper;
    private final TenantScopeServiceImpl tenantScopeService;
    private final TenantResourceProvisioner tenantResourceProvisioner;
    private final ApplicationEventPublisher eventPublisher;

    // ==================== queries ====================

    public List<TenantVO> tree() {
        Set<Long> ids = manageableTenantIds();
        if (ids.isEmpty()) {
            return List.of();
        }
        List<SysTenant> all = tenantMapper.selectList(Wrappers.lambdaQuery(SysTenant.class)
                .in(SysTenant::getId, ids)
                .orderByAsc(SysTenant::getSortOrder)
                .orderByAsc(SysTenant::getId));
        Map<Long, TenantVO> byId = new HashMap<>();
        for (SysTenant t : all) {
            TenantVO vo = toVO(t);
            vo.setManageable(true);
            byId.put(t.getId(), vo);
        }
        List<TenantVO> roots = new ArrayList<>();
        for (SysTenant t : all) {
            TenantVO vo = byId.get(t.getId());
            TenantVO parent = t.getPid() == null ? null : byId.get(t.getPid());
            if (parent == null) {
                roots.add(vo);
            } else {
                if (parent.getChildren() == null) {
                    parent.setChildren(new ArrayList<>());
                }
                parent.getChildren().add(vo);
            }
        }
        return roots;
    }

    public List<TenantVO> listAll() {
        Set<Long> ids = manageableTenantIds();
        if (ids.isEmpty()) {
            return List.of();
        }
        return tenantMapper.selectList(Wrappers.lambdaQuery(SysTenant.class)
                        .in(SysTenant::getId, ids)
                        .orderByAsc(SysTenant::getSortOrder)
                        .orderByAsc(SysTenant::getId))
                .stream()
                .map(t -> {
                    TenantVO vo = toVO(t);
                    vo.setManageable(true);
                    return vo;
                })
                .toList();
    }

    public Page<TenantVO> pageEnterprises(int page, int size, String keyword, String status) {
        SysTenant current = currentTenantOrNull();
        if (!isPlatformContext(current)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Only platform administrators can list enterprises");
        }
        var query = Wrappers.lambdaQuery(SysTenant.class)
                .eq(SysTenant::getTenantKind, TenantKind.ENTERPRISE)
                .orderByAsc(SysTenant::getSortOrder)
                .orderByAsc(SysTenant::getId);
        applyListFilters(query, keyword, status);
        Page<SysTenant> source = tenantMapper.selectPage(
                new Page<>(Math.max(1, page), Math.max(1, size)), query);
        Page<TenantVO> result = new Page<>(source.getCurrent(), source.getSize(), source.getTotal());
        List<TenantVO> records = source.getRecords().stream().map(t -> {
            TenantVO vo = toVO(t);
            vo.setManageable(true);
            return vo;
        }).toList();
        enrichTenantStats(records);
        result.setRecords(records);
        return result;
    }

    private void enrichTenantStats(List<TenantVO> records) {
        if (records == null || records.isEmpty()) {
            return;
        }
        List<Long> ids = records.stream()
                .map(TenantVO::getId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        if (ids.isEmpty()) {
            return;
        }
        Map<Long, Long> orgTotals = new HashMap<>();
        fillCountMap(orgTotals, tenantMapper.countOrganizationsByRootIds(ids));
        Map<Long, Long> childOrgs = new HashMap<>();
        fillCountMap(childOrgs, tenantMapper.countChildOrganizationsByParentIds(ids));
        Map<Long, Long> enterpriseMembers = new HashMap<>();
        fillCountMap(enterpriseMembers, tenantMapper.countMembersByEnterpriseIds(ids));
        Map<Long, Long> directMembers = new HashMap<>();
        fillCountMap(directMembers, tenantMapper.countMembersByTenantIds(ids));
        Map<Long, Long> providers = new HashMap<>();
        fillCountMap(providers, tenantMapper.countProvidersByTenantIds(ids));
        Map<Long, Long> routes = new HashMap<>();
        fillCountMap(routes, tenantMapper.countRoutesByTenantIds(ids));
        Map<Long, Long> instances = new HashMap<>();
        fillCountMap(instances, tenantMapper.countInstancesByTenantIds(ids));
        for (TenantVO vo : records) {
            Long id = vo.getId();
            if (id == null) {
                continue;
            }
            if (TenantKind.isEnterprise(vo.getTenantKind())) {
                vo.setOrganizationCount(orgTotals.getOrDefault(id, 0L));
                vo.setMemberCount(enterpriseMembers.getOrDefault(id, 0L));
            } else if (TenantKind.isOrganization(vo.getTenantKind())) {
                vo.setOrganizationCount(childOrgs.getOrDefault(id, 0L));
                vo.setMemberCount(directMembers.getOrDefault(id, 0L));
            } else {
                vo.setOrganizationCount(0L);
                vo.setMemberCount(directMembers.getOrDefault(id, 0L));
            }
            vo.setProviderCount(providers.getOrDefault(id, 0L));
            vo.setRouteCount(routes.getOrDefault(id, 0L));
            vo.setInstanceCount(instances.getOrDefault(id, 0L));
        }
    }

    private static void fillCountMap(Map<Long, Long> target, List<TenantCountRow> rows) {
        if (rows == null || target == null) {
            return;
        }
        for (TenantCountRow row : rows) {
            if (row == null || row.getTenantId() == null) {
                continue;
            }
            target.put(row.getTenantId(), row.getTenantCount() == null ? 0L : row.getTenantCount());
        }
    }

    public Page<TenantVO> pageOrganizations(int page, int size, Long parentId,
                                           String keyword, String status) {
        return pageOrganizations(page, size, parentId, keyword, status, false);
    }

    public Page<TenantVO> pageOrganizations(int page, int size, Long parentId,
                                           String keyword, String status, boolean includeAll) {
        SysTenant current = currentTenantOrNull();
        if (current == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "No tenant context");
        }
        String currentKind = TenantKind.normalize(current.getTenantKind());
        if (TenantKind.PLATFORM.equals(currentKind)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Organizations are managed inside an enterprise context");
        }
        Long enterpriseId = current.getRootEnterpriseId() == null
                ? current.getId() : current.getRootEnterpriseId();
        Long targetParent = null;
        if (!includeAll) {
            targetParent = parentId == null
                    ? (TenantKind.ORGANIZATION.equals(currentKind) ? current.getId() : enterpriseId)
                    : parentId;
            SysTenant parent = tenantMapper.selectById(targetParent);
            if (parent == null || !enterpriseId.equals(parent.getRootEnterpriseId())) {
                throw new BizException(CommonErrorCode.FORBIDDEN,
                        "Organization is outside your enterprise");
            }
            String parentKind = TenantKind.normalize(parent.getTenantKind());
            if (!TenantKind.ENTERPRISE.equals(parentKind) && !TenantKind.ORGANIZATION.equals(parentKind)) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Parent must be an enterprise or organization");
            }
            if (!isSuperAdminWithoutTenantScope()) {
                assertCanManage(targetParent);
            }
        }
        var query = Wrappers.lambdaQuery(SysTenant.class)
                .eq(SysTenant::getTenantKind, TenantKind.ORGANIZATION)
                .eq(SysTenant::getRootEnterpriseId, enterpriseId)
                .orderByAsc(SysTenant::getSortOrder)
                .orderByAsc(SysTenant::getId);
        if (includeAll) {
            if (!isSuperAdminWithoutTenantScope()) {
                Set<Long> manageable = manageableTenantIds();
                if (manageable.isEmpty()) {
                    query.eq(SysTenant::getId, -1L);
                } else {
                    query.in(SysTenant::getId, manageable);
                }
            }
        } else {
            query.eq(SysTenant::getPid, targetParent);
        }
        applyListFilters(query, keyword, status);
        Page<SysTenant> source = tenantMapper.selectPage(
                new Page<>(Math.max(1, page), Math.max(1, size)), query);
        Page<TenantVO> result = new Page<>(source.getCurrent(), source.getSize(), source.getTotal());
        List<TenantVO> orgRecords = source.getRecords().stream().map(t -> {
            TenantVO vo = toVO(t);
            vo.setManageable(manageableTenantIds().contains(t.getId()));
            return vo;
        }).toList();
        enrichTenantStats(orgRecords);
        result.setRecords(orgRecords);
        return result;
    }

    private static void applyListFilters(
            com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<SysTenant> query,
            String keyword, String status) {
        if (keyword != null && !keyword.trim().isEmpty()) {
            String value = keyword.trim();
            query.and(w -> w.like(SysTenant::getCode, value)
                    .or().like(SysTenant::getName, value));
        }
        if (status != null && !status.trim().isEmpty()) {
            query.eq(SysTenant::getStatus, status.trim());
        }
    }

    public List<UserTenantVO> listMyTenants() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            return List.of();
        }
        return listUserAssignments(userId);
    }

    public List<UserTenantVO> listUserAssignments(Long userId) {
        if (userId == null) {
            return List.of();
        }
        List<SysUserTenant> rows = userTenantMapper.selectList(
                Wrappers.lambdaQuery(SysUserTenant.class)
                        .eq(SysUserTenant::getUserId, userId)
                        .eq(SysUserTenant::getStatus, TenantConstants.STATUS_ACTIVE)
                        .orderByDesc(SysUserTenant::getIsCurrent)
                        .orderByAsc(SysUserTenant::getTenantId));
        if (rows.isEmpty()) {
            return List.of();
        }
        List<SysTenant> assignedTenants = tenantMapper.selectBatchIds(
                rows.stream().map(SysUserTenant::getTenantId).distinct().toList());
        Map<Long, SysTenant> tenants = assignedTenants.stream()
                .collect(Collectors.toMap(SysTenant::getId, t -> t, (a, b) -> a));
        Set<Long> pathTenantIds = new LinkedHashSet<>();
        for (SysTenant tenant : assignedTenants) {
            pathTenantIds.addAll(parsePathIds(tenant.getPath()));
        }
        pathTenantIds.removeAll(tenants.keySet());
        if (!pathTenantIds.isEmpty()) {
            Map<Long, SysTenant> ancestors = tenantMapper.selectBatchIds(pathTenantIds).stream()
                    .collect(Collectors.toMap(SysTenant::getId, t -> t, (a, b) -> a));
            tenants.putAll(ancestors);
        }
        Set<Long> manageable = manageableTenantIds();
        List<UserTenantVO> out = new ArrayList<>(rows.size());
        for (SysUserTenant row : rows) {
            SysTenant tenant = tenants.get(row.getTenantId());
            UserTenantVO vo = new UserTenantVO();
            vo.setTenantId(row.getTenantId());
            vo.setTenantCode(tenant == null ? null : tenant.getCode());
            vo.setTenantName(tenant == null ? "(deleted)" : tenant.getName());
            vo.setTenantStatus(tenant == null ? null : tenant.getStatus());
            vo.setTenantKind(tenant == null ? null : tenant.getTenantKind());
            vo.setRootEnterpriseId(tenant == null ? null : tenant.getRootEnterpriseId());
            vo.setParentId(tenant == null ? null : tenant.getPid());
            vo.setPath(tenant == null ? null : tenant.getPath());
            vo.setDepth(tenant == null ? null : tenant.getDepth());
            vo.setPathNames(resolvePathNames(tenant, tenants));
            vo.setVisibility(row.getVisibility());
            vo.setIsCurrent(row.getIsCurrent());
            vo.setManageable(manageable.contains(row.getTenantId()));
            vo.setCurrentInstanceId(tenant == null ? null : tenant.getCurrentInstanceId());
            out.add(vo);
        }
        return out;
    }

    private static List<Long> parsePathIds(String path) {
        if (path == null || path.isBlank()) {
            return List.of();
        }
        List<Long> ids = new ArrayList<>();
        for (String segment : path.split(PATH_SEPARATOR)) {
            if (segment.isBlank()) {
                continue;
            }
            try {
                ids.add(Long.parseLong(segment.trim()));
            } catch (NumberFormatException ignored) {
                // Ignore malformed path segments rather than failing current-tenant reads.
            }
        }
        return ids;
    }

    private static List<String> resolvePathNames(SysTenant tenant, Map<Long, SysTenant> tenants) {
        if (tenant == null) {
            return List.of();
        }
        List<Long> ids = parsePathIds(tenant.getPath());
        if (ids.isEmpty() && tenant.getId() != null) {
            ids = List.of(tenant.getId());
        }
        List<String> names = new ArrayList<>(ids.size());
        for (Long id : ids) {
            SysTenant node = tenants.get(id);
            if (node != null && node.getName() != null && !node.getName().isBlank()) {
                names.add(node.getName());
            }
        }
        if (names.isEmpty() && tenant.getName() != null) {
            names.add(tenant.getName());
        }
        return names;
    }

    // ==================== tenant maintenance ====================

    @Transactional
    public SysTenant create(TenantSaveReq req) {
        SysTenant current = currentTenantOrNull();
        if (isPlatformContext(current)) {
            if (req.getPid() != null && !Long.valueOf(TenantConstants.PLATFORM_TENANT_ID).equals(req.getPid())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Enterprises must be created directly under the platform tenant");
            }
            return createEnterpriseInternal(req);
        }
        if (current == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "No tenant context for creating tenant");
        }
        Long parentId = req.getPid() == null ? current.getId() : req.getPid();
        return createOrganizationInternal(parentId, req);
    }

    @Transactional
    public SysTenant createEnterprise(TenantSaveReq req) {
        if (!isPlatformContext(currentTenantOrNull())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Only platform administrators can create enterprises");
        }
        return createEnterpriseInternal(req);
    }

    @Transactional
    public SysTenant createOrganization(Long parentId, TenantSaveReq req) {
        SysTenant current = currentTenantOrNull();
        if (current == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "No tenant context for creating organization");
        }
        Long targetParent = parentId == null ? current.getId() : parentId;
        return createOrganizationInternal(targetParent, req);
    }

    private SysTenant createEnterpriseInternal(TenantSaveReq req) {
        String code = requireTenantCode(req.getCode());
        assertCodeAvailable(code, null);
        SysTenant tenant = new SysTenant();
        tenant.setCode(code);
        tenant.setName(requireTenantName(req.getName()));
        tenant.setPid(TenantConstants.PLATFORM_TENANT_ID);
        tenant.setTenantKind(TenantKind.ENTERPRISE);
        tenant.setDepth(1);
        tenant.setSortOrder(req.getSortOrder() == null ? 0 : req.getSortOrder());
        tenant.setStatus(TenantConstants.STATUS_ACTIVE);
        tenant.setRemark(req.getRemark());
        LocalDateTime now = LocalDateTime.now();
        tenant.setCreatedAt(now);
        tenant.setUpdatedAt(now);
        tenantMapper.insert(tenant);

        tenant.setRootEnterpriseId(tenant.getId());
        tenant.setPath(PATH_SEPARATOR + TenantConstants.PLATFORM_TENANT_ID
                + PATH_SEPARATOR + tenant.getId() + PATH_SEPARATOR);
        tenant.setUpdatedAt(LocalDateTime.now());
        tenantMapper.updateById(tenant);

        createRoleFromTemplate(tenant, TenantConstants.ROLE_ENTERPRISE_ADMIN,
                "Enterprise Admin", "Enterprise administrator for " + tenant.getName());
        createRoleFromTemplate(tenant, TenantConstants.ROLE_USER,
                "User", "Tenant ordinary user for " + tenant.getName());
        applyTenantResources(tenant);
        return tenant;
    }

    private SysTenant createOrganizationInternal(Long parentId, TenantSaveReq req) {
        SysTenant current = currentTenantOrNull();
        if (current == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "No tenant context for creating organization");
        }
        String currentKind = TenantKind.normalize(current.getTenantKind());
        if (TenantKind.PLATFORM.equals(currentKind)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Organizations can only be created by an enterprise or organization administrator");
        }
        if (TenantKind.ORGANIZATION.equals(currentKind)
                && !AuthContext.isSuperAdmin()
                && !AuthContext.hasPermission(PermissionCodes.ORG_CREATE_CHILD)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Creating child organizations requires the org:create-child permission");
        }

        SysTenant parent = tenantMapper.selectById(parentId);
        if (parent == null || !TenantConstants.STATUS_ACTIVE.equals(parent.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Parent tenant does not exist or is disabled");
        }
        if (!TenantKind.ENTERPRISE.equals(TenantKind.normalize(parent.getTenantKind()))
                && !TenantKind.ORGANIZATION.equals(TenantKind.normalize(parent.getTenantKind()))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Organizations must be created under an enterprise or organization");
        }
        Long currentEnterpriseId = current.getRootEnterpriseId() == null
                ? current.getId() : current.getRootEnterpriseId();
        if (!currentEnterpriseId.equals(parent.getRootEnterpriseId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Cannot create organizations outside your enterprise");
        }
        if (!isSuperAdminWithoutTenantScope()) {
            assertCanManage(parentId);
        }

        String code = requireTenantCode(req.getCode());
        assertCodeAvailable(code, null);
        SysTenant tenant = new SysTenant();
        tenant.setCode(code);
        tenant.setName(requireTenantName(req.getName()));
        tenant.setPid(parentId);
        tenant.setTenantKind(TenantKind.ORGANIZATION);
        tenant.setRootEnterpriseId(parent.getRootEnterpriseId());
        tenant.setDepth(parent.getDepth() == null ? 2 : parent.getDepth() + 1);
        tenant.setSortOrder(req.getSortOrder() == null ? 0 : req.getSortOrder());
        tenant.setStatus(TenantConstants.STATUS_ACTIVE);
        tenant.setRemark(req.getRemark());
        LocalDateTime now = LocalDateTime.now();
        tenant.setCreatedAt(now);
        tenant.setUpdatedAt(now);
        tenantMapper.insert(tenant);

        tenant.setPath((parent.getPath() == null ? PATH_SEPARATOR : parent.getPath())
                + tenant.getId() + PATH_SEPARATOR);
        tenant.setUpdatedAt(LocalDateTime.now());
        tenantMapper.updateById(tenant);

        createRoleFromTemplate(tenant, TenantConstants.ROLE_ORG_ADMIN,
                "Organization Admin", "Organization administrator for " + tenant.getName());
        createRoleFromTemplate(tenant, TenantConstants.ROLE_USER,
                "User", "Tenant ordinary user for " + tenant.getName());
        applyTenantResources(tenant);
        return tenant;
    }

    @Override
    @Transactional
    public ProvisionedTenant createUnderPlatform(String code, String name, String remark) {
        String tenantCode = uniqueTenantCode(code);
        TenantSaveReq req = new TenantSaveReq();
        req.setCode(tenantCode);
        req.setName(name == null || name.isBlank() ? tenantCode : name.trim());
        req.setRemark(remark);
        SysTenant tenant = createEnterpriseInternal(req);

        SysRole userRole = roleMapper.selectOne(Wrappers.lambdaQuery(SysRole.class)
                .eq(SysRole::getTenantId, tenant.getId())
                .eq(SysRole::getCode, TenantConstants.ROLE_USER)
                .last("LIMIT 1"));
        return new ProvisionedTenant(
                tenant.getId(),
                tenant.getCode(),
                tenant.getName(),
                userRole == null ? null : userRole.getId());
    }

    @Override
    public String findTenantName(Long tenantId) {
        if (tenantId == null) {
            return null;
        }
        SysTenant tenant = tenantMapper.selectById(tenantId);
        return tenant == null ? null : tenant.getName();
    }

    @Override
    public TenantInfo findTenant(Long tenantId) {
        if (tenantId == null) {
            return null;
        }
        SysTenant tenant = tenantMapper.selectById(tenantId);
        if (tenant == null) {
            return null;
        }
        return new TenantInfo(
                tenant.getId(),
                tenant.getCode(),
                tenant.getName(),
                TenantKind.normalize(tenant.getTenantKind()),
                tenant.getRootEnterpriseId(),
                TenantConstants.STATUS_ACTIVE.equals(tenant.getStatus()));
    }

    private String uniqueTenantCode(String raw) {
        String base = raw == null ? "SSO" : raw.trim().toUpperCase()
                .replaceAll("[^A-Z0-9_-]", "_");
        if (base.isEmpty()) {
            base = "SSO";
        }
        if (base.length() > 50) {
            base = base.substring(0, 50);
        }
        String candidate = base;
        int suffix = 2;
        while (tenantMapper.selectCount(Wrappers.lambdaQuery(SysTenant.class)
                .eq(SysTenant::getCode, candidate)) > 0) {
            String suffixText = "_" + suffix++;
            int keep = Math.min(base.length(), 50 - suffixText.length());
            candidate = base.substring(0, keep) + suffixText;
        }
        return candidate;
    }

    @Transactional
    public SysTenant update(Long id, TenantSaveReq req) {
        return updateInternal(id, req);
    }

    @Transactional
    public SysTenant updateEnterprise(Long id, TenantSaveReq req) {
        requireTenantKind(id, TenantKind.ENTERPRISE);
        return updateInternal(id, req);
    }

    @Transactional
    public SysTenant updateOrganization(Long id, TenantSaveReq req) {
        requireTenantKind(id, TenantKind.ORGANIZATION);
        return updateInternal(id, req);
    }

    private SysTenant updateInternal(Long id, TenantSaveReq req) {
        assertCanManage(id);
        SysTenant existing = tenantMapper.selectById(id);
        if (existing == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Tenant not found");
        }
        if (id.equals(TenantConstants.PLATFORM_TENANT_ID)
                || id.equals(TenantConstants.DEFAULT_TENANT_ID)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "The platform and default tenants are read-only");
        }
        String existingKind = TenantKind.normalize(existing.getTenantKind());
        if (TenantKind.PLATFORM.equals(existingKind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "The platform tenant cannot be modified through this endpoint");
        }
        assertCanManageTenantKind(existing);
        if (req.getCode() != null && !req.getCode().trim().isEmpty()
                && !req.getCode().trim().equals(existing.getCode())) {
            String code = requireTenantCode(req.getCode());
            assertCodeAvailable(code, id);
            existing.setCode(code);
        }
        if (req.getPid() != null && !req.getPid().equals(existing.getPid())) {
            moveTenant(existing, req.getPid());
        }
        if (req.getName() != null && !req.getName().trim().isEmpty()) {
            existing.setName(requireTenantName(req.getName()));
        }
        if (req.getSortOrder() != null) {
            existing.setSortOrder(req.getSortOrder());
        }
        if (req.getStatus() != null && !req.getStatus().trim().isEmpty()) {
            String nextStatus = req.getStatus().trim();
            if (TenantConstants.STATUS_DISABLED.equals(nextStatus)
                    && (id.equals(TenantConstants.PLATFORM_TENANT_ID)
                    || id.equals(TenantConstants.DEFAULT_TENANT_ID))) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "The platform and default tenants cannot be disabled");
            }
            if (TenantConstants.STATUS_DISABLED.equals(nextStatus)
                    && id.equals(TenantScopeHolder.currentTenantId())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "You cannot disable your current tenant");
            }
            existing.setStatus(nextStatus);
        }
        existing.setRemark(req.getRemark());
        existing.setUpdatedAt(LocalDateTime.now());
        tenantMapper.updateById(existing);
        return existing;
    }

    private void moveTenant(SysTenant existing, Long newPid) {
        String kind = TenantKind.normalize(existing.getTenantKind());
        if (TenantKind.ENTERPRISE.equals(kind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Enterprises cannot be moved under another tenant");
        }
        if (!TenantKind.ORGANIZATION.equals(kind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Unsupported tenant kind");
        }
        SysTenant current = currentTenantOrNull();
        String currentKind = current == null ? null : TenantKind.normalize(current.getTenantKind());
        if (TenantKind.ORGANIZATION.equals(currentKind)
                && !AuthContext.isSuperAdmin()
                && !AuthContext.hasPermission(PermissionCodes.ORG_CREATE_CHILD)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Moving organizations requires enterprise administration");
        }
        if (newPid.equals(existing.getId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "A tenant cannot be its own parent");
        }
        SysTenant parent = tenantMapper.selectById(newPid);
        if (parent == null || !TenantConstants.STATUS_ACTIVE.equals(parent.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Parent tenant does not exist");
        }
        String parentKind = TenantKind.normalize(parent.getTenantKind());
        if (!TenantKind.ENTERPRISE.equals(parentKind) && !TenantKind.ORGANIZATION.equals(parentKind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Organizations can only be moved under an enterprise or organization");
        }
        if (!existing.getRootEnterpriseId().equals(parent.getRootEnterpriseId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Organizations cannot be moved across enterprises");
        }
        Set<Long> subtree = tenantScopeService.subtreeIds(existing.getId());
        if (subtree.contains(newPid)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "A tenant cannot be moved under its own descendant");
        }
        if (!isSuperAdminWithoutTenantScope()) {
            assertCanManage(newPid);
        }

        String oldPath = existing.getPath();
        int oldDepth = existing.getDepth() == null ? 0 : existing.getDepth();
        String newPath = parent.getPath() + existing.getId() + PATH_SEPARATOR;
        int newDepth = parent.getDepth() == null ? 1 : parent.getDepth() + 1;
        List<SysTenant> descendants = oldPath == null
                ? List.of()
                : tenantMapper.selectList(Wrappers.lambdaQuery(SysTenant.class)
                        .likeRight(SysTenant::getPath, oldPath)
                        .ne(SysTenant::getId, existing.getId()));
        existing.setPid(newPid);
        existing.setRootEnterpriseId(parent.getRootEnterpriseId());
        existing.setPath(newPath);
        existing.setDepth(newDepth);
        LocalDateTime now = LocalDateTime.now();
        for (SysTenant descendant : descendants) {
            String descendantPath = descendant.getPath() == null ? "" : descendant.getPath();
            String suffix = descendantPath.startsWith(oldPath)
                    ? descendantPath.substring(oldPath.length()) : "";
            int descendantDepth = descendant.getDepth() == null ? oldDepth : descendant.getDepth();
            descendant.setPath(newPath + suffix);
            descendant.setRootEnterpriseId(parent.getRootEnterpriseId());
            descendant.setDepth(newDepth + (descendantDepth - oldDepth));
            descendant.setUpdatedAt(now);
            tenantMapper.updateById(descendant);
        }
    }

    private SysTenant requireTenantKind(Long id, String expectedKind) {
        SysTenant existing = tenantMapper.selectById(id);
        if (existing == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Tenant not found");
        }
        if (!expectedKind.equals(TenantKind.normalize(existing.getTenantKind()))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant kind mismatch: expected " + expectedKind);
        }
        return existing;
    }

    private void assertCanManageTenantKind(SysTenant target) {
        String kind = TenantKind.normalize(target.getTenantKind());
        SysTenant current = currentTenantOrNull();
        if (current == null) {
            if (AuthContext.isSuperAdmin()) {
                return;
            }
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        String currentKind = TenantKind.normalize(current.getTenantKind());
        if (TenantKind.ENTERPRISE.equals(kind)
                && TenantKind.ORGANIZATION.equals(currentKind)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Organizations cannot manage enterprise settings");
        }
        if (TenantKind.ENTERPRISE.equals(kind)
                && !TenantKind.PLATFORM.equals(currentKind)
                && !target.getId().equals(current.getId())
                && !AuthContext.isSuperAdmin()) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "You can only manage your own enterprise");
        }
    }

    /** Runs the tenant resource template and stores the current GROUP_ROUTER instance. */
    private void applyTenantResources(SysTenant tenant) {
        ensureTenantResources(tenant, operatorName());
    }

    /**
     * Idempotently ensures a tenant's default resources. Startup repair calls this for the default
     * tenant only; tenant creation calls it for the newly created tenant.
     */
    @Transactional
    public void ensureTenantResources(Long tenantId, String operator) {
        if (tenantId == null) {
            return;
        }
        SysTenant tenant = tenantMapper.selectById(tenantId);
        if (tenant == null || !TenantConstants.STATUS_ACTIVE.equals(tenant.getStatus())) {
            return;
        }
        ensureTenantResources(tenant, operator);
    }

    private void ensureTenantResources(SysTenant tenant, String operator) {
        if (TenantKind.ORGANIZATION.equals(TenantKind.normalize(tenant.getTenantKind()))) {
            tenantResourceProvisioner.ensureCompletions(tenant, operator);
            return;
        }
        Long currentInstanceId = tenantResourceProvisioner.ensure(tenant, operator);
        if (currentInstanceId == null
                || currentInstanceId.equals(tenant.getCurrentInstanceId())) {
            return;
        }
        tenant.setCurrentInstanceId(currentInstanceId);
        tenant.setUpdatedAt(LocalDateTime.now());
        tenantMapper.updateById(tenant);
    }

    @Transactional
    public SysTenant setCurrentInstance(Long tenantId, Long instanceId) {
        assertCanManage(tenantId);
        SysTenant tenant = tenantMapper.selectById(tenantId);
        if (tenant == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Tenant not found");
        }
        if (instanceId != null && tenantMapper.countTenantRouterInstance(tenantId, instanceId) == 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "The current instance must be a TENANT GROUP_ROUTER of this tenant");
        }
        tenant.setCurrentInstanceId(instanceId);
        tenant.setUpdatedAt(LocalDateTime.now());
        tenantMapper.updateById(tenant);
        return tenant;
    }

    @Transactional
    public void changeStatus(Long id, String status) {
        changeStatusInternal(id, status, null);
    }

    @Transactional
    public void changeEnterpriseStatus(Long id, String status) {
        changeStatusInternal(id, status, TenantKind.ENTERPRISE);
    }

    @Transactional
    public void changeOrganizationStatus(Long id, String status) {
        changeStatusInternal(id, status, TenantKind.ORGANIZATION);
    }

    private void changeStatusInternal(Long id, String status, String expectedKind) {
        assertCanManage(id);
        SysTenant tenant = tenantMapper.selectById(id);
        if (tenant == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Tenant not found");
        }
        if (expectedKind != null
                && !expectedKind.equals(TenantKind.normalize(tenant.getTenantKind()))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant kind mismatch: expected " + expectedKind);
        }
        if (id.equals(TenantConstants.PLATFORM_TENANT_ID)
                || id.equals(TenantConstants.DEFAULT_TENANT_ID)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "The platform and default tenants are read-only");
        }
        assertCanManageTenantKind(tenant);
        if (status == null || status.trim().isEmpty()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Status is required");
        }
        String nextStatus = status.trim();
        if (TenantConstants.STATUS_DISABLED.equals(nextStatus)
                && id.equals(TenantScopeHolder.currentTenantId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "You cannot disable your current tenant");
        }
        tenant.setStatus(nextStatus);
        tenant.setUpdatedAt(LocalDateTime.now());
        tenantMapper.updateById(tenant);
    }

    @Transactional
    public void delete(Long id) {
        deleteInternal(id, null);
    }

    @Transactional
    public void deleteEnterprise(Long id) {
        deleteInternal(id, TenantKind.ENTERPRISE);
    }

    @Transactional
    public void deleteOrganization(Long id) {
        deleteInternal(id, TenantKind.ORGANIZATION);
    }

    private void deleteInternal(Long id, String expectedKind) {
        assertCanManage(id);
        SysTenant tenant = tenantMapper.selectById(id);
        if (tenant == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Tenant not found");
        }
        if (expectedKind != null
                && !expectedKind.equals(TenantKind.normalize(tenant.getTenantKind()))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant kind mismatch: expected " + expectedKind);
        }
        if (id.equals(TenantConstants.PLATFORM_TENANT_ID)
                || id.equals(TenantConstants.DEFAULT_TENANT_ID)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "The platform and default tenants cannot be deleted");
        }
        String kind = TenantKind.normalize(tenant.getTenantKind());
        SysTenant current = currentTenantOrNull();
        boolean platformContext = isPlatformContext(current);
        if (TenantKind.ENTERPRISE.equals(kind) && !platformContext && !AuthContext.isSuperAdmin()) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Only platform administrators can delete an enterprise");
        }
        if (TenantKind.ORGANIZATION.equals(kind)
                && !AuthContext.isSuperAdmin()
                && !AuthContext.hasPermission(PermissionCodes.ORG_CREATE_CHILD)
                && (current == null || !TenantKind.ENTERPRISE.equals(
                        TenantKind.normalize(current.getTenantKind())))) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "You cannot delete this organization");
        }
        long children = tenantMapper.selectCount(Wrappers.lambdaQuery(SysTenant.class)
                .eq(SysTenant::getPid, id));
        if (children > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Delete or move child tenants first");
        }
        long assignments = userTenantMapper.selectCount(Wrappers.lambdaQuery(SysUserTenant.class)
                .eq(SysUserTenant::getTenantId, id)
                .eq(SysUserTenant::getStatus, TenantConstants.STATUS_ACTIVE));
        if (assignments > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Remove all user assignments before deleting the tenant");
        }
        tenantMapper.deleteById(id);
    }

    // ==================== assignments ====================

    @Transactional
    public List<UserTenantVO> assignToUser(UserTenantAssignReq req) {
        Long userId = req.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "userId is required");
        }
        Set<Long> manageable = manageableTenantIds();
        List<UserTenantAssignReq.Assignment> submitted = req.getAssignments() == null
                ? List.of() : req.getAssignments();

        List<SysUserTenant> existing = userTenantMapper.selectList(
                Wrappers.lambdaQuery(SysUserTenant.class)
                        .eq(SysUserTenant::getUserId, userId)
                        .eq(SysUserTenant::getStatus, TenantConstants.STATUS_ACTIVE));
        List<SysUserTenant> preserved = existing.stream()
                .filter(row -> !manageable.contains(row.getTenantId()))
                .toList();
        if (preserved.stream().anyMatch(row -> Boolean.TRUE.equals(row.getIsCurrent()))) {
            boolean submittedHasCurrent = submitted.stream()
                    .anyMatch(a -> Boolean.TRUE.equals(a.getIsCurrent()));
            if (submittedHasCurrent) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "The user's current tenant is outside your management scope");
            }
        }

        Set<Long> seen = new HashSet<>();
        for (UserTenantAssignReq.Assignment assignment : submitted) {
            if (assignment.getTenantId() == null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID, "tenantId is required");
            }
            if (!manageable.contains(assignment.getTenantId())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Tenant is outside your management scope: " + assignment.getTenantId());
            }
            if (!seen.add(assignment.getTenantId())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Duplicate tenant assignment: " + assignment.getTenantId());
            }
            if (!tenantScopeService.isTenantActive(assignment.getTenantId())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Tenant is disabled or missing: " + assignment.getTenantId());
            }
        }

        long submittedCurrentCount = submitted.stream()
                .filter(a -> Boolean.TRUE.equals(a.getIsCurrent()))
                .count();
        if (submittedCurrentCount > 1) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Only one current tenant may be selected");
        }
        boolean hasCurrent = submittedCurrentCount > 0
                || preserved.stream().anyMatch(r -> Boolean.TRUE.equals(r.getIsCurrent()));
        if (!submitted.isEmpty() && !hasCurrent) {
            submitted.get(0).setIsCurrent(true);
            hasCurrent = true;
        }
        if ((!submitted.isEmpty() || !preserved.isEmpty()) && !hasCurrent) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Exactly one current tenant is required");
        }

        // Replace only the rows inside the operator's management scope.
        if (!manageable.isEmpty()) {
            userTenantMapper.delete(Wrappers.lambdaQuery(SysUserTenant.class)
                    .eq(SysUserTenant::getUserId, userId)
                    .in(SysUserTenant::getTenantId, manageable));
        }
        Set<Long> submittedTenantIds = submitted.stream()
                .map(UserTenantAssignReq.Assignment::getTenantId)
                .collect(Collectors.toSet());
        Set<Long> removedTenantIds = existing.stream()
                .map(SysUserTenant::getTenantId)
                .filter(manageable::contains)
                .filter(tenantId -> !submittedTenantIds.contains(tenantId))
                .collect(Collectors.toSet());
        if (!removedTenantIds.isEmpty()) {
            userRoleMapper.delete(Wrappers.lambdaQuery(SysUserRole.class)
                    .eq(SysUserRole::getUserId, userId)
                    .in(SysUserRole::getTenantId, removedTenantIds));
        }
        for (UserTenantAssignReq.Assignment assignment : submitted) {
            SysUserTenant row = new SysUserTenant();
            row.setUserId(userId);
            row.setTenantId(assignment.getTenantId());
            row.setVisibility(normalizeVisibility(assignment.getVisibility()));
            row.setIsCurrent(Boolean.TRUE.equals(assignment.getIsCurrent()));
            row.setStatus(TenantConstants.STATUS_ACTIVE);
            row.setCreatedAt(LocalDateTime.now());
            row.setUpdatedAt(LocalDateTime.now());
            userTenantMapper.insert(row);
        }
        for (UserTenantAssignReq.Assignment assignment : submitted) {
            eventPublisher.publishEvent(
                    new UserTenantChangedEvent(userId, assignment.getTenantId()));
        }
        return listUserAssignments(userId);
    }

    @Transactional
    public TenantSwitchVO switchCurrentTenant(Long tenantId) {
        Long userId = AuthContext.getUserId();
        if (userId == null || tenantId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Missing user or tenant");
        }
        SysUserTenant target = userTenantMapper.selectOne(
                Wrappers.lambdaQuery(SysUserTenant.class)
                        .eq(SysUserTenant::getUserId, userId)
                        .eq(SysUserTenant::getTenantId, tenantId)
                        .eq(SysUserTenant::getStatus, TenantConstants.STATUS_ACTIVE)
                        .last("LIMIT 1"));
        if (target == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "Tenant is not assigned to you");
        }
        if (!tenantScopeService.isTenantActive(tenantId)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Tenant is disabled");
        }

        SysUserTenant clear = new SysUserTenant();
        clear.setIsCurrent(false);
        clear.setUpdatedAt(LocalDateTime.now());
        userTenantMapper.update(clear, Wrappers.lambdaQuery(SysUserTenant.class)
                .eq(SysUserTenant::getUserId, userId)
                .eq(SysUserTenant::getIsCurrent, true));

        target.setIsCurrent(true);
        target.setUpdatedAt(LocalDateTime.now());
        userTenantMapper.updateById(target);
        eventPublisher.publishEvent(new UserTenantChangedEvent(userId, tenantId));

        SysTenant tenant = tenantMapper.selectById(tenantId);
        TenantSwitchVO vo = new TenantSwitchVO();
        vo.setCurrentTenantId(tenantId);
        vo.setCurrentTenantName(tenant == null ? null : tenant.getName());
        return vo;
    }

    public void assertCanManage(Long tenantId) {
        TenantScope scope = TenantScopeHolder.get();
        if (scope == null) {
            if (AuthContext.isSuperAdmin()) {
                return;
            }
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        if (!scope.canManage(tenantId)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "You can only manage tenants inside your own scope");
        }
    }

    // ==================== helpers ====================

    private Set<Long> manageableTenantIds() {
        TenantScope scope = TenantScopeHolder.get();
        if (scope != null) {
            return scope.manageableTenantIds();
        }
        return AuthContext.isSuperAdmin()
                ? tenantScopeService.allActiveTenantIds()
                : Set.of();
    }

    private SysTenant currentTenantOrNull() {
        Long currentId = TenantScopeHolder.currentTenantId();
        if (currentId != null) {
            return tenantMapper.selectById(currentId);
        }
        if (AuthContext.isSuperAdmin()) {
            return tenantMapper.selectById(TenantConstants.PLATFORM_TENANT_ID);
        }
        return null;
    }

    private boolean isPlatformContext(SysTenant current) {
        return AuthContext.isSuperAdmin()
                || (current != null && TenantKind.isPlatform(current.getTenantKind()));
    }

    private boolean isSuperAdminWithoutTenantScope() {
        return AuthContext.isSuperAdmin() && TenantScopeHolder.get() == null;
    }

    private static String requireTenantCode(String raw) {
        String code = raw == null ? "" : raw.trim();
        if (code.isEmpty()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Tenant code is required");
        }
        if (code.length() > 50) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant code must not exceed 50 characters");
        }
        return code;
    }

    private static String requireTenantName(String raw) {
        String name = raw == null ? "" : raw.trim();
        if (name.isEmpty()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Tenant name is required");
        }
        return name.length() > 100 ? name.substring(0, 100) : name;
    }

    private void assertCodeAvailable(String code, Long excludeId) {
        var query = Wrappers.lambdaQuery(SysTenant.class).eq(SysTenant::getCode, code);
        if (excludeId != null) {
            query.ne(SysTenant::getId, excludeId);
        }
        if (tenantMapper.selectCount(query) > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant code already exists: " + code);
        }
    }

    private void createRoleFromTemplate(SysTenant tenant, String templateCode,
                                        String defaultName, String description) {
        SysRole template = roleMapper.selectOne(Wrappers.lambdaQuery(SysRole.class)
                .eq(SysRole::getCode, templateCode)
                .isNull(SysRole::getTenantId)
                .last("LIMIT 1"));
        SysRole role = new SysRole();
        role.setName(template != null && template.getName() != null
                ? template.getName() : defaultName);
        role.setCode(templateCode);
        role.setTenantId(tenant.getId());
        role.setDescription(description);
        role.setStatus(TenantConstants.STATUS_ACTIVE);
        LocalDateTime now = LocalDateTime.now();
        role.setCreatedAt(now);
        role.setUpdatedAt(now);
        roleMapper.insert(role);
        if (template == null) {
            log.warn("[Tenant] missing global role template {} for tenant {}",
                    templateCode, tenant.getId());
            return;
        }
        List<SysRolePermission> templatePermissions = rolePermissionMapper.selectList(
                Wrappers.lambdaQuery(SysRolePermission.class)
                        .eq(SysRolePermission::getRoleId, template.getId()));
        for (SysRolePermission templatePermission : templatePermissions) {
            SysRolePermission relation = new SysRolePermission();
            relation.setRoleId(role.getId());
            relation.setPermissionId(templatePermission.getPermissionId());
            relation.setStatus(TenantConstants.STATUS_ACTIVE);
            relation.setCreatedAt(now);
            relation.setUpdatedAt(now);
            rolePermissionMapper.insert(relation);
        }
    }

    private static String operatorName() {
        String username = AuthContext.getUsername();
        if (username != null && !username.isBlank()) {
            return username;
        }
        String scoped = TenantScopeHolder.currentUsername();
        return scoped == null || scoped.isBlank() ? "system" : scoped;
    }

    public TenantVO toVO(SysTenant tenant) {
        TenantVO vo = new TenantVO();
        vo.setId(tenant.getId());
        vo.setCode(tenant.getCode());
        vo.setName(tenant.getName());
        vo.setPid(tenant.getPid());
        if (tenant.getPid() != null) {
            SysTenant parent = tenantMapper.selectById(tenant.getPid());
            vo.setParentName(parent == null ? null : parent.getName());
        }
        vo.setTenantKind(tenant.getTenantKind());
        vo.setRootEnterpriseId(tenant.getRootEnterpriseId());
        vo.setPath(tenant.getPath());
        vo.setDepth(tenant.getDepth());
        vo.setSortOrder(tenant.getSortOrder());
        vo.setStatus(tenant.getStatus());
        vo.setRemark(tenant.getRemark());
        vo.setCurrentInstanceId(tenant.getCurrentInstanceId());
        vo.setCreatedAt(tenant.getCreatedAt());
        return vo;
    }

    private static String normalizeVisibility(String raw) {
        if (TenantConstants.VISIBILITY_SELF_ONLY.equalsIgnoreCase(raw)) {
            return TenantConstants.VISIBILITY_SELF_ONLY;
        }
        if (TenantConstants.VISIBILITY_TENANT_SUBTREE.equalsIgnoreCase(raw)) {
            return TenantConstants.VISIBILITY_TENANT_SUBTREE;
        }
        return TenantConstants.VISIBILITY_TENANT;
    }
}
