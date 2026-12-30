package com.buukle.agent.runtime.kernel.tool.catalog;

import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.List;

/** Uniform tool metadata used by the catalog, search and activation APIs. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ToolDescriptor implements Serializable {
    private String toolId;
    private String llmToolName;
    private String name;
    private String displayName;
    private String description;
    private String groupId;
    private String groupName;
    private List<String> tags;
    private String accessMode;
    private String securityLevel;
    private String approvalScope;
    private int schemaTokens;
    private boolean systemRequired;
    private boolean hot;
    private RuntimeTool runtimeTool;
}
