package com.buukle.agent.runtime.kernel.tool.catalog;

import com.buukle.agent.runtime.kernel.constants.ExecBindingKeys;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * In-memory index of every tool visible to the current instance after permission,
 * role and read-only filtering. Tool source types are deliberately not modelled here.
 */
public class RuntimeToolCatalog implements Serializable {

    private final List<ToolDescriptor> tools;
    private final Map<String, ToolDescriptor> byToolId;
    private final Map<String, ToolDescriptor> byLlmToolName;
    private final int totalSchemaTokens;

    private RuntimeToolCatalog(List<ToolDescriptor> tools) {
        this.tools = List.copyOf(tools);
        Map<String, ToolDescriptor> idMap = new LinkedHashMap<>();
        Map<String, ToolDescriptor> nameMap = new LinkedHashMap<>();
        int tokens = 0;
        for (ToolDescriptor d : this.tools) {
            idMap.putIfAbsent(d.getToolId(), d);
            if (d.getLlmToolName() != null) {
                nameMap.putIfAbsent(d.getLlmToolName(), d);
            }
            tokens += Math.max(0, d.getSchemaTokens());
        }
        this.byToolId = Collections.unmodifiableMap(idMap);
        this.byLlmToolName = Collections.unmodifiableMap(nameMap);
        this.totalSchemaTokens = tokens;
    }

    public static RuntimeToolCatalog build(List<RuntimeTool> runtimeTools) {
        List<ToolDescriptor> descriptors = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        if (runtimeTools != null) {
            for (RuntimeTool tool : runtimeTools) {
                if (tool == null || tool.getLlmToolName() == null || tool.getLlmToolName().isBlank()) {
                    continue;
                }
                ensureMetadata(tool);
                if (!seen.add(tool.getCatalogToolId())) {
                    continue;
                }
                descriptors.add(toDescriptor(tool));
            }
        }
        return new RuntimeToolCatalog(descriptors);
    }

    public static void ensureMetadata(RuntimeTool tool) {
        if (tool == null) {
            return;
        }
        if (tool.getCatalogToolId() == null || tool.getCatalogToolId().isBlank()) {
            tool.setCatalogToolId(stableToolId(tool));
        }
        if (tool.getCatalogTags() == null) {
            tool.setCatalogTags(List.of());
        }
        if (tool.getSchemaTokens() == null || tool.getSchemaTokens() <= 0) {
            tool.setSchemaTokens(estimateSchemaTokens(tool));
        }
    }

    public static String stableToolId(RuntimeTool tool) {
        String type = tool.getCapabilityType() == null ? "" : tool.getCapabilityType();
        String ref = tool.getToolRef() != null && !tool.getToolRef().isBlank()
                ? tool.getToolRef()
                : tool.getLlmToolName();
        return "tool_" + sha256Hex(type + "|" + ref).substring(0, 16);
    }

    public static int estimateSchemaTokens(RuntimeTool tool) {
        int chars = length(toolName(tool)) + length(tool.getDisplayName()) + length(tool.getDescription())
                + length(tool.getParametersSchemaJson());
        return Math.max(1, (int) Math.ceil(chars / Math.max(1.0, RunnerConstants.TOKEN_ESTIMATE_DIVISOR)));
    }

    /** Human/provider-facing tool name derived from the internal binding, never from its source type. */
    public static String toolName(RuntimeTool tool) {
        if (tool == null) return "";
        Map<String, Object> binding = tool.getExecBinding();
        if (binding != null) {
            Object builtin = binding.get(ExecBindingKeys.BUILTIN_INTERNAL_NAME);
            if (builtin != null && !builtin.toString().isBlank()) {
                return builtin.toString();
            }
            Object nativeName = binding.get(ExecBindingKeys.MCP_NATIVE_TOOL_NAME);
            if (nativeName != null && !nativeName.toString().isBlank()) {
                return nativeName.toString();
            }
        }
        return tool.getLlmToolName() == null ? "" : tool.getLlmToolName();
    }

    private static ToolDescriptor toDescriptor(RuntimeTool t) {
        return ToolDescriptor.builder()
                .toolId(t.getCatalogToolId())
                .llmToolName(t.getLlmToolName())
                .name(toolName(t))
                .displayName(t.getDisplayName() != null ? t.getDisplayName()
                        : (t.getDisplayNameCn() != null ? t.getDisplayNameCn() : t.getLlmToolName()))
                .description(t.getDescription() == null ? "" : t.getDescription())
                .groupId(t.getCatalogGroupId())
                .groupName(t.getCatalogGroupName())
                .tags(t.getCatalogTags() == null ? List.of() : List.copyOf(t.getCatalogTags()))
                .accessMode(t.getAccessMode())
                .securityLevel(t.getSecurityLevel())
                .approvalScope(t.getApprovalScope())
                .schemaTokens(t.getSchemaTokens() == null ? estimateSchemaTokens(t) : t.getSchemaTokens())
                .runtimeTool(t)
                .build();
    }

    public List<ToolDescriptor> all() {
        return tools;
    }

    public ToolDescriptor getByToolId(String toolId) {
        return toolId == null ? null : byToolId.get(toolId);
    }

    public ToolDescriptor getByLlmToolName(String llmName) {
        return llmName == null ? null : byLlmToolName.get(llmName);
    }

    public ToolDescriptor findByName(String name) {
        if (name == null) return null;
        for (ToolDescriptor d : tools) {
            if (name.equalsIgnoreCase(d.getName()) || name.equalsIgnoreCase(d.getLlmToolName())) {
                return d;
            }
        }
        return null;
    }

    public int totalSchemaTokens() {
        return totalSchemaTokens;
    }

    public int size() {
        return tools.size();
    }

    public boolean hasGroup(String group) {
        if (group == null || group.isBlank()) return true;
        String key = group.trim();
        for (ToolDescriptor d : tools) {
            if (ToolLibraryConstants.LLM_TOOL_NAME.equals(d.getLlmToolName())) continue;
            if (matchesGroup(d, key)) return true;
        }
        return false;
    }

    public List<ToolGroup> groups(String query, java.util.function.Predicate<String> loadedChecker) {
        Map<String, ToolGroup> groups = new LinkedHashMap<>();
        String key = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        for (ToolDescriptor d : tools) {
            if (ToolLibraryConstants.LLM_TOOL_NAME.equals(d.getLlmToolName())) continue;
            String gid = groupId(d);
            if (gid == null) continue;
            String gname = groupName(d);
            if (!key.isEmpty() && !gname.toLowerCase(Locale.ROOT).contains(key)
                    && !gid.toLowerCase(Locale.ROOT).contains(key)) {
                continue;
            }
            ToolGroup g = groups.computeIfAbsent(gid, id -> ToolGroup.builder()
                    .groupId(id).name(gname).build());
            g.setToolCount(g.getToolCount() + 1);
            if (loadedChecker != null && loadedChecker.test(d.getToolId())) {
                g.setLoadedCount(g.getLoadedCount() + 1);
            }
        }
        List<ToolGroup> out = new ArrayList<>(groups.values());
        out.sort(Comparator.comparing(ToolGroup::getName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(ToolGroup::getGroupId));
        return out;
    }

    public SearchPage list(String group, int page, int pageSize) {
        List<ToolDescriptor> filtered = new ArrayList<>();
        for (ToolDescriptor d : tools) {
            if (ToolLibraryConstants.LLM_TOOL_NAME.equals(d.getLlmToolName())) continue;
            if (group == null || group.isBlank() || matchesGroup(d, group.trim())) {
                filtered.add(d);
            }
        }
        filtered.sort(Comparator.comparing(ToolDescriptor::getName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(ToolDescriptor::getToolId));
        return page(filtered, page, pageSize);
    }

    public SearchPage search(String query, String group, int page, int pageSize) {
        String raw = query == null ? "" : query.trim();
        List<String> terms = terms(raw);
        List<Scored> scored = new ArrayList<>();
        for (ToolDescriptor d : tools) {
            if (ToolLibraryConstants.LLM_TOOL_NAME.equals(d.getLlmToolName())) continue;
            if (group != null && !group.isBlank() && !matchesGroup(d, group.trim())) {
                continue;
            }
            int score = score(d, raw, terms);
            if (score > 0 || raw.isEmpty()) {
                scored.add(new Scored(d, score));
            }
        }
        scored.sort(Comparator.comparingInt(Scored::score).reversed()
                .thenComparing(s -> s.descriptor().getName(), String.CASE_INSENSITIVE_ORDER)
                .thenComparing(s -> s.descriptor().getToolId()));
        List<ToolDescriptor> matched = scored.stream().map(Scored::descriptor).toList();
        return page(matched, page, pageSize);
    }

    private static SearchPage page(List<ToolDescriptor> all, int page, int pageSize) {
        int safePage = Math.max(1, page);
        int safeSize = Math.max(1, Math.min(pageSize, 100));
        int from = Math.min(all.size(), (safePage - 1) * safeSize);
        int to = Math.min(all.size(), from + safeSize);
        List<ToolDescriptor> slice = from >= to ? List.of() : new ArrayList<>(all.subList(from, to));
        return SearchPage.builder()
                .page(safePage)
                .pageSize(safeSize)
                .total(all.size())
                .hasMore(to < all.size())
                .tools(slice)
                .build();
    }

    private static int score(ToolDescriptor d, String raw, List<String> terms) {
        if (raw.isEmpty()) return 1;
        String name = lower(d.getName());
        String display = lower(d.getDisplayName() == null ? "" : d.getDisplayName());
        String desc = lower(d.getDescription() == null ? "" : d.getDescription());
        String group = lower(groupName(d) == null ? "" : groupName(d));
        String full = lower(d.getLlmToolName() == null ? "" : d.getLlmToolName());
        List<String> tags = d.getTags() == null ? List.of() : d.getTags().stream().map(RuntimeToolCatalog::lower).toList();
        String q = lower(raw);
        int score = 0;
        if (name.equals(q)) score += 100;
        else if (name.startsWith(q)) score += 80;
        else if (name.contains(q)) score += 60;
        if (!q.isEmpty() && display.contains(q)) score += 50;
        if (!q.isEmpty() && full.contains(q)) score += 30;
        for (String tag : tags) {
            if (tag.equals(q)) score += 45;
            else if (tag.contains(q)) score += 15;
        }
        if (!q.isEmpty() && desc.contains(q)) score += 20;
        if (!q.isEmpty() && group.contains(q)) score += 10;
        for (String term : terms) {
            if (term.isBlank()) continue;
            if (name.contains(term)) score += 12;
            if (display.contains(term)) score += 6;
            if (desc.contains(term)) score += 2;
        }
        if (score == 0 && !terms.isEmpty()) {
            int best = Integer.MAX_VALUE;
            for (String term : terms) {
                best = Math.min(best, editDistance(name, term));
            }
            if (best <= 2) {
                score = Math.max(5, 15 - best * 4);
            }
        }
        return score;
    }

    private static List<String> terms(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        Set<String> out = new LinkedHashSet<>();
        for (String part : normalized.split("\\s+")) {
            if (!part.isBlank()) out.add(part);
        }
        // Also allow snake/kebab/camel fragments to match an ASCII identifier.
        String split = normalized.replaceAll("([a-z])([A-Z])", "$1 $2")
                .replace('_', ' ').replace('-', ' ');
        for (String part : split.split("\\s+")) {
            if (!part.isBlank()) out.add(part.toLowerCase(Locale.ROOT));
        }
        return new ArrayList<>(out);
    }

    private static int editDistance(String a, String b) {
        if (a == null || b == null) return 999;
        if (Math.abs(a.length() - b.length()) > 3) return 999;
        int[] prev = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int[] cur = new int[b.length() + 1];
            cur[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                cur[j] = Math.min(Math.min(cur[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            prev = cur;
        }
        return prev[b.length()];
    }

    private static boolean matchesGroup(ToolDescriptor d, String group) {
        String gid = groupId(d);
        String gname = groupName(d);
        return (gid != null && gid.equalsIgnoreCase(group))
                || (gname != null && gname.equalsIgnoreCase(group))
                || (gname != null && gname.toLowerCase(Locale.ROOT).contains(group.toLowerCase(Locale.ROOT)));
    }

    private static String groupId(ToolDescriptor d) {
        if (d.getGroupId() != null && !d.getGroupId().isBlank()) return d.getGroupId();
        if (d.getGroupName() != null && !d.getGroupName().isBlank()) return "group:" + d.getGroupName();
        return null;
    }

    private static String groupName(ToolDescriptor d) {
        if (d.getGroupName() != null && !d.getGroupName().isBlank()) return d.getGroupName();
        if (d.getGroupId() != null && !d.getGroupId().isBlank()) return d.getGroupId();
        return null;
    }

    private static String lower(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT);
    }

    private static int length(String value) {
        return value == null ? 0 : value.length();
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(value.hashCode());
        }
    }

    private record Scored(ToolDescriptor descriptor, int score) {
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SearchPage implements Serializable {
        private int page;
        private int pageSize;
        private int total;
        private boolean hasMore;
        private List<ToolDescriptor> tools;
    }
}
