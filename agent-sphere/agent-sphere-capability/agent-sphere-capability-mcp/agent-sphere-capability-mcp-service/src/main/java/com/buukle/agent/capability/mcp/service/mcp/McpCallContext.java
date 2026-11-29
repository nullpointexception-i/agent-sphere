package com.buukle.agent.capability.mcp.service.mcp;

import com.buukle.agent.common.value.ApiHeader;

import java.util.ArrayList;
import java.util.List;

/**
 * Extra context for a single MCP call: task-level credential and/or dynamic identity headers.
 *
 * <p>Modeled as per-call data instead of mutable transport fields: transports are cached per mcpId,
 * so hanging the credential on the instance would let concurrent tasks overwrite each other.
 */
public final class McpCallContext {

    private static final McpCallContext NONE = new McpCallContext(List.of());

    private final List<ApiHeader> extraHeaders;

    private McpCallContext(List<ApiHeader> extraHeaders) {
        this.extraHeaders = List.copyOf(extraHeaders);
    }

    public static McpCallContext none() {
        return NONE;
    }

    /** Carries the task-level credential; blank means no credential. */
    public static McpCallContext ofTaskCredential(String taskCredential) {
        if (taskCredential == null || taskCredential.isBlank()) {
            return NONE;
        }
        return new McpCallContext(List.of(
                new ApiHeader(McpProtocolConstants.HEADER_TASK_MCP_CREDENTIAL, taskCredential.trim())));
    }

    /** Extra headers computed for one request (for example AS identity headers). */
    public static McpCallContext ofHeaders(List<ApiHeader> headers) {
        if (headers == null || headers.isEmpty()) {
            return NONE;
        }
        return new McpCallContext(headers);
    }

    public List<ApiHeader> extraHeaders() {
        return extraHeaders;
    }

    public boolean isEmpty() {
        return extraHeaders.isEmpty();
    }

    public String header(String name) {
        if (name == null) {
            return null;
        }
        for (ApiHeader header : extraHeaders) {
            if (name.equals(header.name())) {
                return header.value();
            }
        }
        return null;
    }

    /** Merges two contexts, later headers winning on a duplicate name. */
    public McpCallContext merge(McpCallContext other) {
        if (other == null || other.isEmpty()) {
            return this;
        }
        if (isEmpty()) {
            return other;
        }
        List<ApiHeader> merged = new ArrayList<>(extraHeaders);
        for (ApiHeader header : other.extraHeaders) {
            merged.removeIf(existing -> existing.name().equals(header.name()));
            merged.add(header);
        }
        return new McpCallContext(merged);
    }
}
