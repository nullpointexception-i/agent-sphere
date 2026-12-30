package com.buukle.agent.common.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Unified tool catalog and on-demand loading settings. There is intentionally no
 * global enable switch or mode: thresholds decide whether a catalog is loaded eagerly
 * or exposed through the tool library.
 */
@Data
@Component
@ConfigurationProperties(prefix = "buukle.agent.tool-loading")
public class ToolLoadingProperties {
    private int eagerToolLimit = 30;
    private int eagerSchemaTokenBudget = 8000;
    private int maxLoadedTools = 20;
    private int maxLoadedSchemaTokenBudget = 12000;
    private int searchPageSize = 10;
    private int searchMaxPageSize = 20;
    private int loadBatchMax = 10;
    private int stateTtlHours = 24;
    private List<String> hotToolIds = new ArrayList<>();
    private List<String> hotToolNames = new ArrayList<>();
    private List<String> hotToolTags = new ArrayList<>();

    public int safeSearchPageSize(int requested) {
        if (requested <= 0) {
            requested = searchPageSize;
        }
        return Math.max(1, Math.min(requested, Math.max(1, searchMaxPageSize)));
    }
}
