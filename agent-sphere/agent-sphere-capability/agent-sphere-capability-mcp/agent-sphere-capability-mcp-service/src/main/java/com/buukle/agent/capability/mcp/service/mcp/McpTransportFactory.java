package com.buukle.agent.capability.mcp.service.mcp;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Factory for creating and caching MCP transport clients.
 * Chooses transport based on serverType: "http" -> Streamable HTTP, "sse" -> Legacy SSE.
 */
@Slf4j
@Component
public class McpTransportFactory {

    // Cache: key = mcpId, value = transport client
    private final ConcurrentMap<Long, McpTransportClient> clientCache = new ConcurrentHashMap<>();
    private final AgentRuntimeProperties.McpConfig mcpConfig;

    public McpTransportFactory(AgentRuntimeProperties properties) {
        this.mcpConfig = properties.getMcp();
    }

    /**
     * Get or create a transport client for the given MCP configuration.
     * Caches the client per mcpId. On initialization failure, tries fallback transport.
     */
    public McpTransportClient getOrCreateClient(Long mcpId, String serverUrl, String serverType, String authConfig) {
        return getOrCreateClient(mcpId, serverUrl, serverType, authConfig, McpCallContext.none());
    }

    /**
     * Get or create a transport client and initialize it with this call's headers.
     *
     * <p>The context is used only for the handshake; subsequent calls pass their own context.
     */
    public McpTransportClient getOrCreateClient(Long mcpId, String serverUrl, String serverType,
                                                String authConfig, McpCallContext callContext) {
        return clientCache.computeIfAbsent(mcpId, id -> {
            McpTransportClient client = createClient(serverUrl, serverType, authConfig);
            try {
                client.initialize(callContext);
            } catch (Exception e) {
                log.warn("Failed to initialize MCP client for mcpId={}, client will retry on next call", mcpId, e);
                // Clear the cache entry so next call retries
                clientCache.remove(mcpId, client);
                throw e;
            }
            return client;
        });
    }

    /**
     * Creates a fresh client and initializes it with this call's headers, without caching.
     *
     * <p>Dynamic-identity MCP servers authenticate every request from the caller's tenant/user
     * headers. A shared cached client would risk carrying another user's handshake state, so the
     * service creates one client per invocation for those servers and closes it afterwards.
     */
    public McpTransportClient createEphemeralClient(String serverUrl, String serverType,
                                                    String authConfig, McpCallContext callContext) {
        McpTransportClient client = createClient(serverUrl, serverType, authConfig);
        try {
            client.initialize(callContext);
            return client;
        } catch (RuntimeException e) {
            closeQuietly(client);
            throw e;
        }
    }

    /**
     * Create a new transport client based on serverType.
     * "http" -> StreamableHttpTransport, "sse" -> LegacySseTransport.
     */
    public McpTransportClient createClient(String serverUrl, String serverType, String authConfig) {
        if (McpProtocolConstants.SERVER_TYPE_SSE.equalsIgnoreCase(serverType)) {
            log.info("Creating Legacy SSE transport for: {}", serverUrl);
            return new LegacySseTransport(serverUrl, authConfig, mcpConfig);
        }
        log.info("Creating Streamable HTTP transport for: {}", serverUrl);
        return new StreamableHttpTransport(serverUrl, serverType, authConfig, mcpConfig);
    }

    /**
     * Evict a cached client (e.g., on configuration change or repeated failures).
     */
    public void evictClient(Long mcpId) {
        McpTransportClient client = clientCache.remove(mcpId);
        closeQuietly(client);
    }

    private void closeQuietly(McpTransportClient client) {
        if (client == null) {
            return;
        }
        try {
            client.close();
        } catch (Exception e) {
            log.warn("Error closing MCP transport client", e);
        }
    }
}
