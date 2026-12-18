package com.buukle.agent.runtime.kernel.runner.sub;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.sub.agent.InvalidSubRunDefinition;
import com.buukle.agent.common.sub.agent.ToolRefs;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.runtime.kernel.constants.ExecBindingKeys;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;

/**
 * Execution entry for delegated work: inline main loop, foreground isolated sub-agent (nested call),
 * or background async sub-agent(s) for top-level delegate requests.
 *
 * <p>Sub-agent completion status and final text are separated from output formatting; a completed run returns
 * its assistant text untouched and is never failed for being non-JSON.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DelegateService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String AGENT_REF_PREFIX = "instance:";
    private static final String KEY_GOAL = "goal";
    private static final String KEY_ARGS = "args";
    private static final String KEY_MODE = "mode";
    private static final String KEY_AGENT_REF = "agentRef";
    private static final String KEY_TASKS = "tasks";
    private static final String KEY_KEY = "key";
    private static final String KEY_DEPENDS_ON = "dependsOn";
    private static final String KEY_SUB_AGENT_RUN_ID = "subAgentRunId";
    private static final String KEY_DESCRIPTION = "description";

    private static final String JSON_MODE = "mode";
    private static final String JSON_INSTRUCTIONS = "instructions";
    private static final String JSON_KEY = "key";
    private static final String JSON_RESULTS = "results";
    private static final String JSON_OVERALL = "overall";
    private static final String JSON_TOTAL = "total";
    private static final String JSON_COMPLETED = "completed";
    private static final String JSON_FAILED = "failed";
    private static final String JSON_FAILED_KEYS = "failedKeys";
    private static final String JSON_ERROR = "error";

    private static final String MAIN_NOTE = "Execute directly in the current loop.";
    private static final String MODE_PARALLEL_SUBAGENTS = "parallel-subagents";
    private static final String EMPTY_ARGS = "{}";
    private static final String UPSTREAM_FAILED_MESSAGE = "upstream dependency failed: ";
    private static final int DISPLAY_NAME_MAX = 200;

    private final ObjectProvider<SessionSubRunner> subRunnerProvider;
    private final InstanceSpi instanceSpi;
    private final AgentRuntimeProperties properties;
    private final ObjectProvider<SubAgentCoordinator> coordinatorProvider;

    public String execute(String argsJson, SubRunExecutionContext parentCtx, List<RuntimeTool> tools) {
        try {
            JsonNode args = readArgs(argsJson);
            String goal = text(args, KEY_GOAL);
            if (!StringUtils.hasText(goal)) {
                return error("goal is required");
            }
            String mode = text(args, KEY_MODE);
            if (!StringUtils.hasText(mode)) {
                return error("mode is required (main|subagent)");
            }
            JsonNode tasks = args.path(KEY_TASKS);
            boolean hasTasks = tasks.isArray() && !tasks.isEmpty();
            if (hasTasks && !SubAgentConstants.MODE_SUBAGENT.equals(mode)) {
                return error("tasks requires mode=" + SubAgentConstants.MODE_SUBAGENT);
            }
            return switch (mode) {
                case SubAgentConstants.MODE_MAIN -> executeMain(args, goal);
                case SubAgentConstants.MODE_SUBAGENT -> executeSubagent(args, goal, tasks, hasTasks, parentCtx, tools);
                default -> error("unknown mode: " + mode);
            };
        } catch (IllegalArgumentException e) {
            return error(e.getMessage());
        } catch (Exception e) {
            log.warn("delegate failed", e);
            return error("delegate failed: " + e.getMessage());
        }
    }

    // ------------------------------------------------------------------ main

    private String executeMain(JsonNode args, String goal) {
        ObjectNode out = JSON.createObjectNode();
        out.put(JSON_MODE, SubAgentConstants.MODE_MAIN);
        out.put(JSON_INSTRUCTIONS, goal);
        JsonNode taskArgs = args.path(KEY_ARGS);
        out.set(KEY_ARGS, taskArgs.isObject() ? taskArgs : JSON.createObjectNode());
        out.put("note", MAIN_NOTE);
        return out.toString();
    }

    // -------------------------------------------------------------- subagent

    private String executeSubagent(JsonNode args, String goal, JsonNode tasks, boolean hasTasks,
                                   SubRunExecutionContext parentCtx, List<RuntimeTool> tools) {
        boolean nested = parentCtx.getOwnerSubAgentRunId() != null;
        String description = text(args, KEY_DESCRIPTION);
        long followUpId = args.path(KEY_SUB_AGENT_RUN_ID).isIntegralNumber()
                ? args.path(KEY_SUB_AGENT_RUN_ID).asLong() : 0L;
        if (followUpId > 0) {
            if (nested) {
                return error("follow-up by subAgentRunId is not supported from inside a sub-agent");
            }
            DelegateTask task = new DelegateTask(SubAgentConstants.DELEGATE_TOOL, goal,
                    text(args, KEY_AGENT_REF), List.of(), args.path(KEY_ARGS));
            SubAgentCoordinator coordinator = coordinatorProvider.getIfAvailable();
            if (coordinator == null) {
                return error("Sub-agent coordinator unavailable");
            }
            return coordinator.submitFollowUp(parentCtx, tools, task, followUpId, description,
                    this::executeTaskAsync);
        }
        if (hasTasks) {
            List<DelegateTask> parsed = parseTasks(tasks);
            String validationError = validateTasks(parsed);
            if (validationError != null) {
                return error(validationError);
            }
            if (!nested) {
                SubAgentCoordinator coordinator = coordinatorProvider.getIfAvailable();
                if (coordinator != null) {
                    return coordinator.submitDag(parentCtx, tools, parsed, this::executeTaskAsync);
                }
            }
            return executeDag(parentCtx, tools, parsed);
        }
        DelegateTask task = singleTask(args, goal);
        String displayName = StringUtils.hasText(description) ? description : describeTask(task);
        if (!nested) {
            SubAgentCoordinator coordinator = coordinatorProvider.getIfAvailable();
            if (coordinator != null) {
                return coordinator.submitSingle(parentCtx, tools, task, displayName, this::executeTaskAsync);
            }
        }
        SessionSubRunner runner = runner();
        if (runner == null) {
            return SubRunOutcome.failed(SubRunOutcome.CAT_DISABLED, "Sub-agent executor unavailable", 0, null)
                    .toEnvelopeNode().toString();
        }
        SubRunOutcome outcome = runTask(task, runner, parentCtx, tools, Collections.emptyMap(), null, displayName);
        return outcome.toEnvelopeNode().toString();
    }

    private DelegateTask singleTask(JsonNode args, String goal) {
        return new DelegateTask(SubAgentConstants.DELEGATE_TOOL, goal, text(args, KEY_AGENT_REF),
                List.of(), args.path(KEY_ARGS));
    }

    private List<DelegateTask> parseTasks(JsonNode tasks) {
        List<DelegateTask> parsed = new ArrayList<>();
        Set<String> keys = new LinkedHashSet<>();
        for (JsonNode task : tasks) {
            String key = text(task, KEY_KEY);
            String taskGoal = text(task, KEY_GOAL);
            if (!StringUtils.hasText(key)) {
                throw new IllegalArgumentException("each task requires key");
            }
            if (!StringUtils.hasText(taskGoal)) {
                throw new IllegalArgumentException("task " + key + " requires goal");
            }
            if (!keys.add(key)) {
                throw new IllegalArgumentException("duplicate task key: " + key);
            }
            List<String> dependsOn = new ArrayList<>();
            for (JsonNode dep : task.path(KEY_DEPENDS_ON)) {
                if (dep.isTextual() && StringUtils.hasText(dep.asText())) {
                    dependsOn.add(dep.asText());
                }
            }
            parsed.add(new DelegateTask(key, taskGoal, text(task, KEY_AGENT_REF), dependsOn,
                    task.path(KEY_ARGS)));
        }
        return parsed;
    }

    private String validateTasks(List<DelegateTask> parsed) {
        if (parsed.isEmpty()) {
            return "no tasks";
        }
        if (parsed.size() > properties.getDelegate().getMaxDagTasks()) {
            return "too many tasks (max " + properties.getDelegate().getMaxDagTasks() + ")";
        }
        Set<String> keys = new LinkedHashSet<>();
        for (DelegateTask task : parsed) {
            keys.add(task.key());
        }
        for (DelegateTask task : parsed) {
            for (String dep : task.dependsOn()) {
                if (!keys.contains(dep)) {
                    return "unknown dependsOn key: " + dep + " (task " + task.key() + ")";
                }
            }
        }
        if (hasCycle(parsed)) {
            return "cycle detected in tasks.dependsOn";
        }
        return null;
    }

    /** Synchronous foreground path used when the caller is itself a nested sub-agent (or coordinator absent). */
    private String executeDag(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, List<DelegateTask> parsed) {
        SessionSubRunner runner = runner();
        if (runner == null) {
            return error("Sub-agent executor unavailable");
        }
        Map<String, SubRunOutcome> outcomes = new ConcurrentHashMap<>();
        try {
            runDagLayers(parsed, runner, parentCtx, tools, outcomes);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return error("parallel-subagents interrupted");
        }
        return buildDagEnvelope(parsed, outcomes).toString();
    }

    private void runDagLayers(List<DelegateTask> parsed, SessionSubRunner runner, SubRunExecutionContext parentCtx,
                              List<RuntimeTool> tools, Map<String, SubRunOutcome> outcomes)
            throws InterruptedException {
        int maxParallel = Math.max(1, properties.getDelegate().getMaxParallel());
        int retryLimit = Math.max(0, properties.getDelegate().getMaxDagRetries());
        Map<String, Integer> attempts = new ConcurrentHashMap<>();
        for (int pass = 0; pass < (retryLimit + 1) * parsed.size() + 2; pass++) {
            Set<String> delivered = deliveredKeys(outcomes);
            List<DelegateTask> pending = new ArrayList<>();
            for (DelegateTask task : parsed) {
                if (outcomes.containsKey(task.key()) || !hasRetryBudget(attempts, task.key(), retryLimit)) {
                    continue;
                }
                if (depsDelivered(task, delivered)) {
                    pending.add(task);
                }
            }
            if (pending.isEmpty()) {
                break;
            }
            for (DelegateTask task : pending) {
                attempts.merge(task.key(), 1, Integer::sum);
            }
            runLayer(pending, runner, parentCtx, tools, maxParallel, outcomes);
            retryDagFailures(parsed, runner, parentCtx, tools, maxParallel, outcomes, attempts, retryLimit);
        }
        for (DelegateTask task : parsed) {
            if (!outcomes.containsKey(task.key())) {
                outcomes.put(task.key(), failedUpstream(task.key(), task.dependsOn(), outcomes, null));
            }
        }
    }

    private boolean retryDagFailures(List<DelegateTask> parsed, SessionSubRunner runner,
                                     SubRunExecutionContext parentCtx, List<RuntimeTool> tools, int maxParallel,
                                     Map<String, SubRunOutcome> outcomes, Map<String, Integer> attempts,
                                     int retryLimit) throws InterruptedException {
        Set<String> delivered = deliveredKeys(outcomes);
        List<DelegateTask> retry = new ArrayList<>();
        for (DelegateTask task : parsed) {
            SubRunOutcome outcome = outcomes.get(task.key());
            if (outcome == null || outcome.delivered() || !outcome.retryable()) {
                continue;
            }
            if (!hasRetryBudget(attempts, task.key(), retryLimit) || !depsDelivered(task, delivered)) {
                continue;
            }
            retry.add(task);
        }
        if (retry.isEmpty()) {
            return false;
        }
        for (DelegateTask task : retry) {
            attempts.merge(task.key(), 1, Integer::sum);
            outcomes.remove(task.key());
        }
        runLayer(retry, runner, parentCtx, tools, maxParallel, outcomes);
        return true;
    }

    private static boolean hasRetryBudget(Map<String, Integer> attempts, String key, int retryLimit) {
        return attempts.getOrDefault(key, 0) <= retryLimit;
    }

    private void runLayer(List<DelegateTask> layer, SessionSubRunner runner, SubRunExecutionContext parentCtx,
                          List<RuntimeTool> tools, int maxParallel, Map<String, SubRunOutcome> outcomes)
            throws InterruptedException {
        Semaphore permits = new Semaphore(maxParallel);
        try (ExecutorService exec = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<?>> futures = new ArrayList<>();
            for (DelegateTask task : layer) {
                futures.add(exec.submit(() -> {
                    SubRunOutcome outcome = runTaskWithPermit(task, runner, parentCtx, tools, permits, outcomes);
                    outcomes.put(task.key(), outcome);
                    return null;
                }));
            }
            for (Future<?> future : futures) {
                try {
                    future.get();
                } catch (InterruptedException e) {
                    throw e;
                } catch (Exception e) {
                    log.warn("delegate DAG future failed", e);
                }
            }
        }
    }

    private SubRunOutcome runTaskWithPermit(DelegateTask task, SessionSubRunner runner,
                                            SubRunExecutionContext parentCtx, List<RuntimeTool> tools,
                                            Semaphore permits, Map<String, SubRunOutcome> outcomes) {
        long startMs = System.currentTimeMillis();
        try {
            permits.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return SubRunOutcome.cancelled("interrupted", System.currentTimeMillis() - startMs, null);
        }
        try {
            for (String dep : task.dependsOn()) {
                SubRunOutcome upstream = outcomes.get(dep);
                if (upstream == null || !upstream.delivered()) {
                    log.info("delegate lane skipped: key={} failed upstream dep={}", task.key(), dep);
                    return failedUpstream(task.key(), List.of(dep), outcomes, null);
                }
            }
            return runTask(task, runner, parentCtx, tools, outcomes, null, task.key());
        } finally {
            permits.release();
        }
    }

    /** Executor callback used by the background coordinator (pre-created run id supplied). */
    private SubRunOutcome executeTaskAsync(DelegateTask task, Map<String, SubRunOutcome> upstream,
                                           Long subAgentRunId, String displayName,
                                           SubRunExecutionContext parentCtx, List<RuntimeTool> tools) {
        SessionSubRunner runner = runner();
        if (runner == null) {
            return SubRunOutcome.failed(SubRunOutcome.CAT_DISABLED, "Sub-agent executor unavailable",
                    0, subAgentRunId);
        }
        return runTaskInternal(task, runner, parentCtx, tools, upstream, subAgentRunId, displayName);
    }

    private SubRunOutcome runTask(DelegateTask task, SessionSubRunner runner, SubRunExecutionContext parentCtx,
                                  List<RuntimeTool> tools, Map<String, SubRunOutcome> outcomes,
                                  Long subAgentRunId, String displayName) {
        for (String dep : task.dependsOn()) {
            SubRunOutcome upstream = outcomes.get(dep);
            if (upstream == null || !upstream.delivered()) {
                return failedUpstream(task.key(), List.of(dep), outcomes, subAgentRunId);
            }
        }
        return runTaskInternal(task, runner, parentCtx, tools, outcomes, subAgentRunId, displayName);
    }

    private SubRunOutcome runTaskInternal(DelegateTask task, SessionSubRunner runner, SubRunExecutionContext parentCtx,
                                          List<RuntimeTool> tools, Map<String, SubRunOutcome> upstreamOutcomes,
                                          Long subAgentRunId, String displayName) {
        long startMs = System.currentTimeMillis();
        try {
            String system = resolveAgentSystem(task.agentRef());
            JsonNode upstream = upstreamDataForDependencies(task, upstreamOutcomes);
            RuntimeTool tool = buildTaskTool(task.key(), task.goal(), system,
                    displayName, task.args(), upstream);
            log.info("delegate lane dispatch: key={} deps={} asyncRunId={}",
                    task.key(), task.dependsOn(), subAgentRunId);
            SubRunOutcome outcome = subAgentRunId == null
                    ? runner.execute(tool, argsJson(task.args()), parentCtx, tools)
                    : runner.execute(tool, argsJson(task.args()), parentCtx, tools, subAgentRunId, displayName);
            log.info("delegate lane finished: key={} status={} category={} durationMs={} textChars={}",
                    task.key(), outcome.status(), outcome.errorCategory(), outcome.durationMs(),
                    outcome.finalText() != null ? outcome.finalText().length() : 0);
            return outcome;
        } catch (InvalidSubRunDefinition e) {
            return SubRunOutcome.failed(SubRunOutcome.CAT_INVALID_DEFINITION, e.getMessage(),
                    System.currentTimeMillis() - startMs, subAgentRunId);
        } catch (Exception e) {
            log.warn("delegate task {} failed", task.key(), e);
            return SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR, String.valueOf(e.getMessage()),
                    System.currentTimeMillis() - startMs, subAgentRunId);
        }
    }

    private static SubRunOutcome failedUpstream(String key, List<String> deps,
                                                Map<String, SubRunOutcome> outcomes, Long subAgentRunId) {
        StringBuilder reason = new StringBuilder(UPSTREAM_FAILED_MESSAGE);
        List<String> parts = new ArrayList<>();
        for (String dep : deps) {
            SubRunOutcome upstream = outcomes.get(dep);
            if (upstream == null) {
                parts.add(dep + " not available");
            } else {
                parts.add(dep + " [" + upstream.status() + (upstream.errorMessage() != null
                        ? ": " + upstream.errorMessage() : "") + "]");
            }
        }
        reason.append(String.join("; ", parts));
        return SubRunOutcome.failed(SubRunOutcome.CAT_UPSTREAM_FAILED, reason.toString(), 0, subAgentRunId);
    }

    private static ObjectNode buildDagEnvelope(List<DelegateTask> parsed, Map<String, SubRunOutcome> outcomes) {
        ObjectNode root = JSON.createObjectNode();
        root.put(JSON_MODE, parsed.size() > 1 ? MODE_PARALLEL_SUBAGENTS : SubAgentConstants.MODE_SUBAGENT);
        ArrayNode results = root.putArray(JSON_RESULTS);
        ArrayNode failedKeys = JSON.createArrayNode();
        int completed = 0;
        for (DelegateTask task : parsed) {
            SubRunOutcome outcome = outcomes.getOrDefault(task.key(),
                    SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR, "not dispatched", 0, null));
            ObjectNode lane = outcome.toEnvelopeNode();
            lane.put(JSON_KEY, task.key());
            results.add(lane);
            if (outcome.delivered()) {
                completed++;
            } else {
                failedKeys.add(task.key());
            }
        }
        ObjectNode overall = root.putObject(JSON_OVERALL);
        overall.put(JSON_TOTAL, parsed.size());
        overall.put(JSON_COMPLETED, completed);
        overall.put(JSON_FAILED, parsed.size() - completed);
        overall.set(JSON_FAILED_KEYS, failedKeys);
        return root;
    }

    // ------------------------------------------------------------------ DAG helpers

    private static Set<String> deliveredKeys(Map<String, SubRunOutcome> outcomes) {
        Set<String> delivered = new HashSet<>();
        outcomes.forEach((key, outcome) -> {
            if (outcome != null && outcome.delivered()) {
                delivered.add(key);
            }
        });
        return delivered;
    }

    private static boolean depsDelivered(DelegateTask task, Set<String> delivered) {
        return task.dependsOn() == null || task.dependsOn().isEmpty()
                || delivered.containsAll(task.dependsOn());
    }

    private static boolean hasCycle(List<DelegateTask> parsed) {
        Map<String, List<String>> edges = new HashMap<>();
        for (DelegateTask task : parsed) {
            edges.put(task.key(), task.dependsOn() == null ? List.of() : task.dependsOn());
        }
        Set<String> visiting = new HashSet<>();
        Set<String> done = new HashSet<>();
        for (String key : edges.keySet()) {
            if (hasCycleFrom(key, edges, visiting, done)) {
                return true;
            }
        }
        return false;
    }

    private static boolean hasCycleFrom(String key, Map<String, List<String>> edges,
                                        Set<String> visiting, Set<String> done) {
        if (done.contains(key)) {
            return false;
        }
        if (!visiting.add(key)) {
            return true;
        }
        for (String dep : edges.getOrDefault(key, List.of())) {
            if (edges.containsKey(dep) && hasCycleFrom(dep, edges, visiting, done)) {
                return true;
            }
        }
        visiting.remove(key);
        done.add(key);
        return false;
    }

    /** Upstream inputs carry the completed/partial lane content untouched; failed deps are never dispatched. */
    private static JsonNode upstreamDataForDependencies(DelegateTask task, Map<String, SubRunOutcome> outcomes) {
        ObjectNode upstream = JSON.createObjectNode();
        if (task.dependsOn() != null) {
            for (String dep : task.dependsOn()) {
                SubRunOutcome value = outcomes.get(dep);
                if (value != null && value.delivered()) {
                    upstream.set(dep, value.toEnvelopeNode());
                }
            }
        }
        return upstream.isEmpty() ? null : upstream;
    }

    // --------------------------------------------------------------- helpers

    private SessionSubRunner runner() {
        return subRunnerProvider.getIfAvailable();
    }

    private RuntimeTool buildTaskTool(String taskKey, String goal, String system,
                                       String displayName, JsonNode taskArgs, JsonNode upstream) {
        ContactEnvelope contact = ContactEnvelope.of(taskKey, taskArgs, upstream);
        Map<String, Object> binding = new HashMap<>();
        binding.put(ExecBindingKeys.DELEGATE_INSTRUCTION, goal);
        if (StringUtils.hasText(system)) {
            binding.put(ExecBindingKeys.DELEGATE_SYSTEM, system);
        }
        if (contact != null) {
            binding.put(ExecBindingKeys.DELEGATE_CONTACT, contact.serialize());
        }
        String ref = StringUtils.hasText(taskKey) && !SubAgentConstants.DELEGATE_TOOL.equals(taskKey)
                ? ToolRefs.agent(taskKey) : ToolRefs.agent(SubAgentConstants.DELEGATE_TOOL);
        return RuntimeTool.builder()
                .capabilityType(SubAgentConstants.CAPABILITY_TYPE_SUB_AGENT)
                .llmToolName(SubAgentConstants.DELEGATE_TOOL)
                .toolRef(ref)
                .displayName(safeDisplayName(displayName, taskKey))
                .description(goal)
                .parametersSchemaJson(SubAgentConstants.DELEGATE_SCHEMA)
                .execBinding(binding)
                .build();
    }

    private static String describeTask(DelegateTask task) {
        return safeDisplayName(null, task.key());
    }

    private static String safeDisplayName(String displayName, String key) {
        String base = StringUtils.hasText(displayName)
                ? displayName : (StringUtils.hasText(key) ? key : SubAgentConstants.DELEGATE_TOOL);
        String singleLine = base.replaceAll("\\s+", " ").trim();
        return singleLine.length() > DISPLAY_NAME_MAX ? singleLine.substring(0, DISPLAY_NAME_MAX) : singleLine;
    }

    /** agentRef=instance:&lt;id&gt; → that instance's systemPrompt+customInstructions; an empty reference returns null. */
    private String resolveAgentSystem(String agentRef) {
        if (!StringUtils.hasText(agentRef)) {
            return null;
        }
        if (!agentRef.startsWith(AGENT_REF_PREFIX)) {
            throw new InvalidSubRunDefinition("invalid agentRef: " + agentRef);
        }
        long id;
        try {
            id = Long.parseLong(agentRef.substring(AGENT_REF_PREFIX.length()).trim());
        } catch (NumberFormatException e) {
            throw new InvalidSubRunDefinition("invalid agentRef id: " + agentRef);
        }
        InstanceVO instance = instanceSpi.getInstance(id);
        if (instance == null) {
            throw new InvalidSubRunDefinition("agentRef not found: " + agentRef);
        }
        StringBuilder sb = new StringBuilder();
        if (StringUtils.hasText(instance.getSystemPrompt())) {
            sb.append(instance.getSystemPrompt());
        }
        if (StringUtils.hasText(instance.getCustomInstructions())) {
            if (sb.length() > 0) {
                sb.append("\n\n");
            }
            sb.append(instance.getCustomInstructions());
        }
        return sb.toString();
    }

    private static String argsJson(JsonNode args) {
        return args != null && args.isObject() ? args.toString() : EMPTY_ARGS;
    }

    private static JsonNode readArgs(String argsJson) throws Exception {
        if (argsJson == null || argsJson.isBlank()) {
            return JSON.createObjectNode();
        }
        JsonNode node = JSON.readTree(argsJson);
        return node != null && node.isObject() ? node : JSON.createObjectNode();
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isTextual() ? value.asText() : null;
    }

    private static String error(String message) {
        ObjectNode out = JSON.createObjectNode();
        out.put(JSON_ERROR, message == null ? "error" : message);
        return out.toString();
    }
}
