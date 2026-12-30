package com.buukle.agent.runtime.kernel.tool.catalog;

import com.buukle.agent.common.config.ToolLoadingProperties;
import com.buukle.agent.common.metrics.ToolLoadingMetrics;
import com.buukle.agent.instance.dtvo.vo.LoadedToolRecordVO;
import com.buukle.agent.instance.spi.SessionToolStateSpi;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Thread-safe active tool registry. All tools are treated uniformly as catalog tools;
 * persistence only stores the opaque catalog toolId.
 */
@Slf4j
public class ToolActivationRegistry implements Serializable {

    private final RuntimeToolCatalog catalog;
    private final ToolLoadingProperties properties;
    private final transient SessionToolStateSpi stateSpi;
    private transient ToolLoadingMetrics metrics;
    private final Long sessionId;
    private final Long tenantId;
    private final Long runId;
    private final Set<String> requiredIds;
    private final Set<String> hotIds;
    private final Set<String> dynamicIds = new LinkedHashSet<>();
    private final Map<String, RuntimeTool> active = new LinkedHashMap<>();
    private int dynamicSchemaTokens;

    public ToolActivationRegistry(RuntimeToolCatalog catalog,
                                  ToolLoadingProperties properties,
                                  SessionToolStateSpi stateSpi,
                                  Long sessionId,
                                  Long tenantId,
                                  Long runId,
                                  Collection<String> requiredIds,
                                  Collection<String> hotIds,
                                  Collection<String> initialActiveIds,
                                  List<LoadedToolRecordVO> persistedRecords) {
        this.catalog = catalog;
        this.properties = properties == null ? new ToolLoadingProperties() : properties;
        this.stateSpi = stateSpi;
        this.sessionId = sessionId;
        this.tenantId = tenantId;
        this.runId = runId;
        this.requiredIds = requiredIds == null ? Set.of() : new LinkedHashSet<>(requiredIds);
        this.hotIds = hotIds == null ? Set.of() : new LinkedHashSet<>(hotIds);
        if (initialActiveIds != null) {
            for (String id : initialActiveIds) {
                addActive(id);
            }
        }
        restorePersisted(persistedRecords);
    }

    private void addActive(String toolId) {
        ToolDescriptor d = catalog.getByToolId(toolId);
        if (d == null || active.containsKey(toolId)) return;
        active.put(toolId, d.getRuntimeTool());
    }

    private void restorePersisted(List<LoadedToolRecordVO> records) {
        if (records == null || records.isEmpty()) return;
        List<LoadedToolRecordVO> sorted = new ArrayList<>(records);
        sorted.sort(Comparator.comparing(LoadedToolRecordVO::getLoadedAt,
                Comparator.nullsLast(Comparator.reverseOrder())));
        for (LoadedToolRecordVO record : sorted) {
            if (record == null || record.getToolId() == null) continue;
            String id = record.getToolId();
            ToolDescriptor d = catalog.getByToolId(id);
            if (d == null || requiredIds.contains(id) || hotIds.contains(id)) continue;
            if (active.containsKey(id)) continue;
            if (dynamicIds.size() + 1 > properties.getMaxLoadedTools()) continue;
            int cost = tokenCost(d);
            if (dynamicSchemaTokens + cost > properties.getMaxLoadedSchemaTokenBudget()) continue;
            dynamicIds.add(id);
            dynamicSchemaTokens += cost;
            addActive(id);
        }
    }

    public RuntimeToolCatalog catalog() {
        return catalog;
    }

    public void attachMetrics(ToolLoadingMetrics metrics) {
        this.metrics = metrics;
    }

    public ToolLoadingMetrics metrics() {
        return metrics;
    }

    public ToolLoadingProperties properties() {
        return properties;
    }

    public synchronized boolean isRequired(String toolId) {
        return toolId != null && requiredIds.contains(toolId);
    }

    public synchronized boolean requiredOnly(String toolId) {
        return toolId != null && requiredIds.contains(toolId);
    }

    public synchronized List<RuntimeTool> activeToolsSnapshot() {
        List<RuntimeTool> out = new ArrayList<>(active.values());
        out.sort(Comparator.comparing(RuntimeTool::getLlmToolName,
                Comparator.nullsLast(String::compareTo)));
        return out;
    }

    public synchronized Set<String> activeToolIds() {
        return new LinkedHashSet<>(active.keySet());
    }

    public synchronized boolean isActive(String toolId) {
        return toolId != null && active.containsKey(toolId);
    }

    public synchronized boolean isActiveLlmName(String llmToolName) {
        ToolDescriptor d = catalog.getByLlmToolName(llmToolName);
        return d != null && active.containsKey(d.getToolId());
    }

    /** Active tools excluding runtime-required protocol tools and tool_lib itself. */
    public synchronized List<ToolDescriptor> loadedDescriptors() {
        List<ToolDescriptor> out = new ArrayList<>();
        for (String id : active.keySet()) {
            if (requiredIds.contains(id)) continue;
            ToolDescriptor d = catalog.getByToolId(id);
            if (d != null) out.add(d);
        }
        out.sort(Comparator.comparing(ToolDescriptor::getName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(ToolDescriptor::getToolId));
        return out;
    }

    public synchronized LoadOutcome load(List<String> requestedIds) {
        LoadOutcome outcome = LoadOutcome.builder()
                .loaded(new ArrayList<>()).alreadyLoaded(new ArrayList<>()).failed(new ArrayList<>()).build();
        if (requestedIds == null || requestedIds.isEmpty()) {
            outcome.setError("toolIds is required");
            return outcome;
        }
        LinkedHashSet<String> unique = new LinkedHashSet<>();
        for (String id : requestedIds) {
            if (id != null && !id.isBlank()) unique.add(id.trim());
        }
        if (unique.isEmpty()) {
            outcome.setError("toolIds is required");
            return outcome;
        }
        // Resolve and validate the whole batch first; budget violations load nothing.
        List<ToolDescriptor> toAdd = new ArrayList<>();
        int newCount = 0;
        int newTokens = 0;
        for (String id : unique) {
            ToolDescriptor d = catalog.getByToolId(id);
            if (d == null) {
                outcome.getFailed().add(FailedItem.builder().toolId(id).error("tool_not_found").build());
                continue;
            }
            if (active.containsKey(id)) {
                outcome.getAlreadyLoaded().add(id);
                continue;
            }
            boolean dynamic = !requiredIds.contains(id) && !hotIds.contains(id);
            if (dynamic) {
                newCount++;
                newTokens += tokenCost(d);
            }
            toAdd.add(d);
        }
        if (dynamicIds.size() + newCount > properties.getMaxLoadedTools()) {
            outcome.setError("loaded_tool_limit_exceeded");
            outcome.getLoaded().clear();
            outcome.setFailed(new ArrayList<>());
            for (ToolDescriptor d : toAdd) {
                outcome.getFailed().add(FailedItem.builder()
                        .toolId(d.getToolId()).error("loaded_tool_limit_exceeded").build());
            }
            return outcome;
        }
        if (dynamicSchemaTokens + newTokens > properties.getMaxLoadedSchemaTokenBudget()) {
            outcome.setError("schema_token_budget_exceeded");
            outcome.getLoaded().clear();
            outcome.setFailed(new ArrayList<>());
            for (ToolDescriptor d : toAdd) {
                outcome.getFailed().add(FailedItem.builder()
                        .toolId(d.getToolId()).error("schema_token_budget_exceeded").build());
            }
            return outcome;
        }
        List<LoadedToolRecordVO> persist = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime expires = properties.getStateTtlHours() > 0
                ? now.plusHours(properties.getStateTtlHours()) : null;
        for (ToolDescriptor d : toAdd) {
            String id = d.getToolId();
            addActive(id);
            outcome.getLoaded().add(LoadedItem.builder()
                    .toolId(id).toolName(d.getLlmToolName()).name(d.getName()).build());
            if (!requiredIds.contains(id) && !hotIds.contains(id)) {
                dynamicIds.add(id);
                dynamicSchemaTokens += tokenCost(d);
                if (stateSpi != null && sessionId != null) {
                    persist.add(LoadedToolRecordVO.builder()
                            .sessionId(sessionId)
                            .tenantId(tenantId)
                            .toolId(id)
                            .toolName(d.getLlmToolName())
                            .groupId(d.getGroupId())
                            .loadedByRunId(runId)
                            .loadedAt(now)
                            .expiresAt(expires)
                            .build());
                }
            }
        }
        if (stateSpi != null && !persist.isEmpty()) {
            try {
                stateSpi.load(sessionId, tenantId, runId, persist);
            } catch (RuntimeException e) {
                log.warn("Persist loaded tools failed session={} run={} error={}",
                        sessionId, runId, e.getMessage());
            }
        }
        return outcome;
    }

    public synchronized UnloadOutcome unload(List<String> requestedIds) {
        UnloadOutcome outcome = UnloadOutcome.builder()
                .removed(new ArrayList<>()).failed(new ArrayList<>()).build();
        if (requestedIds == null || requestedIds.isEmpty()) {
            outcome.setError("toolIds is required");
            return outcome;
        }
        List<String> persistDelete = new ArrayList<>();
        for (String raw : new LinkedHashSet<>(requestedIds)) {
            if (raw == null || raw.isBlank()) continue;
            String id = raw.trim();
            if (!active.containsKey(id)) {
                outcome.getFailed().add(FailedItem.builder().toolId(id).error("tool_not_found").build());
                continue;
            }
            if (requiredIds.contains(id)) {
                outcome.getFailed().add(FailedItem.builder().toolId(id).error("system_tool_cannot_unload").build());
                continue;
            }
            active.remove(id);
            if (dynamicIds.remove(id)) {
                ToolDescriptor d = catalog.getByToolId(id);
                dynamicSchemaTokens = Math.max(0, dynamicSchemaTokens - tokenCost(d));
            }
            outcome.getRemoved().add(id);
            persistDelete.add(id);
        }
        if (stateSpi != null && !persistDelete.isEmpty() && sessionId != null) {
            try {
                stateSpi.unload(sessionId, tenantId, persistDelete);
            } catch (RuntimeException e) {
                log.warn("Persist unloaded tools failed session={} run={} error={}",
                        sessionId, runId, e.getMessage());
            }
        }
        return outcome;
    }

    public synchronized ToolDescriptor findActiveByLlmName(String llmName) {
        ToolDescriptor d = catalog.getByLlmToolName(llmName);
        return d != null && active.containsKey(d.getToolId()) ? d : null;
    }

    public synchronized int activeCount() {
        return active.size();
    }

    public synchronized int activeSchemaTokens() {
        int total = 0;
        for (String id : active.keySet()) {
            total += tokenCost(catalog.getByToolId(id));
        }
        return total;
    }

    private static int tokenCost(ToolDescriptor d) {
        return d == null ? 0 : Math.max(1, d.getSchemaTokens());
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LoadOutcome implements Serializable {
        private List<LoadedItem> loaded;
        private List<String> alreadyLoaded;
        private List<FailedItem> failed;
        private String error;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UnloadOutcome implements Serializable {
        private List<String> removed;
        private List<FailedItem> failed;
        private String error;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LoadedItem implements Serializable {
        private String toolId;
        private String toolName;
        private String name;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FailedItem implements Serializable {
        private String toolId;
        private String error;
    }
}
