package com.buukle.agent.common.security;

import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.SessionTypeCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.SessionSurface;
import com.buukle.agent.common.context.SessionSurfaceHolder;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;

import java.util.Set;

/**
 * Single access rule for sessions.
 *
 * <p>Visibility and operation are deliberately separate:
 * <ul>
 *   <li>{@link #canRead} — tenant administrators may read every session in their visible
 *       tenants; ordinary users only their own, regardless of tenant visibility level.</li>
 *   <li>{@link #canWrite} — only the creator (or a platform super admin) may operate a session;
 *       internal sessions (router / worker / group router) are always read-only, and a project
 *       assistant baseline is writable only by the runtime/analysis path.</li>
 * </ul>
 */
public final class SessionAccessPolicy {

    private static final Set<String> INTERNAL_SESSION_TYPES = Set.of(
            SessionTypeCodes.ROUTER,
            SessionTypeCodes.WORKER,
            SessionTypeCodes.GROUP_ROUTER);

    private SessionAccessPolicy() {
    }

    public static boolean canRead(Long tenantId, String createdBy, String sessionType) {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (isPlatformAdminContext(scope) && !isPlatformTenant(tenantId)) {
            // Platform administrators default to aggregate/audit views and must not read
            // enterprise conversation content without a separate audited grant.
            return false;
        }
        if (AuthContext.isSuperAdmin() && !isPlatformAdminContext(scope)
                && !isPlatformTenant(tenantId)) {
            return false;
        }
        if (!tenantVisible(tenantId)) {
            return false;
        }
        if (isTenantAdmin()) {
            return true;
        }
        return isOwner(createdBy);
    }

    /**
     * Write check when the caller only has the session type.
     *
     * <p>A project router without its parent id is treated as a baseline and is therefore read-only;
     * callers that have a {@code SessionVO} must use the overload with {@code parentSessionId} so a
     * user fork remains writable by its owner.
     */
    public static boolean canWrite(Long tenantId, String createdBy, String sessionType) {
        return canWrite(tenantId, createdBy, sessionType, null);
    }

    public static boolean canWrite(Long tenantId, String createdBy, String sessionType,
                                   Long parentSessionId) {
        if (isCanonicalProjectRouter(sessionType, parentSessionId)) {
            // The tenant-level project baseline is refreshed by the runtime, never edited from
            // the console. HTTP callers always run on CONSOLE/WIDGET, so this only opens the
            // internal analysis path.
            return systemSurface();
        }
        if (isInternal(sessionType)) {
            // Internal sessions are read-only from the console; only system/runtime callers may run them.
            return AuthContext.isSuperAdmin() && systemSurface();
        }
        // Background/system tasks have no username; they are trusted callers.
        if (AuthContext.getUsername() == null) {
            return true;
        }
        // Write access belongs only to the creator; administrators have read-only management views.
        return isOwner(createdBy);
    }

    public static boolean isInternal(String sessionType) {
        return sessionType != null && INTERNAL_SESSION_TYPES.contains(sessionType);
    }

    /** A project assistant baseline is the canonical session (no parent) of a project. */
    public static boolean isCanonicalProjectRouter(String sessionType, Long parentSessionId) {
        return SessionTypeCodes.PROJECT_ROUTER.equals(sessionType) && parentSessionId == null;
    }

    public static boolean isTenantAdmin() {
        return AuthContext.isSuperAdmin() || AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT);
    }

    private static boolean tenantVisible(Long tenantId) {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        return scope == null || tenantId == null || scope.visibleTo(tenantId);
    }

    private static boolean isPlatformAdminContext(TenantScope scope) {
        return scope != null && scope.isPlatform()
                && (AuthContext.isSuperAdmin() || AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT));
    }

    private static boolean isPlatformTenant(Long tenantId) {
        return tenantId != null && tenantId == TenantKind.PLATFORM_TENANT_ID;
    }

    private static boolean isOwner(String createdBy) {
        String username = AuthContext.getUsername();
        return username != null && username.equals(createdBy);
    }

    private static boolean systemSurface() {
        SessionSurface surface = SessionSurfaceHolder.current();
        return surface == null || surface == SessionSurface.INTERNAL;
    }
}
