package com.buukle.agent.runtime.kernel.tool.catalog;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.common.config.ToolLoadingProperties;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.runner.sub.SubAgentConstants;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.Builder;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Shared policy for eager vs deferred loading, system-required tools and hot tools. */
@Slf4j
public class ToolLoadingPolicy {

    private static final Set<Long> SYSTEM_REQUIRED_BUILTIN_IDS = Set.of(
            (long) BuiltinToolEnum.FINISH.getId(),
            (long) BuiltinToolEnum.ASK_CLARIFICATION.getId(),
            (long) BuiltinToolEnum.WAIT.getId(),
            (long) BuiltinToolEnum.TODOWRITE.getId(),
            (long) BuiltinToolEnum.PROGRESS.getId(),
            (long) BuiltinToolEnum.READ_TOOL_RESULT.getId(),
            (long) BuiltinToolEnum.SKILL_LIBRARY.getId(),
            (long) BuiltinToolEnum.SKILL_MANAGE.getId(),
            (long) BuiltinToolEnum.TOOL_LIBRARY.getId());

    private final ToolLoadingProperties properties;

    public ToolLoadingPolicy(ToolLoadingProperties properties) {
        this.properties = properties == null ? new ToolLoadingProperties() : properties;
    }

    public ToolLoadingProperties properties() {
        return properties;
    }

    public boolean isEager(int toolCount, int totalSchemaTokens) {
        return toolCount <= properties.getEagerToolLimit()
                && totalSchemaTokens <= properties.getEagerSchemaTokenBudget();
    }

    public boolean isSystemRequired(RuntimeTool tool) {
        if (tool == null) return false;
        if (SubAgentConstants.DELEGATE_TOOL.equals(tool.getLlmToolName())
                || SubAgentConstants.DELEGATE_TOOL.equals(tool.getToolRef())) {
            return true;
        }
        return "builtin".equals(tool.getCapabilityType())
                && tool.getCapabilityId() != null
                && SYSTEM_REQUIRED_BUILTIN_IDS.contains(tool.getCapabilityId());
    }

    public boolean isSystemRequired(ToolDescriptor descriptor) {
        return descriptor != null && (descriptor.isSystemRequired() || isSystemRequired(descriptor.getRuntimeTool()));
    }

    public HotConfig resolveHotConfig(String instanceConfigJson) {
        Set<String> ids = new LinkedHashSet<>(normalize(properties.getHotToolIds()));
        Set<String> names = new LinkedHashSet<>(normalize(properties.getHotToolNames()));
        Set<String> tags = new LinkedHashSet<>(normalize(properties.getHotToolTags()));
        if (instanceConfigJson != null && !instanceConfigJson.isBlank()) {
            try {
                JsonNode root = JsonUtils.getMapper().readTree(instanceConfigJson);
                JsonNode cfg = root.path("toolLoading");
                if (cfg.isObject()) {
                    readIds(cfg.path("hotToolIds"), ids);
                    readNames(cfg.path("hotToolNames"), names);
                    readTags(cfg.path("hotTags"), tags);
                    JsonNode hotTools = cfg.path("hotTools");
                    if (hotTools.isArray()) {
                        for (JsonNode node : hotTools) {
                            if (node.isTextual()) {
                                names.add(lower(node.asText()));
                            } else if (node.isObject()) {
                                if (node.hasNonNull("toolId")) ids.add(node.get("toolId").asText());
                                if (node.hasNonNull("name")) names.add(lower(node.get("name").asText()));
                                if (node.hasNonNull("tag")) tags.add(lower(node.get("tag").asText()));
                            }
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to parse instance toolLoading config: {}", e.getMessage());
            }
        }
        return HotConfig.builder().toolIds(ids).names(names).tags(tags).build();
    }

    public boolean isHot(ToolDescriptor d, HotConfig cfg) {
        if (d == null || cfg == null) return false;
        if (contains(cfg.getToolIds(), d.getToolId())) return true;
        if (contains(cfg.getNames(), d.getName()) || contains(cfg.getNames(), d.getLlmToolName())) return true;
        if (d.getTags() != null) {
            for (String tag : d.getTags()) {
                if (contains(cfg.getTags(), tag)) return true;
            }
        }
        return false;
    }

    private static boolean contains(Set<String> values, String candidate) {
        if (values == null || values.isEmpty() || candidate == null) return false;
        String key = candidate.toLowerCase(Locale.ROOT);
        for (String value : values) {
            if (value != null && value.toLowerCase(Locale.ROOT).equals(key)) return true;
        }
        return false;
    }

    private static void readIds(JsonNode node, Set<String> target) {
        if (node != null && node.isArray()) {
            node.forEach(n -> {
                if (n.isTextual()) target.add(n.asText());
            });
        }
    }

    private static void readNames(JsonNode node, Set<String> target) {
        if (node != null && node.isArray()) {
            node.forEach(n -> {
                if (n.isTextual()) target.add(lower(n.asText()));
            });
        }
    }

    private static void readTags(JsonNode node, Set<String> target) {
        if (node != null && node.isArray()) {
            node.forEach(n -> {
                if (n.isTextual()) target.add(lower(n.asText()));
            });
        }
    }

    private static List<String> normalize(List<String> values) {
        List<String> out = new ArrayList<>();
        if (values != null) {
            for (String value : values) {
                if (value != null && !value.isBlank()) out.add(value.trim());
            }
        }
        return out;
    }

    private static String lower(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    @Data
    @Builder
    public static class HotConfig {
        private Set<String> toolIds;
        private Set<String> names;
        private Set<String> tags;
    }
}
