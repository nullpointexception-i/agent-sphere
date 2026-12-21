package com.buukle.agent.common.constant;

/**
 * Unified resource ownership scope.
 *
 * <p>New rows use one of {@link #PLATFORM}, {@link #ENTERPRISE},
 * {@link #ORGANIZATION} or {@link #USER}. {@link #LEGACY_TENANT} remains a
 * compatibility value for historical {@code owner_scope = 'TENANT'} rows until
 * the resource modules are migrated.
 */
public final class ResourceScope {

    public static final String PLATFORM = "PLATFORM";
    public static final String ENTERPRISE = "ENTERPRISE";
    public static final String ORGANIZATION = "ORGANIZATION";
    public static final String USER = "USER";
    public static final String LEGACY_TENANT = "TENANT";

    private ResourceScope() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            return USER;
        }
        String value = raw.trim().toUpperCase();
        if (PLATFORM.equals(value)
                || ENTERPRISE.equals(value)
                || ORGANIZATION.equals(value)
                || USER.equals(value)
                || LEGACY_TENANT.equals(value)) {
            return value;
        }
        return USER;
    }

    public static String fromTenantKind(String tenantKind) {
        if (TenantKind.isPlatform(tenantKind)) {
            return PLATFORM;
        }
        if (TenantKind.isEnterprise(tenantKind)) {
            return ENTERPRISE;
        }
        if (TenantKind.isOrganization(tenantKind)) {
            return ORGANIZATION;
        }
        return USER;
    }

    /**
     * Resolve an API requested scope. Legacy {@code TENANT} maps to the shared
     * scope matching the current tenant kind; explicit new values are preserved.
     */
    public static String resolveRequested(String requested, String currentTenantKind) {
        if (requested == null || requested.isBlank()) {
            return USER;
        }
        String value = requested.trim().toUpperCase();
        if (LEGACY_TENANT.equals(value)) {
            if (TenantKind.isPlatform(currentTenantKind)) {
                return PLATFORM;
            }
            if (TenantKind.isEnterprise(currentTenantKind)) {
                return ENTERPRISE;
            }
            if (TenantKind.isOrganization(currentTenantKind)) {
                return ORGANIZATION;
            }
            return LEGACY_TENANT;
        }
        return normalize(value);
    }

    /** Explicit shared owner scope values understood by SQL and services. */
    public static java.util.List<String> sharedScopes() {
        return java.util.List.of(PLATFORM, ENTERPRISE, ORGANIZATION, LEGACY_TENANT);
    }

    public static boolean isShared(String raw) {
        String value = normalize(raw);
        return PLATFORM.equals(value)
                || ENTERPRISE.equals(value)
                || ORGANIZATION.equals(value)
                || LEGACY_TENANT.equals(value);
    }

    public static boolean isPersonal(String raw) {
        return USER.equals(normalize(raw));
    }
}
