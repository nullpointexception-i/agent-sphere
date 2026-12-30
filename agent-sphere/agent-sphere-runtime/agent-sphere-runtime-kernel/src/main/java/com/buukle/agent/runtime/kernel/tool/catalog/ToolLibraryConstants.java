package com.buukle.agent.runtime.kernel.tool.catalog;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.runtime.kernel.constants.ExecBindingKeys;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;

import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Constants and runtime descriptor for the unified tool library protocol tool. */
public final class ToolLibraryConstants {
    public static final String INTERNAL_NAME = "tool_library";
    public static final String TOOL_REF = "builtin:" + INTERNAL_NAME;
    public static final String DISPLAY_NAME = "Tool Library";
    public static final String DISPLAY_NAME_CN = "工具库";
    public static final long TOOL_ID = BuiltinToolEnum.TOOL_LIBRARY.getId();
    public static final String LLM_TOOL_NAME =
            InstanceCapabilityEnum.LLM_PREFIX_BUILTIN + BuiltinToolEnum.TOOL_LIBRARY.getId();

    public static final String ACTION = "action";
    public static final String QUERY = "query";
    public static final String GROUP = "group";
    public static final String PAGE = "page";
    public static final String PAGE_SIZE = "pageSize";
    public static final String TOOL_IDS = "toolIds";

    public static final String ACTION_GROUPS = "groups";
    public static final String ACTION_LIST = "list";
    public static final String ACTION_SEARCH = "search";
    public static final String ACTION_LOAD = "load";
    public static final String ACTION_LOADED = "loaded";
    public static final String ACTION_UNLOAD = "unload";

    public static final String ERR_INVALID_ACTION = "invalid_action";
    public static final String ERR_QUERY_REQUIRED = "query_required";
    public static final String ERR_GROUP_NOT_FOUND = "group_not_found";
    public static final String ERR_TOOL_NOT_FOUND = "tool_not_found";
    public static final String ERR_TOOL_NOT_LOADED = "tool_not_loaded";
    public static final String ERR_LOAD_BATCH_EXCEEDED = "load_batch_exceeded";
    public static final String ERR_UNLOAD_BATCH_EXCEEDED = "unload_batch_exceeded";
    public static final String ERR_LOADED_LIMIT = "loaded_tool_limit_exceeded";
    public static final String ERR_SCHEMA_BUDGET = "schema_token_budget_exceeded";
    public static final String ERR_SYSTEM_TOOL = "system_tool_cannot_unload";

    public static final String PARAM_SCHEMA = """
            {"type":"object","properties":{
              "action":{"type":"string","enum":["groups","list","search","load","loaded","unload"],"description":"groups=列出分组；list=分页浏览；search=模糊搜索；load=按toolIds加载当前任务需要的工具；loaded=查看已加载工具；unload=卸载不再需要的工具以节省上下文"},
              "query":{"type":"string","description":"search 必填：工具名称、描述或分组关键词"},
              "group":{"type":"string","description":"可选：按分组筛选，支持 groupId 或分组名称"},
              "page":{"type":"integer","minimum":1,"description":"分页页码，默认1"},
              "pageSize":{"type":"integer","minimum":1,"maximum":20,"description":"每页条数，默认10，最大20"},
              "toolIds":{"type":"array","items":{"type":"string"},"description":"load/unload 使用的 toolId 列表；load 最多10个，unload最多20个"}
            },"required":["action"],"additionalProperties":false}
            """;

    private static final Set<String> ACTIONS = new HashSet<>(Set.of(
            ACTION_GROUPS, ACTION_LIST, ACTION_SEARCH, ACTION_LOAD, ACTION_LOADED, ACTION_UNLOAD));

    private ToolLibraryConstants() {
    }

    public static boolean isSupportedAction(String action) {
        return action != null && ACTIONS.contains(action.trim().toLowerCase(java.util.Locale.ROOT));
    }

    public static RuntimeTool createRuntimeTool() {
        return RuntimeTool.builder()
                .capabilityType("builtin")
                .capabilityId(TOOL_ID)
                .llmToolName(LLM_TOOL_NAME)
                .toolRef(TOOL_REF)
                .displayName(DISPLAY_NAME)
                .displayNameCn(DISPLAY_NAME_CN)
                .displayNameEn(DISPLAY_NAME)
                .description("Discover and load deferred tools. Actions: groups/list/search/load/loaded/unload. "
                        + "Tools are unified; groups are optional namespaces only. Search returns compact summaries, "
                        + "load activates full tool definitions for the next turn. Query only when needed, load only "
                        + "tools required for the current task, and unload tools that are no longer needed to keep the context small.")
                .parametersSchemaJson(PARAM_SCHEMA)
                .execBinding(Collections.singletonMap(ExecBindingKeys.BUILTIN_INTERNAL_NAME, INTERNAL_NAME))
                .accessMode("READ")
                .securityLevel("L1")
                .approvalScope("SESSION")
                .compressEnabled(false)
                .build();
    }
}
