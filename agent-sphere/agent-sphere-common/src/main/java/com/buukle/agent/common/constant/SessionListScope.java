package com.buukle.agent.common.constant;

/** Conversation list scopes used by the chat sidebar. */
public final class SessionListScope {

    /** The caller's user conversations (and own router/worker sessions when role is set). */
    public static final String USER = "USER";
    /** The caller's own group chats (GROUP_ROUTER sessions created by them). */
    public static final String GROUP = "GROUP";
    /**
     * All tenant-level conversations within the current visible scope; tenant administrators only.
     *
     * <p>Legacy view: includes group chats plus the tenant-owned project assistant (baseline and
     * every user fork).
     */
    public static final String TENANT = "TENANT";
    /** Organization administrator management view: all sessions in the organization subtree. */
    public static final String ORGANIZATION = "ORGANIZATION";
    /** Enterprise administrator management view: all sessions in the enterprise subtree. */
    public static final String ENTERPRISE = "ENTERPRISE";

    private SessionListScope() {
    }
}
