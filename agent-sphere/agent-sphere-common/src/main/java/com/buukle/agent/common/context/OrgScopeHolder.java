package com.buukle.agent.common.context;

import java.util.function.Supplier;

/** Request/task scoped holder for {@link OrgScope}. */
public final class OrgScopeHolder {

    private static final InheritableThreadLocal<OrgScope> HOLDER = new InheritableThreadLocal<>();

    private OrgScopeHolder() {
    }

    public static void start(OrgScope scope) {
        if (scope == null) {
            HOLDER.remove();
        } else {
            HOLDER.set(scope);
        }
    }

    public static OrgScope get() {
        return HOLDER.get();
    }

    public static OrgScope currentOrFromTenantScope() {
        OrgScope scope = HOLDER.get();
        if (scope != null) {
            return scope;
        }
        TenantScope tenantScope = TenantScopeHolder.get();
        return tenantScope == null ? null : OrgScope.from(tenantScope, null);
    }

    public static <T> T withoutOrgScope(Supplier<T> supplier) {
        OrgScope saved = HOLDER.get();
        HOLDER.remove();
        try {
            return supplier.get();
        } finally {
            if (saved != null) {
                HOLDER.set(saved);
            }
        }
    }

    public static void clear() {
        HOLDER.remove();
    }
}
