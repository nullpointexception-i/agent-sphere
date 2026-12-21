package com.buukle.agent.common.resource;

/**
 * Resource kinds resolved by the runtime shared-resource resolver.
 */
public enum SharedResourceType {
    INSTANCE,
    MODEL_ROUTE,
    MODEL_PROVIDER,
    CAPABILITY_MCP,
    CAPABILITY_SKILL,
    CAPABILITY_CLI;

    /**
     * Returns true for local capability resource kinds (MCP, Skill, CLI).
     */
    public boolean isCapability() {
        return this == CAPABILITY_MCP || this == CAPABILITY_SKILL || this == CAPABILITY_CLI;
    }
}
