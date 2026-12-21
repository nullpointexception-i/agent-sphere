package com.buukle.agent.instance.dtvo.enums;

/** Workspace document list scopes. */
public final class DocumentListScope {

    /** Documents created by the current user. */
    public static final String MINE = "mine";

    /** Tenant documents created by other users (legacy shared scope). */
    public static final String TEAM = "team";
    /** Organization shared document space. */
    public static final String ORGANIZATION = "organization";
    /** Enterprise shared document space. */
    public static final String ENTERPRISE = "enterprise";

    private DocumentListScope() {
    }
}
