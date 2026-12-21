package com.buukle.agent.common.resource;

import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;

import java.util.Locale;

/**
 * Central access policy for resource ownership and enterprise sharing.
 *
 * <p>Personal resources are visible only to their creator in the current tenant:
 * {@code owner_scope = USER AND created_by = username AND tenant_id = tenantId}.
 * Enterprise shared resources belong to the enterprise root tenant:
 * {@code owner_scope = ENTERPRISE AND tenant_id = enterpriseRootId}; enterprises and
 * their organizations may read them, while writes require the enterprise root context
 * and an administrator permission.
 *
 * <p>All methods fail closed when authentication or tenant context is missing.
 */
public final class ResourceAccessPolicy {

    private ResourceAccessPolicy() {
    }

    /**
     * Returns the authenticated username.
     *
     * @throws BizException with {@link CommonErrorCode#UNAUTHORIZED} when the username is missing
     */
    public static String requireCurrentUsername() {
        String username = AuthContext.getUsername();
        if (username == null || username.isBlank()) {
            throw unauthorized("Current username is missing from AuthContext");
        }
        return username;
    }

    /**
     * Returns the current tenant id from the active {@link TenantScope} context.
     *
     * @throws BizException with {@link CommonErrorCode#FORBIDDEN} when no current tenant exists
     */
    public static Long requireCurrentTenantId() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        Long tenantId = scope == null ? null : scope.currentTenantId();
        if (tenantId == null) {
            throw forbidden("Current tenant id is missing from tenant context");
        }
        return tenantId;
    }

    /**
     * Returns the current tenant scope, requiring a non-null current tenant id.
     *
     * @throws BizException with {@link CommonErrorCode#FORBIDDEN} when the scope is missing
     */
    public static TenantScope requireCurrentTenantScope() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope == null || scope.currentTenantId() == null) {
            throw forbidden("Current tenant scope is missing from tenant context");
        }
        return scope;
    }

    /**
     * Returns the current user and tenant context used for personal resource queries.
     *
     * <p>Query builders should apply:
     * {@code owner_scope = USER, created_by = username, tenant_id = tenantId}.
     * Local capability tables without {@code owner_scope} use
     * {@code created_by = username, tenant_id = tenantId}.
     */
    public static PersonalScope personalScope() {
        return new PersonalScope(requireCurrentUsername(), requireCurrentTenantId());
    }

    /**
     * Validates that a resource row is a personal resource owned by the current user in
     * the current tenant.
     *
     * <p>Passes only when {@code ownerScope} is exactly {@link ResourceScope#USER},
     * {@code createdBy} equals the authenticated username, and {@code tenantId} equals the
     * current tenant id. Null or legacy values are rejected.
     */
    public static void assertPersonalOwnership(String ownerScope, String createdBy, Long tenantId) {
        String username = requireCurrentUsername();
        Long currentTenantId = requireCurrentTenantId();
        if (!isScope(ownerScope, ResourceScope.USER)) {
            throw forbidden("Personal resource requires owner_scope=" + ResourceScope.USER);
        }
        if (!username.equals(createdBy)) {
            throw forbidden("Personal resource is not owned by the current user");
        }
        if (!currentTenantId.equals(tenantId)) {
            throw forbidden("Personal resource does not belong to the current tenant");
        }
    }

    /**
     * Validates access to an enterprise shared resource.
     *
     * <p>Passes ownership validation only when {@code ownerScope} is exactly
     * {@link ResourceScope#ENTERPRISE} and {@code ownerTenantId} equals
     * {@code enterpriseRootId}. The current tenant must belong to the same enterprise
     * (the enterprise root itself or one of its organizations).
     *
     * <p>When {@code canManage} is {@code true} (write operations), the current context
     * must also be the enterprise root tenant itself; organization contexts are read-only
     * inherited views and are rejected for writes.
     *
     * @param ownerScope resource {@code owner_scope}
     * @param ownerTenantId resource {@code tenant_id}
     * @param enterpriseRootId target enterprise root tenant id
     * @param canManage true for write operations, false for read-only inherited access
     */
    public static void assertEnterpriseShared(String ownerScope, Long ownerTenantId,
                                              Long enterpriseRootId, boolean canManage) {
        if (!isScope(ownerScope, ResourceScope.ENTERPRISE)) {
            throw forbidden("Enterprise shared access requires owner_scope=" + ResourceScope.ENTERPRISE);
        }
        if (enterpriseRootId == null) {
            throw forbidden("Enterprise root id is required for enterprise shared access");
        }
        if (ownerTenantId == null || !ownerTenantId.equals(enterpriseRootId)) {
            throw forbidden("Enterprise shared resource must belong to the enterprise root tenant");
        }
        TenantScope scope = requireCurrentTenantScope();
        if (scope.isPlatform()) {
            throw forbidden("Platform context cannot access enterprise shared resources");
        }
        Long currentEnterpriseId = resolveEnterpriseRootId(scope);
        boolean sameEnterprise = enterpriseRootId.equals(currentEnterpriseId)
                || enterpriseRootId.equals(scope.currentTenantId());
        if (!sameEnterprise) {
            throw forbidden("Current tenant does not belong to the target enterprise");
        }
        if (canManage && !isEnterpriseManagementContext(scope, enterpriseRootId)) {
            throw forbidden("Enterprise shared writes require the enterprise root context");
        }
    }

    /**
     * Validates a write operation on an enterprise shared resource.
     *
     * <p>Requires the supplied management permission (or super administrator) in the
     * enterprise root context, in addition to the ownership and enterprise boundary checks.
     */
    public static void assertEnterpriseShared(String ownerScope, Long ownerTenantId,
                                              Long enterpriseRootId, String permissionCode) {
        if (!hasManagePermission(permissionCode)) {
            throw forbidden("Management permission is required for enterprise shared resources");
        }
        assertEnterpriseShared(ownerScope, ownerTenantId, enterpriseRootId, true);
    }

    /**
     * Returns whether the current user holds a management permission for a shared resource.
     *
     * <p>Super administrators pass regardless of permission grants. Callers must still
     * validate the tenant context with {@link #assertEnterpriseShared} or
     * {@link #assertPlatformAdmin}.
     */
    public static boolean hasManagePermission(String permissionCode) {
        if (AuthContext.isSuperAdmin()) {
            return true;
        }
        return permissionCode != null && !permissionCode.isBlank()
                && AuthContext.hasPermission(permissionCode);
    }

    /**
     * Validates that the current context is a platform administrator context.
     *
     * <p>Passes for super administrators, or for callers in the platform tenant context
     * that hold the supplied management permission.
     *
     * @param permissionCode management permission required in the platform tenant context
     */
    public static void assertPlatformAdmin(String permissionCode) {
        TenantScope scope = requireCurrentTenantScope();
        if (AuthContext.isSuperAdmin()) {
            return;
        }
        boolean platformTenant = scope.isPlatform();
        boolean hasPermission = permissionCode != null && !permissionCode.isBlank()
                && AuthContext.hasPermission(permissionCode);
        if (!platformTenant || !hasPermission) {
            throw forbidden("Platform administrator context is required");
        }
    }

    private static Long resolveEnterpriseRootId(TenantScope scope) {
        if (scope.isPlatform()) {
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

    private static boolean isEnterpriseManagementContext(TenantScope scope, Long enterpriseRootId) {
        if (!enterpriseRootId.equals(scope.currentTenantId())) {
            return false;
        }
        return scope.tenantKind() == null || scope.isEnterprise();
    }

    private static boolean isScope(String raw, String expected) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        return expected.equals(raw.trim().toUpperCase(Locale.ROOT));
    }

    private static BizException unauthorized(String message) {
        return new BizException(CommonErrorCode.UNAUTHORIZED, message);
    }

    private static BizException forbidden(String message) {
        return new BizException(CommonErrorCode.FORBIDDEN, message);
    }
}
