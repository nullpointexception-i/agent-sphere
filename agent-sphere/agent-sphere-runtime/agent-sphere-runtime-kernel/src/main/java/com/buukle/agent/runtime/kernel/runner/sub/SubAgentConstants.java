package com.buukle.agent.runtime.kernel.runner.sub;

/**
 * Constants for the unified delegate sub-agent mechanism (tool name, capability type, execution mode, input schema).
 *
 * <p>Sub-agent execution returns its final assistant text/content untouched. Output format is never validated
 * as a delivery contract; callers read the explicit status/result/error fields from the delegate result.
 */
public final class SubAgentConstants {

    /** Name of the single execution entry tool (pseudo-tool). */
    public static final String DELEGATE_TOOL = "delegate";
    /** RuntimeTool.capabilityType marker (distinct from builtin/mcp/cli/skill). */
    public static final String CAPABILITY_TYPE_SUB_AGENT = "sub_agent";

    /** Execution mode: run directly inside the main loop (no isolation, no sub-run, no depth increase). */
    public static final String MODE_MAIN = "main";
    /** Execution mode: isolated sub-agent. */
    public static final String MODE_SUBAGENT = "subagent";

    /** delegate input schema. */
    public static final String DELEGATE_SCHEMA = """
            {"type":"object","properties":{
              "goal":{"type":"string","description":"The task goal for this delegation (required)"},
              "args":{"type":"object","description":"Optional task input payload"},
              "agentRef":{"type":"string","description":"Optional sub-agent reference in the form instance:<id>; its systemPrompt+customInstructions are added as the sub-agent system prompt prefix while model routing and tools still inherit from the parent"},
              "mode":{"type":"string","enum":["main","subagent"],"description":"main=execute directly in the current loop; subagent=run isolated sub-agent(s)"},
              "tasks":{"type":"array","description":"Optional DAG task list (requires mode=subagent); tasks with dependsOn wait for their upstream tasks and results are aggregated by key","items":{"type":"object","properties":{
                "key":{"type":"string","description":"Unique task key used in the result aggregation and dependsOn references"},
                "goal":{"type":"string","description":"Goal of this task"},
                "agentRef":{"type":"string","description":"Optional task-specific sub-agent reference in the form instance:<id>"},
                "dependsOn":{"type":"array","items":{"type":"string"},"description":"Upstream task keys this task depends on"},
                "args":{"type":"object","description":"Optional task input payload"}
              },"required":["key","goal"]}},
              "subAgentRunId":{"type":"integer","description":"Optional existing sub-agent run id to continue with a follow-up instruction instead of starting a new sub-agent"},
              "description":{"type":"string","description":"Optional short 3-5 word label shown in the UI"}
            },"required":["goal","mode"]}""";

    private SubAgentConstants() {
    }
}
