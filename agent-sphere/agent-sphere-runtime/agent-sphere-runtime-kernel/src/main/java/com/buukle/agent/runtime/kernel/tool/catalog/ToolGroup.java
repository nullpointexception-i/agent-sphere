package com.buukle.agent.runtime.kernel.tool.catalog;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Display namespace for tools; never used as a type or policy discriminator. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ToolGroup implements Serializable {
    private String groupId;
    private String name;
    private int toolCount;
    private int loadedCount;
}
