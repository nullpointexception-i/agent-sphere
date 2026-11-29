package com.buukle.agent.application.dtvo.enums;

import java.util.Set;

/** Roles assignable to members of one application. */
public enum ApplicationMemberRole {
    OWNER,
    ADMIN,
    MEMBER;

    public static final Set<String> ALL = Set.of(OWNER.name(), ADMIN.name(), MEMBER.name());

    /** Display/selection order used by the management UI. */
    public static java.util.List<String> codes() {
        return java.util.List.of(OWNER.name(), ADMIN.name(), MEMBER.name());
    }
}
