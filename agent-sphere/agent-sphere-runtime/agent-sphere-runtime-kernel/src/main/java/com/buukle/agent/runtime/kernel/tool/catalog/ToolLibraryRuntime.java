package com.buukle.agent.runtime.kernel.tool.catalog;

import com.buukle.agent.common.config.ToolLoadingProperties;
import com.buukle.agent.common.metrics.ToolLoadingMetrics;
import com.buukle.agent.instance.dtvo.vo.LoadedToolRecordVO;
import com.buukle.agent.instance.spi.SessionToolStateSpi;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.runner.support.RunContextStore;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Executes the built-in tool_lib protocol actions against the current KernelContext.
 *
 * <p>KernelContext is cached in Redis and reloaded on every loop iteration, so the registry inside it
 * cannot hold Spring beans. Persistence and Redis write-back are therefore performed here through
 * container-managed collaborators after every load/unload mutation.
 */
@Slf4j
@Component
public class ToolLibraryRuntime {

    private static final ObjectMapper JSON = JsonUtils.getMapper();
    private static final int MAX_QUERY_LENGTH = 256;

    @Autowired(required = false)
    private SessionToolStateSpi stateSpi;

    @Autowired(required = false)
    private RunContextStore runContextStore;

    @Autowired(required = false)
    private ToolLoadingMetrics metrics;

    public String execute(SubRunExecutionContext execution, String argsJson) {
        KernelContext kernel = execution == null ? null : execution.getKernelContext();
        if (kernel == null || kernel.getToolCatalog() == null || kernel.getToolActivation() == null) {
            return error("tool_library_unavailable",
                    "Tool library is only available in a prepared runtime context");
        }
        ToolActivationRegistry registry = kernel.getToolActivation();
        RuntimeToolCatalog catalog = kernel.getToolCatalog();
        ToolLoadingProperties properties = registry.properties();
        try {
            JsonNode args = argsJson == null || argsJson.isBlank()
                    ? JSON.createObjectNode() : JSON.readTree(argsJson);
            String action = text(args, ToolLibraryConstants.ACTION);
            if (action == null || !ToolLibraryConstants.isSupportedAction(action)) {
                return error(ToolLibraryConstants.ERR_INVALID_ACTION,
                        "Unsupported action. Allowed: groups, list, search, load, loaded, unload");
            }
            action = action.toLowerCase(Locale.ROOT);
            return switch (action) {
                case ToolLibraryConstants.ACTION_GROUPS -> groups(catalog, registry, args);
                case ToolLibraryConstants.ACTION_LIST -> list(catalog, registry, args, properties);
                case ToolLibraryConstants.ACTION_SEARCH -> search(catalog, registry, args, properties);
                case ToolLibraryConstants.ACTION_LOAD -> load(kernel, registry, args, properties);
                case ToolLibraryConstants.ACTION_LOADED -> loaded(registry, args, properties);
                case ToolLibraryConstants.ACTION_UNLOAD -> unload(kernel, registry, args, properties);
                default -> error(ToolLibraryConstants.ERR_INVALID_ACTION, "Unsupported action");
            };
        } catch (Exception e) {
            return error("invalid_arguments", "Failed to process tool_lib arguments: " + e.getMessage());
        }
    }

    private static String groups(RuntimeToolCatalog catalog, ToolActivationRegistry registry,
                                 JsonNode args) throws Exception {
        String query = text(args, ToolLibraryConstants.QUERY);
        ObjectNode out = JSON.createObjectNode();
        out.put("action", ToolLibraryConstants.ACTION_GROUPS);
        ArrayNode groups = out.putArray("groups");
        for (ToolGroup g : catalog.groups(query,
                id -> registry.isActive(id) && !registry.requiredOnly(id))) {
            ObjectNode row = groups.addObject();
            row.put("groupId", g.getGroupId());
            row.put("name", g.getName());
            row.put("toolCount", g.getToolCount());
            row.put("loadedCount", g.getLoadedCount());
        }
        return JSON.writeValueAsString(out);
    }

    private static String list(RuntimeToolCatalog catalog, ToolActivationRegistry registry,
                               JsonNode args, ToolLoadingProperties properties) throws Exception {
        String group = text(args, ToolLibraryConstants.GROUP);
        if (group != null && !catalog.hasGroup(group)) {
            return error(ToolLibraryConstants.ERR_GROUP_NOT_FOUND, "Unknown group: " + group);
        }
        int page = page(args);
        int size = pageSize(args, properties);
        RuntimeToolCatalog.SearchPage result = catalog.list(group, page, size);
        return summaryPage(ToolLibraryConstants.ACTION_LIST, result, registry);
    }

    private String search(RuntimeToolCatalog catalog, ToolActivationRegistry registry,
                          JsonNode args, ToolLoadingProperties properties) throws Exception {
        String query = text(args, ToolLibraryConstants.QUERY);
        if (query == null) {
            return error(ToolLibraryConstants.ERR_QUERY_REQUIRED, "query is required for search");
        }
        if (query.length() > MAX_QUERY_LENGTH) {
            query = query.substring(0, MAX_QUERY_LENGTH);
        }
        String group = text(args, ToolLibraryConstants.GROUP);
        if (group != null && !catalog.hasGroup(group)) {
            return error(ToolLibraryConstants.ERR_GROUP_NOT_FOUND, "Unknown group: " + group);
        }
        int page = page(args);
        int size = pageSize(args, properties);
        RuntimeToolCatalog.SearchPage result = catalog.search(query, group, page, size);
        if (metrics != null) {
            metrics.recordSearch();
        }
        return summaryPage(ToolLibraryConstants.ACTION_SEARCH, result, registry);
    }

    private String load(KernelContext kernel, ToolActivationRegistry registry,
                        JsonNode args, ToolLoadingProperties properties) throws Exception {
        List<String> ids = stringList(args, ToolLibraryConstants.TOOL_IDS);
        if (ids.isEmpty()) {
            return error("invalid_arguments", "toolIds is required");
        }
        if (ids.size() > properties.getLoadBatchMax()) {
            return error(ToolLibraryConstants.ERR_LOAD_BATCH_EXCEEDED,
                    "At most " + properties.getLoadBatchMax() + " tools may be loaded per call");
        }
        ToolActivationRegistry.LoadOutcome outcome;
        synchronized (registry) {
            outcome = registry.load(ids);
            kernel.setTools(registry.activeToolsSnapshot());
            persistLoaded(registry, outcome);
            saveContext(registry, kernel);
        }
        if (metrics != null) {
            metrics.recordLoad(
                    outcome.getLoaded() != null && !outcome.getLoaded().isEmpty(),
                    outcome.getError() != null || (outcome.getFailed() != null && !outcome.getFailed().isEmpty()));
        }
        ObjectNode out = JSON.createObjectNode();
        out.put("action", ToolLibraryConstants.ACTION_LOAD);
        if (outcome.getError() != null) {
            out.put("error", outcome.getError());
        }
        ArrayNode loaded = out.putArray("loaded");
        for (ToolActivationRegistry.LoadedItem item : outcome.getLoaded()) {
            ObjectNode row = loaded.addObject();
            row.put("toolId", item.getToolId());
            row.put("toolName", item.getToolName());
            row.put("name", item.getName());
        }
        ArrayNode alreadyLoaded = out.putArray("alreadyLoaded");
        if (outcome.getAlreadyLoaded() != null) {
            outcome.getAlreadyLoaded().forEach(alreadyLoaded::add);
        }
        ArrayNode failed = out.putArray("failed");
        for (ToolActivationRegistry.FailedItem item : outcome.getFailed()) {
            ObjectNode row = failed.addObject();
            row.put("toolId", item.getToolId());
            row.put("error", item.getError());
        }
        out.put("activeToolCount", registry.activeCount());
        out.put("hint", "Loaded tools are available from the next turn.");
        return JSON.writeValueAsString(out);
    }

    private static String loaded(ToolActivationRegistry registry, JsonNode args,
                                 ToolLoadingProperties properties) throws Exception {
        List<ToolDescriptor> all = registry.loadedDescriptors();
        int page = page(args);
        int size = pageSize(args, properties);
        int from = Math.min(all.size(), (page - 1) * size);
        int to = Math.min(all.size(), from + size);
        List<ToolDescriptor> slice = from >= to ? List.of() : all.subList(from, to);
        ObjectNode out = JSON.createObjectNode();
        out.put("action", ToolLibraryConstants.ACTION_LOADED);
        out.put("page", page);
        out.put("pageSize", size);
        out.put("total", all.size());
        out.put("hasMore", to < all.size());
        ArrayNode rows = out.putArray("tools");
        for (ToolDescriptor d : slice) {
            rows.add(summary(d, true));
        }
        return JSON.writeValueAsString(out);
    }

    private String unload(KernelContext kernel, ToolActivationRegistry registry,
                          JsonNode args, ToolLoadingProperties properties) throws Exception {
        List<String> ids = stringList(args, ToolLibraryConstants.TOOL_IDS);
        if (ids.isEmpty()) {
            return error("invalid_arguments", "toolIds is required");
        }
        if (ids.size() > 20) {
            return error(ToolLibraryConstants.ERR_UNLOAD_BATCH_EXCEEDED,
                    "At most 20 tools may be unloaded per call");
        }
        ToolActivationRegistry.UnloadOutcome outcome;
        synchronized (registry) {
            outcome = registry.unload(ids);
            kernel.setTools(registry.activeToolsSnapshot());
            deletePersisted(registry, outcome.getRemoved());
            saveContext(registry, kernel);
        }
        ObjectNode out = JSON.createObjectNode();
        out.put("action", ToolLibraryConstants.ACTION_UNLOAD);
        if (outcome.getError() != null) out.put("error", outcome.getError());
        out.put("removed", outcome.getRemoved().size());
        ArrayNode failed = out.putArray("failed");
        for (ToolActivationRegistry.FailedItem item : outcome.getFailed()) {
            ObjectNode row = failed.addObject();
            row.put("toolId", item.getToolId());
            row.put("error", item.getError());
        }
        out.put("activeToolCount", registry.activeCount());
        return JSON.writeValueAsString(out);
    }

    /** Persist only dynamically loaded tools; required/hot tools are re-derived on every prepare. */
    private void persistLoaded(ToolActivationRegistry registry,
                               ToolActivationRegistry.LoadOutcome outcome) {
        if (stateSpi == null || registry.sessionId() == null
                || outcome.getLoaded() == null || outcome.getLoaded().isEmpty()) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        int ttlHours = registry.properties().getStateTtlHours();
        LocalDateTime expiresAt = ttlHours > 0 ? now.plusHours(ttlHours) : null;
        List<LoadedToolRecordVO> records = new ArrayList<>();
        for (ToolActivationRegistry.LoadedItem item : outcome.getLoaded()) {
            if (!registry.isDynamic(item.getToolId())) continue;
            ToolDescriptor descriptor = registry.catalog().getByToolId(item.getToolId());
            records.add(LoadedToolRecordVO.builder()
                    .sessionId(registry.sessionId())
                    .tenantId(registry.tenantId())
                    .toolId(item.getToolId())
                    .toolName(item.getToolName())
                    .groupId(descriptor != null ? descriptor.getGroupId() : null)
                    .loadedByRunId(registry.runId())
                    .loadedAt(now)
                    .expiresAt(expiresAt)
                    .build());
        }
        if (records.isEmpty()) return;
        try {
            stateSpi.load(registry.sessionId(), registry.tenantId(), registry.runId(), records);
        } catch (RuntimeException e) {
            log.warn("Persist loaded tools failed session={} run={} error={}",
                    registry.sessionId(), registry.runId(), e.getMessage());
        }
    }

    private void deletePersisted(ToolActivationRegistry registry, List<String> removed) {
        if (stateSpi == null || registry.sessionId() == null
                || removed == null || removed.isEmpty()) {
            return;
        }
        try {
            stateSpi.unload(registry.sessionId(), registry.tenantId(), removed);
        } catch (RuntimeException e) {
            log.warn("Persist unloaded tools failed session={} run={} error={}",
                    registry.sessionId(), registry.runId(), e.getMessage());
        }
    }

    /**
     * KernelContext is stored in Redis and reloaded at the start of every loop iteration; without
     * writing the mutated context back, the next loop sees the old active tool list.
     */
    private void saveContext(ToolActivationRegistry registry, KernelContext kernel) {
        if (runContextStore == null || registry.sessionId() == null) return;
        try {
            runContextStore.registerContext(registry.sessionId(), kernel);
        } catch (RuntimeException e) {
            log.warn("Save tool context failed session={} run={} error={}",
                    registry.sessionId(), registry.runId(), e.getMessage());
        }
    }

    private static String summaryPage(String action, RuntimeToolCatalog.SearchPage page,
                                      ToolActivationRegistry registry) throws Exception {
        ObjectNode out = JSON.createObjectNode();
        out.put("action", action);
        out.put("page", page.getPage());
        out.put("pageSize", page.getPageSize());
        out.put("total", page.getTotal());
        out.put("hasMore", page.isHasMore());
        ArrayNode rows = out.putArray("tools");
        for (ToolDescriptor d : page.getTools()) {
            rows.add(summary(d, registry.isActive(d.getToolId())));
        }
        return JSON.writeValueAsString(out);
    }

    private static ObjectNode summary(ToolDescriptor d, boolean loaded) {
        ObjectNode row = JSON.createObjectNode();
        row.put("toolId", d.getToolId());
        row.put("name", d.getName());
        row.put("displayName", d.getDisplayName());
        if (d.getGroupName() != null && !d.getGroupName().isBlank()) {
            row.put("group", d.getGroupName());
        }
        row.put("description", truncate(d.getDescription(), 180));
        if (d.getAccessMode() != null) row.put("access", d.getAccessMode());
        if ("L2".equalsIgnoreCase(d.getSecurityLevel())) row.put("approvalRequired", true);
        row.put("loaded", loaded);
        return row;
    }

    private static int page(JsonNode args) {
        JsonNode n = args.get(ToolLibraryConstants.PAGE);
        return n != null && n.isIntegralNumber() ? Math.max(1, n.asInt()) : 1;
    }

    private static int pageSize(JsonNode args, ToolLoadingProperties properties) {
        JsonNode n = args.get(ToolLibraryConstants.PAGE_SIZE);
        return properties.safeSearchPageSize(n != null && n.isIntegralNumber() ? n.asInt() : 0);
    }

    private static String text(JsonNode args, String field) {
        JsonNode n = args.get(field);
        if (n == null || n.isNull()) return null;
        String s = n.asText();
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static List<String> stringList(JsonNode args, String field) {
        List<String> out = new ArrayList<>();
        JsonNode n = args.get(field);
        if (n != null && n.isArray()) {
            n.forEach(item -> {
                if (item != null && !item.isNull()) {
                    String s = item.asText();
                    if (s != null && !s.isBlank()) out.add(s.trim());
                }
            });
        }
        return out;
    }

    private static String truncate(String value, int max) {
        if (value == null) return "";
        String oneLine = value.replace('\n', ' ').replace('\r', ' ').trim();
        return oneLine.length() <= max ? oneLine : oneLine.substring(0, max - 1) + "…";
    }

    private static String error(String code, String message) {
        try {
            ObjectNode out = JSON.createObjectNode();
            out.put("error", code);
            out.put("message", message);
            return JSON.writeValueAsString(out);
        } catch (Exception e) {
            return "{\"error\":\"" + code + "\"}";
        }
    }
}
