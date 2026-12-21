package com.buukle.agent.common.context;

import com.buukle.agent.common.constant.TenantKind;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Unified organization context for one request or background task.
 *
 * <p>It keeps the enterprise boundary, current organization, hierarchy path,
 * visible/manageable organization sets and inherited owners in one immutable
 * value so resource modules no longer rely on ad-hoc tenant holder switches.
 */
public final class OrgScope {

    private final Long userId;
    private final String username;
    private final String tenantKind;
    private final Long enterpriseId;
    private final Long currentOrgId;
    private final String orgPath;
    private final Set<Long> visibleOrgIds;
    private final Set<Long> manageableOrgIds;
    private final Set<Long> inheritedOwnerIds;
    private final boolean selfOnly;
    private final boolean platform;

    public OrgScope(Long userId, String username, String tenantKind,
                    Long enterpriseId, Long currentOrgId, String orgPath,
                    Set<Long> visibleOrgIds, Set<Long> manageableOrgIds,
                    Set<Long> inheritedOwnerIds, boolean selfOnly) {
        this.userId = userId;
        this.username = username;
        this.tenantKind = TenantKind.normalize(tenantKind);
        this.enterpriseId = enterpriseId;
        this.currentOrgId = currentOrgId;
        this.orgPath = orgPath;
        this.visibleOrgIds = immutableCopy(visibleOrgIds);
        this.manageableOrgIds = immutableCopy(
                manageableOrgIds == null ? visibleOrgIds : manageableOrgIds);
        this.inheritedOwnerIds = immutableCopy(inheritedOwnerIds);
        this.selfOnly = selfOnly;
        this.platform = TenantKind.PLATFORM.equals(this.tenantKind);
    }

    public static OrgScope empty(Long userId, String username) {
        return new OrgScope(userId, username, null, null, null, null,
                Set.of(), Set.of(), Set.of(), true);
    }

    public static OrgScope from(TenantScope scope, Collection<Long> inheritedOwnerIds) {
        if (scope == null) {
            return empty(null, null);
        }
        return new OrgScope(
                scope.userId(),
                scope.username(),
                scope.tenantKind(),
                scope.enterpriseId(),
                scope.currentTenantId(),
                scope.path(),
                scope.visibleTenantIds(),
                scope.manageableTenantIds(),
                inheritedOwnerIds == null ? Set.of() : new LinkedHashSet<>(inheritedOwnerIds),
                scope.selfOnly());
    }

    private static Set<Long> immutableCopy(Set<Long> source) {
        if (source == null || source.isEmpty()) {
            return Set.of();
        }
        return Collections.unmodifiableSet(new LinkedHashSet<>(source));
    }

    public Long userId() {
        return userId;
    }

    public String username() {
        return username;
    }

    public String tenantKind() {
        return tenantKind;
    }

    public Long enterpriseId() {
        return enterpriseId;
    }

    public Long currentOrgId() {
        return currentOrgId;
    }

    public String orgPath() {
        return orgPath;
    }

    public Set<Long> visibleOrgIds() {
        return visibleOrgIds;
    }

    public Set<Long> manageableOrgIds() {
        return manageableOrgIds;
    }

    public Set<Long> inheritedOwnerIds() {
        return inheritedOwnerIds;
    }

    public boolean selfOnly() {
        return selfOnly;
    }

    public boolean platform() {
        return platform;
    }

    public boolean enterprise() {
        return TenantKind.ENTERPRISE.equals(tenantKind);
    }

    public boolean organization() {
        return TenantKind.ORGANIZATION.equals(tenantKind);
    }

    public boolean canManageOrg(Long orgId) {
        return orgId != null && manageableOrgIds.contains(orgId);
    }

    public boolean visibleOrg(Long orgId) {
        return orgId != null && visibleOrgIds.contains(orgId);
    }

    @Override
    public String toString() {
        return "OrgScope{user=" + userId
                + ", kind=" + tenantKind
                + ", enterprise=" + enterpriseId
                + ", currentOrg=" + currentOrgId
                + ", path=" + orgPath
                + ", visible=" + visibleOrgIds
                + ", manageable=" + manageableOrgIds
                + ", inherited=" + inheritedOwnerIds
                + ", selfOnly=" + selfOnly + '}';
    }
}
