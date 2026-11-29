package com.buukle.agent.capability.mcp.service.mcp;

import com.buukle.agent.capability.mcp.exception.CapabilityMcpErrorCode;
import com.buukle.agent.capability.mcp.spi.McpCallerIdentity;
import com.buukle.agent.common.exception.BizException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import com.buukle.agent.common.value.ApiHeader;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * Builds per-call identity headers for MCP servers that authenticate the calling user.
 *
 * <p>Two authConfig shapes are supported:
 * <ul>
 *   <li>static: {@code {"Authorization":"Bearer <token>"}} - applied by {@link McpAuthHeaders};</li>
 *   <li>user: {@code {"mode":"AS_USER"}} - the current user's AgentSphere token is forwarded as
 *       {@code Authorization: Bearer <user token>}; the downstream MCP server introspects it to
 *       resolve tenant and user, so no shared secret or identity duplication is needed.</li>
 * </ul>
 */
@Slf4j
@Component
public class McpAuthContext {

    public static final String MODE_AS_USER = "AS_USER";

    private static final String FIELD_MODE = "mode";
    private static final Set<String> RESERVED_KEYS = Set.of(FIELD_MODE);
    private static final String AUTHORIZATION = "Authorization";
    private static final String BEARER_PREFIX = "Bearer ";
    private static final ObjectMapper JSON = new ObjectMapper();

    public static boolean isReservedKey(String key) {
        return key != null && RESERVED_KEYS.contains(key);
    }

    /** True when authConfig selects user-token forwarding instead of static headers. */
    public boolean isDynamic(String authConfig) {
        return MODE_AS_USER.equalsIgnoreCase(readMode(authConfig));
    }

    /** Merges the caller's bearer token into an existing per-call context. */
    public McpCallContext enrich(String authConfig, McpCallContext base, McpCallerIdentity caller) {
        McpCallContext source = base == null ? McpCallContext.none() : base;
        if (!isDynamic(authConfig)) {
            return source;
        }
        McpCallerIdentity identity = caller == null ? McpCallerIdentity.none() : caller;
        if (!StringUtils.hasText(identity.userToken())) {
            throw new BizException(CapabilityMcpErrorCode.MCP_AUTH_CONFIG_INVALID,
                    "MCP authConfig mode AS_USER requires the caller's AgentSphere token");
        }
        return source.merge(McpCallContext.ofHeaders(java.util.List.of(
                new ApiHeader(AUTHORIZATION, BEARER_PREFIX + identity.userToken().trim()))));
    }

    private static String readMode(String authConfig) {
        if (!StringUtils.hasText(authConfig)) {
            return null;
        }
        try {
            JsonNode node = JSON.readTree(authConfig);
            if (node == null || !node.isObject()) {
                return null;
            }
            JsonNode mode = node.get(FIELD_MODE);
            return mode != null && mode.isValueNode() ? mode.asText() : null;
        } catch (Exception e) {
            return null;
        }
    }
}
