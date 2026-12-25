package com.buukle.agent.capability.mcp.spi;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.buukle.agent.capability.mcp.dtvo.dto.CreateMcpDTO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpTestResultVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpToolInfoVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;

import java.time.LocalDateTime;
import java.util.List;

public interface CapabilityMcpSpi {
    McpVO createMcp(CreateMcpDTO dto);

    McpVO getMcp(Long id);

    /**
     * Internal/runtime MCP lookup for an instance capability after the session/instance has been
     * validated. Reads the current tenant's MCP definitions regardless of the creator. UI/admin
     * paths must use {@link #getMcp(Long)}.
     */
    McpVO getMcpForRuntime(Long id);

    List<McpVO> listMcps(String keyword, LocalDateTime startTime, LocalDateTime endTime);

    IPage<McpVO> pageMcps(int page, int size, String keyword, LocalDateTime startTime, LocalDateTime endTime);

    McpVO updateMcp(Long id, CreateMcpDTO dto);

    void deleteMcp(Long id);

    void batchDeleteMcp(java.util.List<Long> ids);

    List<McpVO> listMcpsByIds(List<Long> ids);

    /**
     * Looks up a tenant MCP by its logical capability key (for example {@code insight}).
     * Used by application instance provisioning so templates reference a stable key instead of a
     * mutable display name or a hard-coded id.
     *
     * @return the MCP, or null when no MCP with this key exists in the current tenant
     */
    default McpVO findByCapabilityKey(String capabilityKey) {
        return null;
    }

    String executeTool(String serverUrl, String toolName, String argumentsJson);

    /**
     * Tool call with a task-level credential.
     *
     * <p>The credential is injected as the {@code X-Task-Mcp-Credential} header so the MCP server can
     * identify the owner of this call (Bole uses it to tell which user's research task it belongs to).
     * When null it is fully equivalent to the three-argument version.
     *
     * <p>Added as an overload instead of changing the three-argument signature: existing
     * implementations and callers (paths outside ToolExecutor) need no change.
     */
    default String executeTool(String serverUrl, String toolName, String argumentsJson, String taskMcpCredential) {
        return executeTool(serverUrl, toolName, argumentsJson);
    }

    /**
     * Tool call with the caller identity, used by dynamic-auth MCP servers (authConfig AS_HMAC).
     * The default delegates to the credential-only overload so existing implementations compile.
     */
    default String executeTool(String serverUrl, String toolName, String argumentsJson,
                               String taskMcpCredential, McpCallerIdentity caller) {
        return executeTool(serverUrl, toolName, argumentsJson, taskMcpCredential);
    }

    /**
     * Executes a local MCP by primary key. The id is authoritative: no serverUrl lookup is performed,
     * so a followed hub MCP with the same URL can never shadow the local definition.
     */
    String executeToolById(Long mcpId, String toolName, String argumentsJson, String taskMcpCredential);

    /** Identity-aware variant of {@link #executeToolById(Long, String, String, String)}. */
    default String executeToolById(Long mcpId, String toolName, String argumentsJson,
                                   String taskMcpCredential, McpCallerIdentity caller) {
        return executeToolById(mcpId, toolName, argumentsJson, taskMcpCredential);
    }

    /** Internal/runtime execution for an MCP bound to the validated instance. */
    default String executeToolByIdForRuntime(Long mcpId, String toolName, String argumentsJson,
                                             String taskMcpCredential, McpCallerIdentity caller) {
        return executeToolById(mcpId, toolName, argumentsJson, taskMcpCredential, caller);
    }

    /**
     * Executes a followed hub MCP by hub id using the hub's current shared auth config.
     */
    String executeHubTool(Long hubId, String toolName, String argumentsJson, String taskMcpCredential);

    /** Identity-aware variant of {@link #executeHubTool(Long, String, String, String)}. */
    default String executeHubTool(Long hubId, String toolName, String argumentsJson,
                                  String taskMcpCredential, McpCallerIdentity caller) {
        return executeHubTool(hubId, toolName, argumentsJson, taskMcpCredential);
    }

    /**
     * Discover tools from an MCP server at runtime.
     * Implemented in Phase 5 with full MCP protocol client.
     * Returns empty list if not yet implemented or if discovery fails.
     */
    default List<McpToolInfoVO> listMcpTools(Long mcpId) {
        return List.of();
    }

    /**
     * Identity-aware tool discovery, required by dynamic-auth MCP servers that reject handshakes
     * without tenant/user headers.
     */
    default List<McpToolInfoVO> listMcpTools(Long mcpId, McpCallerIdentity caller) {
        return listMcpTools(mcpId);
    }

    /** Internal/runtime tool discovery for an MCP bound to the validated instance. */
    default List<McpToolInfoVO> listMcpToolsForRuntime(Long mcpId, McpCallerIdentity caller) {
        return listMcpTools(mcpId, caller);
    }

    /**
     * Connection test: performs an initialize handshake against the registered server and returns
     * reachability, protocol version and tool count.
     */
    McpTestResultVO testConnection(Long mcpId);

    /**
     * Calls one tool of the MCP identified by mcpId (used by the frontend "try it" action).
     * See {@link #executeTool(String, String, String)} for the serverUrl variant.
     */
    String callToolByMcpId(Long mcpId, String toolName, String argumentsJson);
}
