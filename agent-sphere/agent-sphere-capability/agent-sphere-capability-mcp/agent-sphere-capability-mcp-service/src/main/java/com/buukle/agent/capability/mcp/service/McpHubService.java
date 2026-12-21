package com.buukle.agent.capability.mcp.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.buukle.agent.capability.mcp.dtvo.vo.McpHubVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpPublishStateVO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;

import java.util.List;

/**
 * Two-level MCP Hub: publish from a local MCP into the platform or enterprise library,
 * browse visible hub entries, follow without copying, or install a private copy.
 */
public interface McpHubService {

    /** Publish (or re-publish) one local MCP into the platform or enterprise hub; every call bumps the version. */
    McpHubVO publish(Long mcpId, String publishScope);

    /** Legacy entry point: resolves the publish target from the current tenant context. */
    default McpHubVO publish(Long mcpId) {
        return publish(mcpId, null);
    }

    /** Withdraw the hub entries published from a local MCP and stop auto-updating installed copies. */
    void withdraw(Long mcpId);

    /** Publish state of one local MCP (used for the "My MCPs" badges). */
    McpPublishStateVO publishState(Long mcpId);

    /** Hub entries visible to the current tenant (platform + its enterprise root). */
    IPage<McpHubVO> pageHubMcps(int page, int size, String keyword);

    /** Hub entries filtered by explicit hub scope (PLATFORM / ENTERPRISE). */
    default IPage<McpHubVO> pageHubMcps(int page, int size, String keyword, String scopeKind) {
        return pageHubMcps(page, size, keyword);
    }

    /** One hub entry with its shared auth config, when visible to the current tenant. */
    McpHubVO getHub(Long hubId);

    /** Hub entries the current user follows. */
    List<McpHubVO> listFollowed();

    /** Subscribe to a hub entry without creating a local copy. */
    void follow(Long hubId);

    /** Remove the subscription; installed copies and instance bindings are unaffected. */
    void unfollow(Long hubId);

    /** Install a hub entry as a local copy; the auth config is copied from the hub. */
    McpVO install(Long hubId, Boolean autoUpdate);

    /** Administrator takedown of a hub entry (platform or enterprise governance). */
    void takedown(Long hubId);
}
