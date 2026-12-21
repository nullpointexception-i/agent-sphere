package com.buukle.agent.common.constant;

/**
 * Tenant tree node kind stored in {@code sys_tenant.tenant_kind}.
 *
 * <p>{@link #PLATFORM} is reserved for the single platform tenant; every other
 * top-level tenant is an {@link #ENTERPRISE}, and organizations form a
 * multi-level tree under an enterprise.
 */
public final class TenantKind {

    public static final String PLATFORM = "PLATFORM";
    public static final String ENTERPRISE = "ENTERPRISE";
    public static final String ORGANIZATION = "ORGANIZATION";
    public static final long PLATFORM_TENANT_ID = 1L;

    private TenantKind() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String value = raw.trim().toUpperCase();
        if (PLATFORM.equals(value) || ENTERPRISE.equals(value) || ORGANIZATION.equals(value)) {
            return value;
        }
        return null;
    }

    public static boolean isPlatform(String raw) {
        return PLATFORM.equals(normalize(raw));
    }

    public static boolean isEnterprise(String raw) {
        return ENTERPRISE.equals(normalize(raw));
    }

    public static boolean isOrganization(String raw) {
        return ORGANIZATION.equals(normalize(raw));
    }
}
