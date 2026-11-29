package com.buukle.agent.capability.mcp.spi;

/**
 * Identity of the user on whose behalf an MCP call runs.
 *
 * <p>Used by MCP servers that authenticate every request with the calling user's AgentSphere token
 * (see authConfig {@code mode=AS_USER}). The runtime passes the session owner's token captured when
 * the run was created, so tool execution on a virtual thread does not depend on request thread-locals.
 */
public record McpCallerIdentity(Long tenantId, String username, String userToken) {

    public static McpCallerIdentity none() {
        return new McpCallerIdentity(null, null, null);
    }

    public boolean isEmpty() {
        return tenantId == null
                && (username == null || username.isBlank())
                && (userToken == null || userToken.isBlank());
    }
}
