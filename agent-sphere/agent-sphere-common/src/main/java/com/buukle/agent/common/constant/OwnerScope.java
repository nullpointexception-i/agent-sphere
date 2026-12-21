package com.buukle.agent.common.constant;

/**
 * Compatibility facade for existing {@code owner_scope} call sites.
 * New code should use {@link ResourceScope} and {@link #TENANT} is kept as the
 * legacy shared scope value.
 */
public final class OwnerScope {

    public static final String USER = ResourceScope.USER;
    public static final String TENANT = ResourceScope.LEGACY_TENANT;
    public static final String PLATFORM = ResourceScope.PLATFORM;
    public static final String ENTERPRISE = ResourceScope.ENTERPRISE;
    public static final String ORGANIZATION = ResourceScope.ORGANIZATION;

    private OwnerScope() {
    }

    public static String normalize(String raw) {
        return ResourceScope.normalize(raw);
    }

    /** True for any shared/administrator-managed owner scope. */
    public static boolean isTenant(String raw) {
        return ResourceScope.isShared(raw);
    }

    public static boolean isShared(String raw) {
        return ResourceScope.isShared(raw);
    }

    public static java.util.List<String> sharedScopes() {
        return ResourceScope.sharedScopes();
    }
}
