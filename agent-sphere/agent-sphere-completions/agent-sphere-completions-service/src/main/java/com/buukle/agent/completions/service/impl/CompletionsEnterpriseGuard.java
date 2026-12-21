package com.buukle.agent.completions.service.impl;

import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ResourceAccessPolicy;

/**
 * Enterprise ownership and permission guard for completions management.
 *
 * <p>Completions are enterprise shared resources owned by the enterprise root tenant.
 * Enterprise administrators maintain them; organization contexts inherit read-only access.
 */
final class CompletionsEnterpriseGuard {

    private CompletionsEnterpriseGuard() {
    }

    /**
     * Resolves the enterprise root tenant for the current request context.
     *
     * @throws BizException with {@code FORBIDDEN} when the context is missing or not enterprise scoped
     */
    static Long requireEnterpriseRoot() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope == null) {
            throw forbidden("Tenant context is required for completions management");
        }
        if (scope.isPlatform()) {
            throw forbidden("Completions are managed within an enterprise context");
        }
        Long enterpriseRootId = scope.enterpriseId() != null
                ? scope.enterpriseId()
                : (scope.isEnterprise() ? scope.currentTenantId() : null);
        if (enterpriseRootId == null) {
            throw forbidden("Enterprise context is required for completions management");
        }
        return enterpriseRootId;
    }

    /** Validates read-only inherited access (enterprise root or its organizations). */
    static void assertReadable(Long enterpriseRootId) {
        ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, enterpriseRootId, enterpriseRootId, false);
    }

    /**
     * Validates enterprise shared write access.
     *
     * <p>Requires the enterprise root context and the completions management permission
     * (or super administrator). Platform administrators provisioning enterprise defaults may
     * pass with the enterprise creation permission while running inside the new enterprise context.
     */
    static void assertWritable(Long enterpriseRootId, String permissionCode) {
        ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, enterpriseRootId, enterpriseRootId, true);
        if (ResourceAccessPolicy.hasManagePermission(permissionCode)) {
            return;
        }
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope != null && scope.userId() == null && AuthContext.getUserId() == null) {
            // Internal background / provisioning context created by trusted server-side flows.
            return;
        }
        if (isEnterpriseProvisioningAdmin()) {
            return;
        }
        throw forbidden("Completions management permission is required");
    }

    private static boolean isEnterpriseProvisioningAdmin() {
        return AuthContext.hasPermission(PermissionCodes.ADMIN_ENTERPRISE_CREATE)
                || AuthContext.hasPermission(PermissionCodes.ADMIN_TENANT_CREATE);
    }

    private static BizException forbidden(String message) {
        return new BizException(CommonErrorCode.FORBIDDEN, message);
    }
}
