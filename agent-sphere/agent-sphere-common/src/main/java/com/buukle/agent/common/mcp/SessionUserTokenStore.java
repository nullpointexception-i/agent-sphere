package com.buukle.agent.common.mcp;

import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBucket;
import org.redisson.api.RedissonClient;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Stores the user's AgentSphere token per session for outbound calls made by background threads.
 *
 * <p>Chat runs execute on virtual threads, which do not inherit {@code InheritableThreadLocal}
 * values, so {@code AuthContext.getToken()} is unavailable when a tool calls a downstream MCP server.
 * The token is captured on the request thread when the run is created and read back by tool
 * execution, so user-scoped MCP calls (Insight) can forward the real caller identity.
 *
 * <p>Redis rather than an in-process map: the backend runs replicas=2 and tool execution may land on
 * a different replica than the request that created the run.
 */
@Slf4j
@Component
public class SessionUserTokenStore {

    /** Matches the login token's sliding validity; an expired token is rejected by introspection anyway. */
    public static final Duration DEFAULT_TTL = Duration.ofDays(30);

    private static final String KEY_PREFIX = "runtime:session:user-token:";

    private final RedissonClient redissonClient;

    public SessionUserTokenStore(RedissonClient redissonClient) {
        this.redissonClient = redissonClient;
    }

    public void put(Long sessionId, String token) {
        if (sessionId == null || token == null || token.isBlank()) {
            return;
        }
        try {
            bucket(sessionId).set(token, DEFAULT_TTL);
        } catch (Exception e) {
            // A failed write degrades to "no user token" for later MCP calls; fail loudly so the
            // missing identity is traceable instead of surfacing only as a downstream 401.
            log.error("[MCP] failed to store the user token for session {}", sessionId, e);
        }
    }

    public String get(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        try {
            return bucket(sessionId).get();
        } catch (Exception e) {
            log.error("[MCP] failed to read the user token for session {}", sessionId, e);
            return null;
        }
    }

    public void evict(Long sessionId) {
        if (sessionId == null) {
            return;
        }
        try {
            bucket(sessionId).delete();
        } catch (Exception e) {
            log.warn("[MCP] failed to clear the user token for session {}", sessionId, e);
        }
    }

    private RBucket<String> bucket(Long sessionId) {
        return redissonClient.getBucket(KEY_PREFIX + sessionId);
    }
}
