package com.buukle.agent.common.context;

import com.buukle.agent.common.constant.ResourceScope;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Helpers that inspect the current request context for resource scope resolution. */
public final class ResourceScopeContext {

    private ResourceScopeContext() {
    }

    public static TenantScope currentTenantScope() {
        return TenantScopeHolder.currentOrFallback();
    }

    public static OrgScope currentOrgScope() {
        OrgScope orgScope = OrgScopeHolder.get();
        if (orgScope != null) {
            return orgScope;
        }
        TenantScope tenantScope = currentTenantScope();
        return tenantScope == null ? null : OrgScope.from(tenantScope, inheritedIds(tenantScope));
    }

    public static String currentTenantKind() {
        OrgScope orgScope = OrgScopeHolder.get();
        if (orgScope != null && orgScope.tenantKind() != null) {
            return orgScope.tenantKind();
        }
        TenantScope scope = currentTenantScope();
        return scope == null ? null : scope.tenantKind();
    }

    public static String resolveRequestedScope(String requested) {
        return ResourceScope.resolveRequested(requested, currentTenantKind());
    }

    public static Long currentEnterpriseId() {
        OrgScope orgScope = currentOrgScope();
        return orgScope == null ? null : orgScope.enterpriseId();
    }

    public static Long currentOrgId() {
        OrgScope orgScope = currentOrgScope();
        return orgScope == null ? null : orgScope.currentOrgId();
    }

    public static Set<Long> inheritedOwnerIds() {
        OrgScope orgScope = currentOrgScope();
        return orgScope == null ? Set.of() : orgScope.inheritedOwnerIds();
    }

    public static List<Long> inheritedOwnerOrder() {
        OrgScope orgScope = currentOrgScope();
        if (orgScope == null) {
            return List.of();
        }
        List<Long> order = new ArrayList<>(orgScope.inheritedOwnerIds());
        // Path order is platform -> enterprise -> parent organization -> current organization;
        // runtime resolution must prefer the nearest owner first (current -> ancestors -> platform).
        java.util.Collections.reverse(order);
        return order;
    }

    public static Long ownerTenantIdFor(String resolvedScope, TenantScope scope) {
        if (scope == null) {
            return null;
        }
        String normalized = ResourceScope.normalize(resolvedScope);
        if (ResourceScope.ENTERPRISE.equals(normalized)) {
            return scope.enterpriseId() != null ? scope.enterpriseId() : scope.currentTenantId();
        }
        if (ResourceScope.ORGANIZATION.equals(normalized)) {
            return scope.currentTenantId();
        }
        if (ResourceScope.PLATFORM.equals(normalized)) {
            return scope.currentTenantId();
        }
        return scope.currentTenantId();
    }

    /** Widen a self-only request scope so inherited shared resources can be read. */
    public static TenantScope widenForSharedRead(TenantScope scope) {
        if (scope == null) {
            return null;
        }
        Set<Long> visible = new LinkedHashSet<>(scope.visibleTenantIds());
        visible.addAll(inheritedIds(scope));
        if (!scope.selfOnly() && visible.equals(scope.visibleTenantIds())) {
            return scope;
        }
        return new TenantScope(
                scope.userId(),
                scope.username(),
                scope.currentTenantId(),
                visible,
                false,
                scope.manageableTenantIds(),
                scope.subtreeVisible(),
                scope.tenantKind(),
                scope.rootEnterpriseId(),
                scope.path(),
                scope.depth());
    }

    private static Set<Long> inheritedIds(TenantScope scope) {
        if (scope == null) {
            return Set.of();
        }
        LinkedHashSet<Long> ids = new LinkedHashSet<>();
        if (scope.path() != null && !scope.path().isBlank()) {
            for (String part : scope.path().split("/")) {
                if (part.isBlank()) {
                    continue;
                }
                try {
                    ids.add(Long.parseLong(part));
                } catch (NumberFormatException ignored) {
                    // Ignore malformed path fragments.
                }
            }
        }
        if (scope.currentTenantId() != null) {
            ids.add(scope.currentTenantId());
        }
        return ids;
    }
}
