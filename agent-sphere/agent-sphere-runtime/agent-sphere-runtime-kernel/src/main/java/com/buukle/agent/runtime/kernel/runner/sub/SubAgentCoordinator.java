package com.buukle.agent.runtime.kernel.runner.sub;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.instance.dtvo.dto.SubAgentReportDTO;
import com.buukle.agent.instance.dtvo.enums.TimelineKind;
import com.buukle.agent.instance.dtvo.enums.TimelineState;
import com.buukle.agent.instance.dtvo.vo.AgentSubAgentRunVO;
import com.buukle.agent.instance.spi.AgentSubAgentRunSpi;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.SubAgentReportSpi;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;

/**
 * Async background coordinator for delegate sub-agents.
 *
 * <p>Top-level delegate calls return immediately with a running reference; each sub-agent runs on a background
 * worker, persists its own outcome/messages, and enqueues a durable report delivered to the parent session.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SubAgentCoordinator {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String STATUS_RUNNING = "running";
    private static final String JSON_STATUS = "status";
    private static final String JSON_OUTPUT = "output";
    private static final String JSON_SUB_AGENT_RUN_ID = "subAgentRunId";
    private static final String JSON_SUB_AGENT_RUN_IDS = "subAgentRunIds";
    private static final String JSON_GROUP_ID = "groupId";
    private static final String JSON_KEY = "key";
    private static final String JSON_TASK_KEY = "taskKey";
    private static final String JSON_DISPLAY_NAME = "displayName";
    private static final String JSON_RESULT = "result";
    private static final String JSON_ERROR = "error";
    private static final String JSON_DURATION_MS = "durationMs";
    private static final String JSON_PAYLOAD_KIND = "kind";
    private static final String JSON_RESULTS = "results";
    private static final String JSON_OVERALL = "overall";
    private static final String JSON_TOTAL = "total";
    private static final String JSON_COMPLETED = "completed";
    private static final String JSON_FAILED = "failed";
    private static final String JSON_FAILED_KEYS = "failedKeys";
    private static final String KIND_SUBAGENT = "subagent";
    private static final String KIND_GROUP = "subagent-group";
    private static final String AGENT_TYPE = "AGENT";
    private static final String GROUP_ID_PREFIX = "g-";
    private static final String UPSTREAM_FAILED_MESSAGE = "upstream dependency failed: ";
    private static final String WORKER_UNAVAILABLE = "Sub-agent executor unavailable";

    private final AgentSubAgentRunSpi subAgentRunSpi;
    private final SubAgentReportSpi reportSpi;
    private final AgentRuntimeProperties properties;
    private final ObjectProvider<AgentTimelineSpi> timelineSpiProvider;
    private final ExecutorService workers = Executors.newVirtualThreadPerTaskExecutor();
    private final ConcurrentHashMap<Integer, Semaphore> permitByLimit = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, Future<?>> runFutures = new ConcurrentHashMap<>();
    private final Set<Long> startedRuns = ConcurrentHashMap.newKeySet();
    private final Set<Long> cancelRequested = ConcurrentHashMap.newKeySet();
    private final ConcurrentHashMap<Long, Object> runLocks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, ConcurrentLinkedQueue<FollowUpRequest>> pendingFollowUps = new ConcurrentHashMap<>();

    @PreDestroy
    public void shutdown() {
        workers.shutdownNow();
    }

    /** Explicit user stop: requests cancellation of one running sub-agent run only. */
    public boolean cancelRun(Long sessionId, Long subAgentRunId) {
        AgentSubAgentRunVO run = subAgentRunSpi.getById(subAgentRunId);
        if (run == null || (sessionId != null && run.getSessionId() != null
                && !sessionId.equals(run.getSessionId()))) {
            return false;
        }
        if (!"RUNNING".equalsIgnoreCase(run.getStatus())) {
            return false;
        }
        cancelRequested.add(subAgentRunId);
        Future<?> future = runFutures.get(subAgentRunId);
        if (future != null && startedRuns.contains(subAgentRunId)) {
            future.cancel(true);
        }
        log.info("Sub-agent cancel requested: sessionId={} subAgentRunId={}", sessionId, subAgentRunId);
        return true;
    }

    /** Explicit user stop for all lanes of a DAG group. */
    public int cancelGroup(Long sessionId, String groupId) {
        List<AgentSubAgentRunVO> runs = subAgentRunSpi.listByGroup(groupId);
        int cancelled = 0;
        for (AgentSubAgentRunVO run : runs) {
            if (sessionId != null && run.getSessionId() != null && !sessionId.equals(run.getSessionId())) {
                continue;
            }
            if (SubRunOutcome.STATUS_COMPLETED.equals(run.getStatus())
                    || SubRunOutcome.STATUS_FAILED.equals(run.getStatus())
                    || SubRunOutcome.STATUS_TIMEOUT.equals(run.getStatus())
                    || SubRunOutcome.STATUS_CANCELLED.equals(run.getStatus())) {
                continue;
            }
            cancelRequested.add(run.getId());
            Future<?> future = runFutures.get(run.getId());
            if (future != null && startedRuns.contains(run.getId())) {
                future.cancel(true);
            }
            cancelled++;
        }
        log.info("Sub-agent group cancel requested: sessionId={} groupId={} cancelled={}",
                sessionId, groupId, cancelled);
        return cancelled;
    }

    /** Creates a run row, starts the background worker, and returns the immediate running reference JSON. */
    public String submitSingle(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, DelegateTask task,
                               String displayName, SubAgentTaskExecutor executor) {
        String safeName = displayName != null && !displayName.isBlank() ? displayName : task.key();
        AgentSubAgentRunVO run = subAgentRunSpi.start(parentCtx.getSessionId(), parentCtx.getRunId(),
                parentCtx.getOwnerSubAgentRunId(), parentCtx.getParentToolCallId(), AGENT_TYPE,
                task.agentRef() != null ? task.agentRef() : "", safeName, null, null);
        Long runId = run != null ? run.getId() : null;
        if (runId == null) {
            return SubRunOutcome.failed(SubRunOutcome.CAT_DISABLED, WORKER_UNAVAILABLE, 0, null)
                    .toEnvelopeNode().toString();
        }
        recordTimelineHeader(parentCtx, runId, safeName);
        Object lock = runLocks.computeIfAbsent(runId, ignored -> new Object());
        synchronized (lock) {
            startedRuns.add(runId);
            Future<?> future = workers.submit(() -> runSingle(parentCtx, tools, task, safeName, runId, executor));
            runFutures.put(runId, future);
        }
        return runningReference(runId, safeName).toString();
    }

    /** Resumes an existing sub-agent conversation with a follow-up instruction. */
    public String submitFollowUp(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, DelegateTask task,
                                 Long existingRunId, String displayName, SubAgentTaskExecutor executor) {
        AgentSubAgentRunVO existing = existingRunId == null ? null : subAgentRunSpi.getById(existingRunId);
        if (existing == null) {
            ObjectNode out = JSON.createObjectNode();
            out.put(JSON_ERROR, "subAgentRunId not found: " + existingRunId);
            return out.toString();
        }
        if (existing.getSessionId() != null
                && !existing.getSessionId().equals(parentCtx.getSessionId())) {
            ObjectNode out = JSON.createObjectNode();
            out.put(JSON_ERROR, "subAgentRunId does not belong to this session: " + existingRunId);
            return out.toString();
        }
        Long runId = existing.getId();
        String safeName = displayName != null && !displayName.isBlank() ? displayName
                : (existing.getDisplayName() != null && !existing.getDisplayName().isBlank()
                ? existing.getDisplayName() : task.key());
        Object lock = runLocks.computeIfAbsent(runId, ignored -> new Object());
        synchronized (lock) {
            if (startedRuns.contains(runId)) {
                pendingFollowUps.computeIfAbsent(runId, ignored -> new ConcurrentLinkedQueue<>())
                        .add(new FollowUpRequest(parentCtx, tools, task, safeName, executor));
                ObjectNode queued = runningReference(runId, safeName);
                queued.put(JSON_OUTPUT, "A follow-up is queued for the running subagent (subAgentRunId: " + runId
                        + "). You will receive a <background-result kind=\"subagent\"> message when it settles.");
                return queued.toString();
            }
            subAgentRunSpi.markRunning(runId);
            updateTimelineState(runId, TimelineState.RUNNING.getCode());
            startedRuns.add(runId);
            Future<?> future = workers.submit(() -> runSingle(parentCtx, tools, task, safeName, runId, executor));
            runFutures.put(runId, future);
        }
        return runningReference(runId, safeName).toString();
    }

    /** Creates all lane rows for a DAG group, starts the coordinator worker, and returns the immediate reference. */
    public String submitDag(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, List<DelegateTask> tasks,
                            SubAgentTaskExecutor executor) {
        String groupId = GROUP_ID_PREFIX + UUID.randomUUID();
        Map<String, Long> runIds = new LinkedHashMap<>();
        ArrayNode runIdNodes = JSON.createArrayNode();
        for (DelegateTask task : tasks) {
            AgentSubAgentRunVO run = subAgentRunSpi.start(parentCtx.getSessionId(), parentCtx.getRunId(),
                    parentCtx.getOwnerSubAgentRunId(), parentCtx.getParentToolCallId(), AGENT_TYPE,
                    task.agentRef() != null ? task.agentRef() : "", task.key(), groupId, task.key());
            Long runId = run != null ? run.getId() : null;
            runIds.put(task.key(), runId);
            if (runId != null) {
                runIdNodes.add(runId);
                recordTimelineHeader(parentCtx, runId, task.key());
            }
        }
        workers.submit(() -> runDagGroup(parentCtx, tools, tasks, groupId, runIds, executor));
        ObjectNode out = JSON.createObjectNode();
        out.put(JSON_STATUS, STATUS_RUNNING);
        out.put(JSON_GROUP_ID, groupId);
        out.set(JSON_SUB_AGENT_RUN_IDS, runIdNodes);
        out.put(JSON_OUTPUT, "Subagents are working in the background (groupId: " + groupId
                + "). You will receive a <background-result kind=\"subagent-group\"> message when all tasks settle.");
        return out.toString();
    }

    private ObjectNode runningReference(Long runId, String displayName) {
        ObjectNode out = JSON.createObjectNode();
        out.put(JSON_STATUS, STATUS_RUNNING);
        out.put(JSON_SUB_AGENT_RUN_ID, runId);
        out.put(JSON_OUTPUT, "The subagent is working in the background (subAgentRunId: " + runId + ", "
                + (displayName != null ? displayName : "") + "). You will receive a <background-result "
                + "kind=\"subagent\"> message when it settles.");
        return out;
    }

    private void runSingle(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, DelegateTask task,
                           String displayName, Long runId, SubAgentTaskExecutor executor) {
        startedRuns.add(runId);
        SubRunExecutionContext currentParent = parentCtx;
        List<RuntimeTool> currentTools = tools;
        DelegateTask currentTask = task;
        String currentDisplayName = displayName;
        SubAgentTaskExecutor currentExecutor = executor;
        SubRunOutcome outcome = null;
        try {
            while (true) {
                if (cancelRequested.contains(runId)) {
                    outcome = SubRunOutcome.cancelled("cancelled by user", 0, runId);
                    break;
                }
                try {
                    acquireGlobalPermit();
                    try {
                        outcome = currentExecutor.execute(currentTask, Collections.emptyMap(), runId,
                                currentDisplayName, currentParent, currentTools);
                    } finally {
                        releaseGlobalPermit();
                    }
                } catch (Exception e) {
                    log.warn("background sub-agent failed: id={} key={}", runId, currentTask.key(), e);
                    outcome = SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR,
                            String.valueOf(e.getMessage()), 0, runId);
                }
                if (cancelRequested.remove(runId)) {
                    outcome = SubRunOutcome.cancelled("cancelled by user",
                            outcome != null ? outcome.durationMs() : 0, runId);
                    break;
                }
                Object lock = runLocks.computeIfAbsent(runId, ignored -> new Object());
                FollowUpRequest next;
                synchronized (lock) {
                    ConcurrentLinkedQueue<FollowUpRequest> queue = pendingFollowUps.get(runId);
                    next = queue != null ? queue.poll() : null;
                    if (next == null) {
                        startedRuns.remove(runId);
                        runFutures.remove(runId);
                        pendingFollowUps.remove(runId);
                        runLocks.remove(runId);
                    }
                }
                if (next == null) {
                    break;
                }
                currentParent = next.parentCtx();
                currentTools = next.tools();
                currentTask = next.task();
                currentDisplayName = next.displayName();
                currentExecutor = next.executor();
                subAgentRunSpi.markRunning(runId);
                updateTimelineState(runId, TimelineState.RUNNING.getCode());
            }
        } finally {
            startedRuns.remove(runId);
            runFutures.remove(runId);
        }
        if (cancelRequested.remove(runId)) {
            outcome = SubRunOutcome.cancelled("cancelled by user",
                    outcome != null ? outcome.durationMs() : 0, runId);
        }
        if (outcome == null) {
            outcome = SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR, "no outcome", 0, runId);
        }
        finishRow(runId, outcome);
        enqueueSingleReport(currentParent, runId, currentTask.key(), currentDisplayName, outcome);
    }

    private record FollowUpRequest(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, DelegateTask task,
                                   String displayName, SubAgentTaskExecutor executor) {
    }

    private void runDagGroup(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, List<DelegateTask> tasks,
                             String groupId, Map<String, Long> runIds, SubAgentTaskExecutor executor) {
        Map<String, SubRunOutcome> outcomes = new ConcurrentHashMap<>();
        try {
            runDagLayers(parentCtx, tools, tasks, outcomes, runIds, executor);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            for (DelegateTask task : tasks) {
                outcomes.putIfAbsent(task.key(), SubRunOutcome.cancelled("interrupted", 0, runIds.get(task.key())));
            }
        } catch (Exception e) {
            log.warn("sub-agent DAG coordinator failed: groupId={}", groupId, e);
            for (DelegateTask task : tasks) {
                outcomes.putIfAbsent(task.key(),
                        SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR, String.valueOf(e.getMessage()), 0,
                                runIds.get(task.key())));
            }
        }
        for (DelegateTask task : tasks) {
            SubRunOutcome outcome = outcomes.get(task.key());
            if (outcome == null) {
                outcome = failedUpstream(task.key(), task.dependsOn(), outcomes, runIds.get(task.key()));
                outcomes.put(task.key(), outcome);
            }
            finishRow(runIds.get(task.key()), outcome);
        }
        enqueueGroupReport(parentCtx, groupId, tasks, runIds, outcomes);
    }

    private void runDagLayers(SubRunExecutionContext parentCtx, List<RuntimeTool> tools, List<DelegateTask> tasks,
                              Map<String, SubRunOutcome> outcomes, Map<String, Long> runIds,
                              SubAgentTaskExecutor executor) throws InterruptedException {
        int maxParallel = Math.max(1, properties.getDelegate().getMaxParallel());
        int retryLimit = Math.max(0, properties.getDelegate().getMaxDagRetries());
        Map<String, Integer> attempts = new ConcurrentHashMap<>();
        for (int pass = 0; pass < (retryLimit + 1) * tasks.size() + 2; pass++) {
            Set<String> delivered = deliveredKeys(outcomes);
            List<DelegateTask> pending = new ArrayList<>();
            for (DelegateTask task : tasks) {
                Long runId = runIds.get(task.key());
                if (outcomes.containsKey(task.key())) {
                    continue;
                }
                if (runId != null && cancelRequested.contains(runId)) {
                    outcomes.put(task.key(), SubRunOutcome.cancelled("cancelled by user", 0, runId));
                    continue;
                }
                if (!hasRetryBudget(attempts, task.key(), retryLimit)) {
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
            runLayer(pending, parentCtx, tools, maxParallel, outcomes, runIds, executor);
            retryDagFailures(tasks, parentCtx, tools, maxParallel, outcomes, runIds, executor, attempts, retryLimit);
        }
    }

    private boolean retryDagFailures(List<DelegateTask> tasks, SubRunExecutionContext parentCtx,
                                     List<RuntimeTool> tools, int maxParallel,
                                     Map<String, SubRunOutcome> outcomes, Map<String, Long> runIds,
                                     SubAgentTaskExecutor executor, Map<String, Integer> attempts,
                                     int retryLimit) throws InterruptedException {
        Set<String> delivered = deliveredKeys(outcomes);
        List<DelegateTask> retry = new ArrayList<>();
        for (DelegateTask task : tasks) {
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
        runLayer(retry, parentCtx, tools, maxParallel, outcomes, runIds, executor);
        return true;
    }

    private static boolean hasRetryBudget(Map<String, Integer> attempts, String key, int retryLimit) {
        return attempts.getOrDefault(key, 0) <= retryLimit;
    }

    private void runLayer(List<DelegateTask> layer, SubRunExecutionContext parentCtx, List<RuntimeTool> tools,
                          int maxParallel, Map<String, SubRunOutcome> outcomes, Map<String, Long> runIds,
                          SubAgentTaskExecutor executor) throws InterruptedException {
        Semaphore permits = new Semaphore(maxParallel);
        try (ExecutorService laneExec = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<?>> futures = new ArrayList<>();
            for (DelegateTask task : layer) {
                Long laneRunId = runIds.get(task.key());
                Future<?> laneFuture = laneExec.submit(() -> {
                    if (laneRunId != null) {
                        startedRuns.add(laneRunId);
                    }
                    try {
                        SubRunOutcome outcome = laneRunId != null && cancelRequested.contains(laneRunId)
                                ? SubRunOutcome.cancelled("cancelled by user", 0, laneRunId)
                                : runLane(task, parentCtx, tools, permits, outcomes, runIds, executor);
                        if (laneRunId != null && cancelRequested.remove(laneRunId)) {
                            outcome = SubRunOutcome.cancelled("cancelled by user",
                                    outcome != null ? outcome.durationMs() : 0, laneRunId);
                        }
                        outcomes.put(task.key(), outcome);
                        finishRow(laneRunId, outcome);
                    } finally {
                        if (laneRunId != null) {
                            startedRuns.remove(laneRunId);
                            runFutures.remove(laneRunId);
                        }
                    }
                    return null;
                });
                if (laneRunId != null) {
                    runFutures.put(laneRunId, laneFuture);
                }
                futures.add(laneFuture);
            }
            for (Future<?> future : futures) {
                try {
                    future.get();
                } catch (InterruptedException e) {
                    throw e;
                } catch (Exception e) {
                    log.warn("delegate DAG lane future failed", e);
                }
            }
        }
    }

    private SubRunOutcome runLane(DelegateTask task, SubRunExecutionContext parentCtx, List<RuntimeTool> tools,
                                  Semaphore permits, Map<String, SubRunOutcome> outcomes,
                                  Map<String, Long> runIds, SubAgentTaskExecutor executor) {
        Long runId = runIds.get(task.key());
        for (String dep : task.dependsOn()) {
            SubRunOutcome upstream = outcomes.get(dep);
            if (upstream == null || !upstream.delivered()) {
                log.info("delegate background lane skipped: key={} failed upstream dep={}", task.key(), dep);
                return failedUpstream(task.key(), List.of(dep), outcomes, runId);
            }
        }
        try {
            permits.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return SubRunOutcome.cancelled("interrupted", 0, runId);
        }
        try {
            acquireGlobalPermit();
            try {
                Map<String, SubRunOutcome> upstream = new HashMap<>();
                if (task.dependsOn() != null) {
                    for (String dep : task.dependsOn()) {
                        SubRunOutcome value = outcomes.get(dep);
                        if (value != null && value.delivered()) {
                            upstream.put(dep, value);
                        }
                    }
                }
                return executor.execute(task, upstream, runId, task.key(), parentCtx, tools);
            } finally {
                releaseGlobalPermit();
            }
        } catch (Exception e) {
            log.warn("delegate background lane failed: key={} runId={}", task.key(), runId, e);
            return SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR, String.valueOf(e.getMessage()), 0, runId);
        } finally {
            permits.release();
        }
    }

    private void recordTimelineHeader(SubRunExecutionContext parentCtx, Long subAgentRunId, String displayName) {
        if (subAgentRunId == null) {
            return;
        }
        try {
            AgentTimelineSpi timeline = timelineSpiProvider.getIfAvailable();
            if (timeline != null) {
                timeline.record(parentCtx.getSessionId(), parentCtx.getRunId(), TimelineKind.SUBAGENT.getCode(),
                        null, TimelineState.RUNNING.getCode(), displayName, null, null, null, subAgentRunId, null);
            }
        } catch (Exception e) {
            log.warn("Timeline sub-agent header row failed: {}", e.getMessage());
        }
    }

    private void updateTimelineState(Long subAgentRunId, String state) {
        if (subAgentRunId == null) {
            return;
        }
        try {
            AgentTimelineSpi timeline = timelineSpiProvider.getIfAvailable();
            if (timeline != null) {
                timeline.updateBySubAgentRun(subAgentRunId, state);
            }
        } catch (Exception e) {
            log.warn("Timeline sub-agent state update failed: {}", e.getMessage());
        }
    }

    private void acquireGlobalPermit() {
        int limit = Math.max(1, properties.getDelegate().getMaxConcurrentSubAgents());
        Semaphore semaphore = permitByLimit.computeIfAbsent(limit, ignored -> new Semaphore(limit));
        try {
            semaphore.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void releaseGlobalPermit() {
        int limit = Math.max(1, properties.getDelegate().getMaxConcurrentSubAgents());
        Semaphore semaphore = permitByLimit.get(limit);
        if (semaphore != null) {
            semaphore.release();
        }
    }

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

    private static SubRunOutcome failedUpstream(String key, List<String> deps,
                                                Map<String, SubRunOutcome> outcomes, Long runId) {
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
        return SubRunOutcome.failed(SubRunOutcome.CAT_UPSTREAM_FAILED, reason.toString(), 0, runId);
    }

    private void finishRow(Long runId, SubRunOutcome outcome) {
        if (runId == null || outcome == null) {
            return;
        }
        try {
            subAgentRunSpi.finishResult(runId, outcome.status(), outcome.finalText(),
                    outcome.errorCategory(), outcome.errorMessage(), outcome.durationMs());
        } catch (Exception e) {
            log.warn("Failed to persist sub-agent outcome id={}: {}", runId, e.getMessage());
        }
    }

    private void enqueueSingleReport(SubRunExecutionContext parentCtx, Long runId, String taskKey,
                                     String displayName, SubRunOutcome outcome) {
        try {
            ObjectNode payload = outcome.toEnvelopeNode();
            payload.put(JSON_PAYLOAD_KIND, KIND_SUBAGENT);
            payload.put(JSON_SUB_AGENT_RUN_ID, runId);
            payload.put(JSON_TASK_KEY, taskKey != null ? taskKey : "");
            payload.put(JSON_DISPLAY_NAME, displayName != null ? displayName : "");
            SubAgentReportDTO report = new SubAgentReportDTO();
            report.setParentSessionId(parentCtx.getSessionId());
            report.setParentRunId(parentCtx.getRunId());
            report.setParentSubAgentRunId(parentCtx.getOwnerSubAgentRunId());
            report.setSubAgentRunId(runId);
            report.setKind(KIND_SUBAGENT);
            report.setStatus(outcome.status());
            report.setPayloadJson(payload.toString());
            reportSpi.enqueue(report);
        } catch (Exception e) {
            log.warn("Failed to enqueue sub-agent report id={}: {}", runId, e.getMessage());
        }
    }

    private void enqueueGroupReport(SubRunExecutionContext parentCtx, String groupId, List<DelegateTask> tasks,
                                    Map<String, Long> runIds, Map<String, SubRunOutcome> outcomes) {
        try {
            ObjectNode root = JSON.createObjectNode();
            root.put(JSON_PAYLOAD_KIND, KIND_GROUP);
            root.put(JSON_GROUP_ID, groupId);
            ArrayNode results = root.putArray(JSON_RESULTS);
            ArrayNode failedKeys = JSON.createArrayNode();
            int completed = 0;
            for (DelegateTask task : tasks) {
                Long runId = runIds.get(task.key());
                SubRunOutcome outcome = outcomes.getOrDefault(task.key(),
                        SubRunOutcome.failed(SubRunOutcome.CAT_TOOL_ERROR, "not dispatched", 0, runId));
                ObjectNode lane = outcome.toEnvelopeNode();
                lane.put(JSON_KEY, task.key());
                lane.put(JSON_SUB_AGENT_RUN_ID, runId);
                lane.put(JSON_TASK_KEY, task.key());
                results.add(lane);
                if (outcome.delivered()) {
                    completed++;
                } else {
                    failedKeys.add(task.key());
                }
            }
            ObjectNode overall = root.putObject(JSON_OVERALL);
            overall.put(JSON_TOTAL, tasks.size());
            overall.put(JSON_COMPLETED, completed);
            overall.put(JSON_FAILED, tasks.size() - completed);
            overall.set(JSON_FAILED_KEYS, failedKeys);
            String overallStatus = completed == tasks.size() ? SubRunOutcome.STATUS_COMPLETED
                    : (completed > 0 ? SubRunOutcome.STATUS_PARTIAL : SubRunOutcome.STATUS_FAILED);
            SubAgentReportDTO report = new SubAgentReportDTO();
            report.setParentSessionId(parentCtx.getSessionId());
            report.setParentRunId(parentCtx.getRunId());
            report.setParentSubAgentRunId(parentCtx.getOwnerSubAgentRunId());
            report.setGroupId(groupId);
            report.setKind(KIND_GROUP);
            report.setStatus(overallStatus);
            report.setPayloadJson(root.toString());
            reportSpi.enqueue(report);
        } catch (Exception e) {
            log.warn("Failed to enqueue sub-agent group report groupId={}: {}", groupId, e.getMessage());
        }
    }
}
