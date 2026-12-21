package com.buukle.agent.capability.mcp.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Publish state of one local MCP, used by the "My MCPs" badges. */
@Data
public class McpPublishStateVO implements Serializable {

    private Long mcpId;
    private Boolean published;
    private Long hubMcpId;
    private Integer hubVersion;
    private Boolean hasUnpublished;
    private String scopeKind;
}
