package com.buukle.agent.tasks.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.mcp.TaskMcpCredentialStore;
import com.buukle.agent.util.markdown.MarkdownRenderer;
import com.buukle.agent.common.chrome.BrowserExecutorSource;
import com.buukle.agent.common.chrome.UserConnectionRegistry;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.SystemConfigKeys;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TaskLoopLimitHolder;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.constant.SessionTypeCodes;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.dto.SendMessageDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceEnum;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.AgentLlmInteractionRecordVO;
import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.spi.AgentLlmInteractionRecordSpi;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.buukle.agent.tasks.domain.AgentTask;
import com.buukle.agent.tasks.domain.AgentTaskArtifact;
import com.buukle.agent.tasks.dtvo.CreateTaskDTO;
import com.buukle.agent.tasks.dtvo.TaskArtifactVO;
import com.buukle.agent.tasks.dtvo.TaskExecutionLogVO;
import com.buukle.agent.tasks.dtvo.TaskResultPayload;
import com.buukle.agent.tasks.dtvo.TaskVO;
import com.buukle.agent.tasks.dtvo.enums.TaskEnum;
import com.buukle.agent.tasks.exception.TasksErrorCode;
import com.buukle.agent.tasks.repository.AgentTaskArtifactMapper;
import com.buukle.agent.tasks.repository.AgentTaskMapper;
import com.buukle.agent.tasks.repository.TaskSharedInstanceMapper;
import com.buukle.agent.tasks.repository.TaskTenantMetadata;
import com.buukle.agent.tasks.repository.TaskTenantMetadataMapper;
import com.buukle.agent.tasks.service.AgentTaskService;
import com.buukle.agent.tasks.service.TaskCallbackService;
import com.buukle.agent.tasks.service.TaskContractValidator;
import com.buukle.agent.util.json.JsonUtils;
import com.buukle.agent.common.util.VersionUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.Executor;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AgentTaskServiceImpl implements AgentTaskService {

    private static final int MAX_TITLE_LENGTH = 60;
    /**
     * When the task carries an mcpCredential, the credential's Redis TTL = task timeout + this margin.
     *
     * <p>It must be **greater** than the margin the caller adds when issuing the JWT (agreed 5 minutes);
     * otherwise Redis expires before the JWT — the symptom is "missing credential" rather than
     * "credential expired", which is extremely hard to diagnose.
     */
    private static final Duration CREDENTIAL_TTL_MARGIN = Duration.ofMinutes(15);
    private static final String MSG_AUTONOMOUS_HEADER = "\n[AUTONOMOUS TASK MODE] This task runs automatically in the background: do NOT ask the user questions, request clarification, or seek confirmation on anything. If information is insufficient, make reasonable assumptions from the available context and keep going.\n";
    private static final String MSG_TASK_CONFIG_HEADER = "\n\n[TASK CONFIGURATION] Execute the task strictly according to the following configuration:\n";
    private static final String MSG_EXPECTED_OUTPUT_HEADER = "\n\n[EXPECTED OUTPUT] Return the final result strictly according to the following JSON Schema (output only JSON that conforms to the schema, with no extra explanation):\n";
    private static final String MSG_STRICT_RETURN = "\n\nComplete the task strictly according to the configuration above, and return your execution result as JSON that conforms to the [EXPECTED OUTPUT] schema.";
    // Structured extraction (second phase)
    private static final String MSG_EXTRACT_HEADER = "\n\n[STRUCTURED EXTRACTION] Based strictly on the execution process and results of the previous turn in this session, output only the final result JSON object that conforms to the following JSON Schema:\n";
    private static final String MSG_EXTRACT_RULES = "\n\nRequirements:\n1. Output exactly one JSON object: no markdown code fence, no ```json marker, no explanation, heading, or extra text;\n2. Every field must be present and its type must match the schema;\n3. Do not call any tools; output the final result directly.";
    private static final String MSG_REFINE_HEADER = "\n\nThe previous output failed contract validation. Correct it strictly according to the validation errors below, then re-output a complete JSON object that conforms to the schema (same requirements: no code fence, no explanation, no tool calls):\n";
    private static final String ARTIFACT_TYPE_TASK_CONTRACT = "task_contract";
    private static final String PHASE_EXECUTE = "execute";
    private static final String PHASE_EXTRACT = "extract";
    private static final String PHASE_REFINE = "refine";
    /**
     * External business type of browser-automation tasks (Bole sourcing). Only these are gated by the
     * extension version: resume parsing and other LLM-only task types do not need the browser.
     */
    private static final String BUSINESS_TYPE_BROWSER_TASK = "task";
    /** Failure reason returned to the caller (sent in the callback's remark field). */
    private static final String REASON_LOOP_LIMIT = "The task reached the maximum number of execution turns and was forcibly truncated on the final turn; the model could not finalize";

    private final AgentTaskMapper taskMapper;
    private final AgentTaskArtifactMapper artifactMapper;
    private final AgentRuntimeProperties runtimeProperties;
    private final InstanceSpi instanceSpi;
    private final SessionSpi sessionSpi;
    private final RunSpi runSpi;
    private final ChatRuntimeService chatRuntimeService;
    private final TaskCallbackService taskCallbackService;
    private final SsoIdentitySpi ssoIdentitySpi;
    private final TaskContractValidator contractValidator;
    private final AgentLlmInteractionRecordSpi llmInteractionRecordSpi;
    private final AgentToolCallRecordSpi toolCallRecordSpi;
    private final TaskMcpCredentialStore taskMcpCredentialStore;
    private final SystemConfigSpi systemConfigSpi;
    private final UserConnectionRegistry userConnectionRegistry;
    private final ExternalTenantResolver externalTenantResolver;
    private final TaskSharedInstanceMapper sharedInstanceMapper;
    private final TaskTenantMetadataMapper tenantMetadataMapper;
    private final UserSpi userSpi;

    @Qualifier("runtimeAsyncExecutor")
    private final Executor wakeExecutor;

    @Value("${hri-ai.tasks.poll-interval:30s}")
    private Duration pollInterval;

    @Value("${hri-ai.tasks.event-wake-enabled:true}")
    private boolean eventWakeEnabled;

    @Value("${hri-ai.tasks.event-wake-retries:3}")
    private int eventWakeRetries;

    @Value("${hri-ai.tasks.event-wake-delay-ms:1000}")
    private long eventWakeDelayMs;

    /**
     * Task timeout fallback (seconds): used when the caller does not specify {@code taskTimeoutSeconds}
     * (existing tasks also have NULL in that column).
     * When the caller specifies a value, the caller's value wins and is persisted in the
     * task_timeout_seconds column.
     */
    @Value("${hri-ai.tasks.max-poll-seconds:3600}")
    private long defaultMaxPollSeconds;

    /**
     * Task timeout lower bound (seconds): values below this are raised to the bound.
     *
     * <p>Why not just adjust max-poll-seconds: 155 of 158 production tasks had the caller
     * <b>explicitly</b> pass taskTimeoutSeconds=3600, already persisted in the {@code task_timeout_seconds}
     * column — changing the default only affects the 3 tasks where that column is NULL. The lower bound is
     * the only place that can raise the actual timeout without touching the caller's code.
     *
     * <p>Measured durations (155 tasks): mean 838s, max 9818s (2h43m); only 2 exceeded 2h and none
     * exceeded 3h. A 3h value covers every observed case. The default 0 means "no lower bound", so
     * environments without this key behave exactly as before.
     */
    @Value("${hri-ai.tasks.min-timeout-seconds:0}")
    private long minTimeoutSeconds;

    @Override
    public TaskVO submit(CreateTaskDTO dto, CallerAuth auth) {
        ResolvedIdentityVO identity = resolveIdentity(auth);
        ExternalTenantContext externalTenant = resolveExternalTenant(auth, identity);
        if (BUSINESS_TYPE_BROWSER_TASK.equals(auth.businessType())) {
            assertExtensionVersion(identity.getUsername());
        }
        Long instanceId = resolveSharedInstanceIdByBusinessType(
                auth.businessType(), externalTenant.enterpriseRootId());
        Long tenantId = externalTenant.tenantId();
        if (tenantId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "resolved tenant has no id");
        }
        TaskTenantMetadata tenantMetadata = loadTenantMetadata(tenantId);
        TenantScope taskScope = buildTaskScope(
                tenantId,
                identity.getUsername(),
                externalTenant.tenantKind(),
                externalTenant.enterpriseRootId(),
                tenantMetadata == null ? null : tenantMetadata.getPath(),
                tenantMetadata == null ? null : tenantMetadata.getDepth());

        // Initialize the current context with the resolved caller identity and execution tenant:
        // the task's session/run belongs to the caller in the tenant selected by tenantCode, while
        // the shared instance is resolved from the enterprise root.
        AuthContext.setUserId(identity.getAgentUserId());
        AuthContext.setUsername(identity.getUsername());
        AuthContext.setDisplayName(identity.getDisplayName());
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());
        TenantScopeHolder.start(taskScope);
        TenantContext.set(tenantId);
        try {
            AgentTask task = new AgentTask();
            task.setGoal(dto.getGoal());
            task.setContextJson(dto.getContext() == null ? null : JsonUtils.toJson(dto.getContext()));
            task.setExpectedOutputJson(dto.getExpectedOutput() == null ? null : JsonUtils.toJson(dto.getExpectedOutput()));
            task.setConfig(dto.getConfig() == null ? null : JsonUtils.toJson(dto.getConfig()));
            task.setCallbackUrl(dto.getCallbackUrl());
            // Shares the same value as the MCP credential TTL issued by the caller (see CreateTaskDTO#taskTimeoutSeconds)
            task.setTaskTimeoutSeconds(dto.getTaskTimeoutSeconds());
            task.setCreatedBy(identity.getUsername());
            task.setTenantId(tenantId);
            task.setInstanceId(instanceId);
            task.setStatus(TaskEnum.STATUS_QUEUED);
            taskMapper.insert(task);

            try {
                CreateSessionDTO sessionDTO = new CreateSessionDTO();
                sessionDTO.setAgentInstanceId(instanceId);
                sessionDTO.setTitle(titleOf(dto.getGoal()));
                sessionDTO.setSessionType(SessionTypeCodes.TASK);
                SessionVO session = sessionSpi.createSession(sessionDTO);

                // Must be registered before chat: tool calls happen while the run executes, and registering later
                // means the first MCP call cannot obtain the credential (symptom: "the first candidate was not
                // deduplicated, later ones were").
                // TTL uses the task's actual timeout + margin: a fixed value would expire before long tasks (up to 4h).
                taskMcpCredentialStore.put(session.getId(), dto.getMcpCredential(),
                        CREDENTIAL_TTL_MARGIN.plusSeconds(effectiveTimeoutSeconds(dto.getTaskTimeoutSeconds())));

                SendMessageDTO message = new SendMessageDTO();
                message.setMessage(buildPrompt(dto));
                message.setNoClarification(true);
                TaskLoopLimitHolder.set(propertiesTaskLoopLimit());
                ChatMessageResponseVO resp;
                try {
                    resp = chatRuntimeService.chat(session.getId(), message);
                } finally {
                    TaskLoopLimitHolder.clear();
                }

                task.setSessionId(session.getId());
                task.setRunId(resp.getRunId());
                task.setStatus(TaskEnum.STATUS_RUNNING);
                task.setPollPhase(PHASE_EXECUTE);
                task.setStartedAt(LocalDateTime.now());
                task.setPolledAt(LocalDateTime.now());
                taskMapper.updateById(task);

                // DB-backed polling: no local scheduling needed; each replica's @Scheduled sweep claims tasks (see pollSweep)
            } catch (Exception e) {
                log.warn("Task {} submit failed: {}", task.getId(), e.getMessage());
                markTaskFailed(task.getId(), e.getMessage());
                throw e;
            }
            TaskVO vo = toVO(task);
            fillDisplayNames(List.of(vo));
            return vo;
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    @Override
    public TaskVO get(Long id, Integer logOffset, Integer toolLogOffset, CallerAuth auth) {
        AgentTask task = requireTask(id);
        requireTaskAccess(task, auth);
        return toDetailVO(task, logOffset, toolLogOffset);
    }

    @Override
    public TaskVO getMine(Long id, Integer logOffset, Integer toolLogOffset,
                          String username, Long tenantId) {
        AgentTask task = requireOwnedTask(id, username, tenantId);
        return toDetailVO(task, logOffset, toolLogOffset);
    }

    private TaskVO toDetailVO(AgentTask task, Integer logOffset, Integer toolLogOffset) {
        TaskVO vo = toVO(task);
        fillDisplayNames(List.of(vo));
        vo.setExecutionLogs(listExecutionLogs(task, logOffset, toolLogOffset));
        vo.setExecutionLogCount((int) countLlmLogs(task));
        vo.setToolLogCount((int) countToolLogs(task));
        return vo;
    }

    @Override
    public PageResult<TaskVO> pageMine(String keyword, String status, Long instanceId,
                                       int page, int size, Long tenantId, String username) {
        if (!StringUtils.hasText(username)) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        int safePage = Math.max(1, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        LambdaQueryWrapper<AgentTask> wrapper = new LambdaQueryWrapper<AgentTask>()
                .eq(AgentTask::getCreatedBy, username)
                .eq(tenantId != null, AgentTask::getTenantId, tenantId)
                .eq(instanceId != null, AgentTask::getInstanceId, instanceId)
                .like(StringUtils.hasText(keyword), AgentTask::getGoal, keyword)
                .eq(StringUtils.hasText(status), AgentTask::getStatus, status)
                .orderByDesc(AgentTask::getId);
        var mpPage = taskMapper.selectPage(new Page<>(safePage, safeSize), wrapper);
        List<TaskVO> records = mpPage.getRecords().stream().map(this::toVO).toList();
        fillDisplayNames(records);
        return PageResult.of(records, mpPage.getTotal(), safePage, safeSize);
    }

    private AgentTask requireOwnedTask(Long id, String username, Long tenantId) {
        if (!StringUtils.hasText(username)) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        AgentTask task = requireTask(id);
        if (tenantId != null && task.getTenantId() != null
                && !Objects.equals(tenantId, task.getTenantId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "Task does not belong to the requested tenant");
        }
        if (!Objects.equals(username, task.getCreatedBy())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "You do not own this task");
        }
        return task;
    }

    @Override
    public void stopMine(Long id, String username, Long tenantId) {
        AgentTask task = requireOwnedTask(id, username, tenantId);
        cancelTask(task);
    }

    /** Incrementally fetches a run's execution logs (LLM interactions + tool calls), merged in ascending createdAt order. */
    private List<TaskExecutionLogVO> listExecutionLogs(AgentTask task, Integer logOffset, Integer toolLogOffset) {
        if (task.getRunId() == null) {
            return List.of();
        }
        int llmOff = logOffset == null || logOffset < 0 ? 0 : logOffset;
        int toolOff = toolLogOffset == null || toolLogOffset < 0 ? 0 : toolLogOffset;
        try {
            List<TaskExecutionLogVO> llm = llmInteractionRecordSpi.listByRunId(task.getRunId(), llmOff, 50)
                    .stream().map(r -> toExecutionLogVO(r, task.getRunId())).toList();
            List<TaskExecutionLogVO> tools = toolCallRecordSpi.listByRunId(task.getRunId(), toolOff, 50)
                    .stream().map(r -> toExecutionLogVO(r, task.getRunId())).toList();
            List<TaskExecutionLogVO> merged = new ArrayList<>(llm);
            merged.addAll(tools);
            merged.sort(java.util.Comparator
                    .comparing(TaskExecutionLogVO::getCreatedAt,
                            java.util.Comparator.nullsLast(String::compareTo))
                    .thenComparingLong(TaskExecutionLogVO::getId));
            return merged;
        } catch (Exception e) {
            log.warn("Resolve task execution logs failed for task {}: {}", task.getId(), e.getMessage());
            return List.of();
        }
    }

    private TaskExecutionLogVO toExecutionLogVO(AgentLlmInteractionRecordVO r, Long runId) {
        TaskExecutionLogVO vo = new TaskExecutionLogVO();
        vo.setId(r.getId());
        vo.setRunId(runId);
        vo.setLogType(TaskExecutionLogVO.TYPE_LLM);
        vo.setCreatedAt(r.getCreatedAt());
        vo.setInteractionType(r.getInteractionType());
        vo.setModelName(r.getModelName());
        vo.setResponseBody(r.getResponseBody());
        vo.setSuccess(r.getSuccess());
        vo.setErrorMessage(r.getErrorMessage());
        return vo;
    }

    private TaskExecutionLogVO toExecutionLogVO(AgentToolCallRecordVO r, Long runId) {
        TaskExecutionLogVO vo = new TaskExecutionLogVO();
        vo.setId(r.getId());
        vo.setRunId(runId);
        vo.setLogType(TaskExecutionLogVO.TYPE_TOOL);
        vo.setCreatedAt(r.getCreatedAt());
        vo.setToolName(r.getToolName());
        vo.setDisplayNameCn(r.getDisplayNameCn());
        vo.setArgumentsJson(r.getArgumentsJson());
        vo.setArtifact(r.getArtifact() != null ? r.getArtifact() : r.getCompressedArtifact());
        vo.setStatus(r.getStatus());
        vo.setErrorMessage(r.getErrorMessage());
        return vo;
    }

    /** Total LLM interaction records for the run (for caller-side incremental offset checks). */
    private long countLlmLogs(AgentTask task) {
        if (task.getRunId() == null) {
            return 0;
        }
        try {
            return llmInteractionRecordSpi.countByRunId(task.getRunId());
        } catch (Exception e) {
            log.warn("Count task LLM logs failed for task {}: {}", task.getId(), e.getMessage());
            return 0;
        }
    }

    /** Total tool call records for the run (for caller-side incremental offset checks). */
    private long countToolLogs(AgentTask task) {
        if (task.getRunId() == null) {
            return 0;
        }
        try {
            return toolCallRecordSpi.countByRunId(task.getRunId());
        } catch (Exception e) {
            log.warn("Count task tool logs failed for task {}: {}", task.getId(), e.getMessage());
            return 0;
        }
    }

    @Override
    public Page<TaskVO> page(String keyword, String status, LocalDateTime startTime, LocalDateTime endTime, int page, int size) {
        LambdaQueryWrapper<AgentTask> wrapper = new LambdaQueryWrapper<AgentTask>()
                .like(StringUtils.hasText(keyword), AgentTask::getGoal, keyword)
                .eq(StringUtils.hasText(status), AgentTask::getStatus, status)
                .ge(startTime != null, AgentTask::getCreatedAt, startTime)
                .le(endTime != null, AgentTask::getCreatedAt, endTime)
                .orderByDesc(AgentTask::getId);
        var mpPage = taskMapper.selectPage(new Page<>(page, size), wrapper);
        var voPage = new Page<TaskVO>(mpPage.getCurrent(), mpPage.getSize(), mpPage.getTotal());
        List<TaskVO> records = mpPage.getRecords().stream().map(this::toVO).toList();
        fillDisplayNames(records);
        voPage.setRecords(records);
        return voPage;
    }

    @Override
    public Page<TaskArtifactVO> pageArtifacts(String keyword, Long taskId, int page, int size) {
        LambdaQueryWrapper<AgentTaskArtifact> wrapper = new LambdaQueryWrapper<AgentTaskArtifact>()
                .eq(taskId != null, AgentTaskArtifact::getTaskId, taskId)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(AgentTaskArtifact::getArtifactType, keyword)
                        .or()
                        .like(AgentTaskArtifact::getRemark, keyword)
                        .or()
                        .like(AgentTaskArtifact::getSchemaRef, keyword))
                .orderByDesc(AgentTaskArtifact::getId);
        var mpPage = artifactMapper.selectPage(new Page<>(page, size), wrapper);
        KeyedList<Long, String> taskGoals = taskGoalMap(mpPage.getRecords());
        var voPage = new Page<TaskArtifactVO>(mpPage.getCurrent(), mpPage.getSize(), mpPage.getTotal());
        voPage.setRecords(mpPage.getRecords().stream()
                .map(a -> toArtifactVO(a, taskGoals.get(a.getTaskId())))
                .toList());
        return voPage;
    }

    @Override
    public TaskArtifactVO getArtifact(Long id) {
        AgentTaskArtifact artifact = artifactMapper.selectById(id);
        if (artifact == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "task artifact not found");
        }
        AgentTask task = taskMapper.selectById(artifact.getTaskId());
        return toArtifactVO(artifact, task == null ? null : task.getGoal());
    }

    private KeyedList<Long, String> taskGoalMap(List<AgentTaskArtifact> artifacts) {
        List<Long> taskIds = artifacts.stream()
                .map(AgentTaskArtifact::getTaskId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        if (taskIds.isEmpty()) {
            return KeyedList.empty();
        }
        List<KeyedValue<Long, String>> goals = new java.util.ArrayList<>();
        for (AgentTask task : taskMapper.selectBatchIds(taskIds)) {
            goals.add(new KeyedValue<>(task.getId(), task.getGoal()));
        }
        return KeyedList.fromEntries(goals);
    }

    private TaskArtifactVO toArtifactVO(AgentTaskArtifact a, String taskGoal) {
        TaskArtifactVO vo = new TaskArtifactVO();
        vo.setId(a.getId());
        vo.setTaskId(a.getTaskId());
        vo.setTaskGoal(taskGoal);
        vo.setArtifactType(a.getArtifactType());
        vo.setContent(a.getContent());
        vo.setSchemaRef(a.getSchemaRef());
        vo.setRunId(a.getRunId());
        vo.setStatus(a.getStatus());
        vo.setRemark(a.getRemark());
        vo.setCreatedBy(a.getCreatedBy());
        vo.setCreatedAt(a.getCreatedAt() == null ? null : a.getCreatedAt().toString());
        vo.setUpdatedAt(a.getUpdatedAt() == null ? null : a.getUpdatedAt().toString());
        return vo;
    }

    @Override
    public void stop(Long id, CallerAuth auth) {
        AgentTask task = requireTask(id);
        requireTaskAccess(task, auth);
        cancelTask(task);
    }

    private void cancelTask(AgentTask task) {
        if (!TaskEnum.STATUS_RUNNING.equals(task.getStatus()) && !TaskEnum.STATUS_QUEUED.equals(task.getStatus())) {
            return;
        }
        // The external API has no request context (AuthInterceptor sets no identity for the /api/v1/api prefix):
        // cancel the run as the task creator, otherwise ChatRuntimeService.assertSessionOwnership throws FORBIDDEN;
        // once swallowed, the Redis cancel set is never written and the run cannot be stopped.
        runAsTaskTenant(task, () -> {
            try {
                if (task.getSessionId() != null && task.getRunId() != null) {
                    chatRuntimeService.stopRun(task.getSessionId(), task.getRunId());
                }
            } catch (Exception e) {
                log.warn("Failed to stop run for task {}: {}", task.getId(), e.getMessage());
            }
        });
        // DB-backed polling: no local future to cancel; a conditional update guarantees a single winner
        transitionToTerminal(task, TaskEnum.STATUS_CANCELLED, task.getResultJson());
    }

    private Long resolveSharedInstanceIdByBusinessType(String businessType, Long enterpriseRootId) {
        if (!StringUtils.hasText(businessType)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "businessType must not be empty");
        }
        if (enterpriseRootId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "enterprise root is required to resolve task instance");
        }
        Long instanceId = sharedInstanceMapper.selectEnabledInstanceId(
                enterpriseRootId, businessType, ResourceScope.ENTERPRISE,
                InstanceEnum.STATUS_ENABLED);
        if (instanceId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "no available enterprise shared instance for businessType");
        }
        return instanceId;
    }

    /**
     * Browser-extension compatibility gate.
     *
     * <p>The extension reports its installed version on the task SSE connection. When the
     * administrator has configured {@code plugin.min-extension-version}, tasks for the selected
     * execution device are rejected before any task/session row is created, so the caller gets a
     * clear "update the extension" error instead of a task that fails midway.
     *
     * <p>Only an explicitly selected target is checked ({@code OK}/{@code DEGRADED}). No online
     * extension ({@code EMPTY}) or multiple devices without a choice ({@code NEEDS_SELECTION})
     * keeps the previous behavior; those are separate failure modes.
     */
    private void assertExtensionVersion(String username) {
        String minVersion;
        try {
            minVersion = systemConfigSpi.get(SystemConfigKeys.PLUGIN_MIN_EXTENSION_VERSION);
        } catch (Exception e) {
            // Config lookup failure must not break task submission; treat it as "gate disabled".
            log.warn("Extension version gate skipped: failed to read {}: {}",
                    SystemConfigKeys.PLUGIN_MIN_EXTENSION_VERSION, e.getMessage());
            return;
        }
        if (!StringUtils.hasText(minVersion)) {
            return;
        }
        UserConnectionRegistry.Selection selection = userConnectionRegistry.pick(username);
        if (selection == null
                || (selection.state() != UserConnectionRegistry.SelectionState.OK
                && selection.state() != UserConnectionRegistry.SelectionState.DEGRADED)) {
            return;
        }
        // The desktop embedded browser reports the desktop app version, not an extension version; the
        // extension minimum-version gate must not reject browser tasks routed to it.
        if (BrowserExecutorSource.DESKTOP_EMBEDDED.equals(selection.target().source())) {
            return;
        }
        String currentVersion = selection.target().extensionVersion();
        if (VersionUtils.isAtLeast(currentVersion, minVersion)) {
            return;
        }
        String current = StringUtils.hasText(currentVersion) ? currentVersion : "unknown";
        log.warn("Extension version gate rejected task: user={} current={} required={}",
                username, current, minVersion);
        throw new BizException(TasksErrorCode.EXTENSION_VERSION_TOO_LOW,
                "Browser extension " + current + " is lower than required " + minVersion,
                "Update the browser extension to " + minVersion + " or later");
    }

    /** Resolves the caller identity: external (code+subject) is looked up via SSO, internal (admin UI) uses AuthContext; failure → 401. */
    private ResolvedIdentityVO resolveIdentity(CallerAuth auth) {
        if (StringUtils.hasText(auth.code()) && StringUtils.hasText(auth.subject())) {
            ResolvedIdentityVO identity = ssoIdentitySpi.resolveByCodeSubject(auth.code(), auth.subject());
            if (identity == null) {
                throw new BizException(CommonErrorCode.UNAUTHORIZED);
            }
            return identity;
        }
        String username = AuthContext.getUsername();
        if (username == null || username.isBlank()) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return ResolvedIdentityVO.of(AuthContext.getUserId(), username, AuthContext.getDisplayName());
    }

    private ExternalTenantContext resolveExternalTenant(CallerAuth auth, ResolvedIdentityVO identity) {
        boolean external = StringUtils.hasText(auth.code()) || StringUtils.hasText(auth.subject());
        if (!external) {
            return resolveInternalTenant();
        }
        ExternalTenantContext context = externalTenantResolver.resolveForCaller(
                auth.code(), identity.getAgentUserId());
        if (context == null || context.tenantId() == null || context.enterpriseRootId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant is not available for external tasks");
        }
        return context;
    }

    private ExternalTenantContext resolveInternalTenant() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        Long tenantId = TenantContext.get();
        if (tenantId == null && scope != null) {
            tenantId = scope.currentTenantId();
        }
        if (tenantId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Tenant context is required for internal tasks");
        }
        TaskTenantMetadata metadata = loadTenantMetadata(tenantId);
        String rawKind = scope != null && StringUtils.hasText(scope.tenantKind())
                ? scope.tenantKind()
                : metadata == null ? null : metadata.getTenantKind();
        String tenantKind = TenantKind.normalize(rawKind);
        if (tenantKind == null) {
            tenantKind = TenantKind.normalize(metadata == null ? null : metadata.getTenantKind());
        }
        Long enterpriseRootId = scope != null ? scope.rootEnterpriseId() : null;
        if (enterpriseRootId == null && metadata != null) {
            enterpriseRootId = metadata.getRootEnterpriseId();
        }
        if (enterpriseRootId == null && TenantKind.ENTERPRISE.equals(tenantKind)) {
            enterpriseRootId = tenantId;
        }
        if (enterpriseRootId == null) {
            enterpriseRootId = tenantId;
        }
        String code = metadata == null ? null : metadata.getCode();
        String name = metadata == null ? null : metadata.getName();
        return new ExternalTenantContext(tenantId, code, name,
                tenantKind == null ? TenantKind.ENTERPRISE : tenantKind, enterpriseRootId);
    }

    /** External callers can only access their own tasks, and the task's instance businessType must match; internal (admin) access is governed by RBAC + tenant. */
    private void requireTaskAccess(AgentTask task, CallerAuth auth) {
        boolean external = StringUtils.hasText(auth.code()) || StringUtils.hasText(auth.subject());
        if (!external) {
            if (!StringUtils.hasText(AuthContext.getUsername())) {
                throw new BizException(CommonErrorCode.UNAUTHORIZED);
            }
            return;
        }
        ResolvedIdentityVO identity = resolveIdentity(auth);
        if (!identity.getUsername().equals(task.getCreatedBy())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        ExternalTenantContext externalTenant = resolveExternalTenant(auth, identity);
        if (!Objects.equals(task.getTenantId(), externalTenant.tenantId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Task does not belong to the requested tenant");
        }
        if (StringUtils.hasText(auth.businessType()) && task.getInstanceId() != null) {
            InstanceVO instance = instanceSpi.getInstanceShared(task.getInstanceId());
            if (instance != null && StringUtils.hasText(instance.getBusinessType())
                    && !instance.getBusinessType().equals(auth.businessType())) {
                throw new BizException(CommonErrorCode.FORBIDDEN);
            }
        }
    }

    /** Per-replica @Scheduled sweep: claims due RUNNING tasks and runs one pollOnce for each (DB-backed, replicas are interchangeable). */
    @Scheduled(fixedDelayString = "${hri-ai.tasks.poll-interval:30s}")
    public void pollSweep() {
        // Scheduler threads are reused: clear any scope inherited from the previous task before querying.
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        LocalDateTime cutoff = LocalDateTime.now().minus(pollInterval);
        List<AgentTask> due = taskMapper.selectList(new LambdaQueryWrapper<AgentTask>()
                .eq(AgentTask::getStatus, TaskEnum.STATUS_RUNNING)
                .and(w -> w.isNull(AgentTask::getPolledAt).or().lt(AgentTask::getPolledAt, cutoff))
                .last("LIMIT 20"));
        for (AgentTask task : due) {
            if (!claimTask(task)) {
                continue; // another replica already claimed it
            }
            try {
                // The background scheduler thread has no request context: run as the task creator and tenant
                // so ownership checks pass and extract/refine runs are written into the same tenant.
                runAsTaskTenant(task, () -> pollOnce(task));
            } catch (Exception e) {
                log.warn("Poll task {} failed: {}", task.getId(), e.getMessage());
            }
        }
    }

    @Override
    public void wakeByRun(Long runId) {
        if (!eventWakeEnabled || runId == null || wakeExecutor == null) {
            return;
        }
        try {
            wakeExecutor.execute(() -> wakeRun(runId));
        } catch (Exception e) {
            log.warn("Task wake rejected: run={}, error={}", runId, e.getMessage());
        }
    }

    /** Polls the task bound to a completed run; retries briefly while the run row is not yet visible. */
    private void wakeRun(Long runId) {
        int attempts = Math.max(1, eventWakeRetries);
        for (int attempt = 0; attempt < attempts; attempt++) {
            WakeOutcome outcome = pollRunOnce(runId);
            if (outcome != WakeOutcome.RETRY) {
                return;
            }
            if (attempt + 1 < attempts && eventWakeDelayMs > 0) {
                try {
                    TimeUnit.MILLISECONDS.sleep(eventWakeDelayMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }

    private WakeOutcome pollRunOnce(Long runId) {
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        List<AgentTask> tasks = taskMapper.selectList(new LambdaQueryWrapper<AgentTask>()
                .eq(AgentTask::getRunId, runId)
                .eq(AgentTask::getStatus, TaskEnum.STATUS_RUNNING)
                .last("LIMIT 3"));
        if (tasks.isEmpty()) {
            return WakeOutcome.NO_TASK;
        }
        boolean retry = false;
        for (AgentTask task : tasks) {
            if (!claimTaskForEvent(task)) {
                continue; // another replica/thread already picked it up
            }
            try {
                boolean[] terminal = {false};
                runAsTaskTenant(task, () -> terminal[0] = pollOnce(task));
                if (!terminal[0]) {
                    retry = true;
                }
            } catch (Exception e) {
                retry = true;
                log.warn("Task {} wake poll failed: {}", task.getId(), e.getMessage());
            }
        }
        return retry ? WakeOutcome.RETRY : WakeOutcome.HANDLED;
    }

    /**
     * Claim for the event path: compare-and-set on the observed {@code polled_at} instead of the
     * sweep's time window, so an immediate wake is not rejected as "polled recently".
     */
    private boolean claimTaskForEvent(AgentTask task) {
        LambdaUpdateWrapper<AgentTask> wrapper = new LambdaUpdateWrapper<AgentTask>()
                .eq(AgentTask::getId, task.getId())
                .eq(AgentTask::getStatus, TaskEnum.STATUS_RUNNING);
        if (task.getPolledAt() == null) {
            wrapper.isNull(AgentTask::getPolledAt);
        } else {
            wrapper.eq(AgentTask::getPolledAt, task.getPolledAt());
        }
        wrapper.set(AgentTask::getPolledAt, LocalDateTime.now());
        return taskMapper.update(null, wrapper) > 0;
    }

    private enum WakeOutcome {
        NO_TASK,
        HANDLED,
        RETRY
    }

    /** Runs task-scoped work under the task's tenant; the external task API and scheduler have no request scope. */
    private void runAsTaskTenant(AgentTask task, Runnable action) {
        Long tenantId = task.getTenantId();
        String username = task.getCreatedBy();
        if (tenantId != null) {
            TaskTenantMetadata metadata = loadTenantMetadata(tenantId);
            TenantScope scope = buildTaskScope(
                    tenantId,
                    username,
                    metadata == null ? null : metadata.getTenantKind(),
                    metadata == null ? null : metadata.getRootEnterpriseId(),
                    metadata == null ? null : metadata.getPath(),
                    metadata == null ? null : metadata.getDepth());
            TenantScopeHolder.start(scope);
            TenantContext.set(tenantId);
        }
        try {
            if (username != null && !username.isBlank()) {
                applyOwnerIdentity(username);
            }
            AuthContext.setSuperAdmin(false);
            AuthContext.setPermissions(Set.of());
            action.run();
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    private TaskTenantMetadata loadTenantMetadata(Long tenantId) {
        if (tenantId == null || tenantMetadataMapper == null) {
            return null;
        }
        try {
            return tenantMetadataMapper.selectById(tenantId);
        } catch (Exception e) {
            log.warn("Failed to load tenant metadata for task: tenantId={}, error={}",
                    tenantId, e.getMessage());
            return null;
        }
    }

    private TenantScope buildTaskScope(Long tenantId, String username, String tenantKind,
                                       Long rootEnterpriseId, String path, Integer depth) {
        String normalizedKind = TenantKind.normalize(tenantKind);
        if (normalizedKind != null) {
            return TenantScope.tenantOnly(tenantId, username, normalizedKind,
                    rootEnterpriseId, path, depth);
        }
        return TenantScope.tenantOnly(tenantId, username);
    }

    /** Conditional-update claim: moves polled_at forward only when the task is still RUNNING and polled_at is stale; returns whether the claim succeeded (single winner). */
    private boolean claimTask(AgentTask task) {
        LocalDateTime cutoff = LocalDateTime.now().minus(pollInterval);
        int updated = taskMapper.update(null, new LambdaUpdateWrapper<AgentTask>()
                .eq(AgentTask::getId, task.getId())
                .eq(AgentTask::getStatus, TaskEnum.STATUS_RUNNING)
                .and(w -> w.isNull(AgentTask::getPolledAt).or().lt(AgentTask::getPolledAt, cutoff))
                .set(AgentTask::getPolledAt, LocalDateTime.now()));
        return updated > 0;
    }

    /**
     * Task timeout in seconds: the larger of the caller-provided value and the configured lower bound;
     * falls back to the configured default when unspecified.
     *
     * <p>Semantics changed: previously "caller value wins, unconditionally". A lower bound was added —
     * callers commonly pass 3600, but tasks have been measured running for 2h43m; under the old rule they
     * would be judged "task poll timeout" and their completed structured output discarded.
     *
     * <p><b>Shared downstream</b>: this method determines both the task liveness gate ({@code pollOnce})
     * and the MCP credential TTL (issued in {@code submit}), so the two are naturally consistent and a task
     * never keeps running after its credential expires.
     */
    long effectiveTimeoutSeconds(Integer taskTimeoutSeconds) {
        if (taskTimeoutSeconds == null) {
            return Math.max(defaultMaxPollSeconds, minTimeoutSeconds);
        }
        return Math.max(taskTimeoutSeconds, minTimeoutSeconds);
    }

    /** One polling round for a single task: timeout / run terminal state / phase advancement. */
    private boolean pollOnce(AgentTask task) {
        Long taskId = task.getId();
        long timeoutSeconds = effectiveTimeoutSeconds(task.getTaskTimeoutSeconds());
        if (task.getStartedAt() != null
                && Duration.between(task.getStartedAt(), LocalDateTime.now()).toMillis() > timeoutSeconds * 1000) {
            markTerminal(taskId, TaskEnum.STATUS_FAILED,
                    JsonUtils.toJson(TaskResultPayload.error("task poll timeout")));
            return true;
        }
        String phase = task.getPollPhase() == null ? PHASE_EXECUTE : task.getPollPhase();
        // Read the latest runId from the DB each time (execute→extract→refine updates it)
        AgentTask fresh = taskMapper.selectById(taskId);
        if (fresh == null || fresh.getRunId() == null) {
            markTerminal(taskId, TaskEnum.STATUS_FAILED,
                    JsonUtils.toJson(TaskResultPayload.error("run not found")));
            return true;
        }
        Long currentRunId = fresh.getRunId();
        RunVO run = runSpi.getRun(currentRunId);
        if (run == null) {
            markTerminal(taskId, TaskEnum.STATUS_FAILED,
                    JsonUtils.toJson(TaskResultPayload.error("run not found")));
            return true;
        }
        String rs = run.getStatus();
        if (TaskEnum.STATUS_FAILED.equals(rs) || TaskEnum.STATUS_CANCELLED.equals(rs)) {
            markTerminal(taskId, TaskEnum.STATUS_FAILED.equals(rs)
                    ? TaskEnum.STATUS_FAILED : TaskEnum.STATUS_CANCELLED, replyJson(run));
            return true;
        }
        if (!TaskEnum.STATUS_COMPLETED.equals(rs)) {
            return false; // still running; wait for the next round
        }
        return handleCompletedPhase(fresh, phase, currentRunId, run);
    }

    /**
     * Handles completion of a phase's run.
     *
     * @return true if the task is already terminal, so the caller should stop polling
     */
    private boolean handleCompletedPhase(AgentTask task, String phase, Long currentRunId, RunVO run) {
        switch (phase) {
            case PHASE_EXECUTE -> {
                // Hit the loop cap and was <b>actually truncated</b> (still calling tools in the last round)
                // → treat it as an execution failure and do not enter the extraction phase.
                // Note that loopCapped is now only set in SessionRunner's tool-round finalization branch; the
                // model delivering an answer in the last round (COMPLETE branch) no longer sets it, otherwise a
                // normal completion would be misjudged as a partial result and its output discarded.
                if (Boolean.TRUE.equals(run.getLoopCapped())) {
                    log.warn("Task {} execute run {} hit loop cap, failing task", task.getId(), currentRunId);
                    // Must include the run's actual output: the run has usually written a structured conclusion
                    // (even a self-declared interruption with status=INCOMPLETE), and returning only {"error": ...}
                    // leaves the caller unable to see what the model did or where it got stuck — production tasks
                    // 360/362 received only an unrelated error string exactly this way.
                    markTerminalWithRemark(task.getId(), TaskEnum.STATUS_FAILED,
                            replyJson(run), REASON_LOOP_LIMIT);
                    return true;
                }
                // No contract (expectedOutput not configured) → keep the previous behavior and finish directly
                if (!StringUtils.hasText(task.getExpectedOutputJson())) {
                    markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED, replyJson(run));
                    return true;
                }
                log.info("Task {} first run completed, starting contract extraction", task.getId());
                startExtraction(task, run);
                return false;
            }
            case PHASE_EXTRACT, PHASE_REFINE -> {
                String content = run.getAssistantReply();
                AgentTask fresh = taskMapper.selectById(task.getId());
                String schema = fresh == null ? null : fresh.getExpectedOutputJson();
                if (!StringUtils.hasText(content)) {
                    log.warn("Task {} {} reply empty, falling back", task.getId(), phase);
                    markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED,
                            replyJson(runSpi.getRun(fresh != null && fresh.getRunId() != null ? fresh.getRunId() : currentRunId)));
                    return true;
                }
                java.util.List<String> errors = contractValidator.validate(schema, content);
                if (errors.isEmpty()) {
                    log.info("Task {} {} output passed contract validation", task.getId(), phase);
                    saveArtifact(task.getId(), phase.equals(PHASE_REFINE) ? PHASE_REFINE : PHASE_EXTRACT, content, schema, currentRunId);
                    markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED, content);
                    return true;
                }
                // Extraction failed → one refine round; refine failed → no more retries, fall back
                if (phase.equals(PHASE_EXTRACT)) {
                    log.warn("Task {} extract output invalid ({}), starting refine", task.getId(), errors.size());
                    startRefine(task, content, errors);
                    return false;
                }
                log.warn("Task {} refine output still invalid ({}), falling back", task.getId(), errors.size());
                markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED, JsonUtils.toJson(TaskResultPayload.reply(content)));
                return true;
            }
            default -> {
                markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED, replyJson(run));
                return true;
            }
        }
    }

    /** Starts the second "structured extraction" run (same session). */
    private void startExtraction(AgentTask task, RunVO executeRun) {
        String message = buildExtractionPrompt(task.getExpectedOutputJson(), null);
        Long extractRunId = fireFollowUpRun(task, message);
        if (extractRunId == null) {
            log.warn("Task {} extraction run not created, falling back to execute reply", task.getId());
            markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED, replyJson(executeRun));
            return;
        }
        task.setPollPhase(PHASE_EXTRACT);
        task.setRunId(extractRunId);
        taskMapper.updateById(task);
        log.info("Task {} extraction run {} started", task.getId(), extractRunId);
    }

    /** Starts the third "refine" run (injects validation error details). */
    private void startRefine(AgentTask task, String invalidContent, java.util.List<String> errors) {
        String message = buildExtractionPrompt(task.getExpectedOutputJson(), errors);
        Long refineRunId = fireFollowUpRun(task, message);
        if (refineRunId == null) {
            log.warn("Task {} refine run not created, falling back to invalid extract content", task.getId());
            markTerminal(task.getId(), TaskEnum.STATUS_COMPLETED, JsonUtils.toJson(TaskResultPayload.reply(invalidContent)));
            return;
        }
        task.setPollPhase(PHASE_REFINE);
        task.setRunId(refineRunId);
        taskMapper.updateById(task);
        log.info("Task {} refine run {} started", task.getId(), refineRunId);
    }

    /** Restores the owner's username and user id for background task runs. */
    private void applyOwnerIdentity(String username) {
        if (username == null || username.isBlank()) {
            return;
        }
        AuthContext.setUsername(username);
        if (userSpi == null) {
            return;
        }
        try {
            Long userId = userSpi.findUserIdByUsername(username);
            if (userId != null) {
                AuthContext.setUserId(userId);
            }
        } catch (RuntimeException e) {
            log.warn("Failed to resolve task owner userId: username={}, error={}", username, e.getMessage());
        }
    }

    /** Starts a new run in the same session (for extraction/refine), returning the new runId; null on error. */
    private Long fireFollowUpRun(AgentTask task, String message) {
        try {
            if (task.getSessionId() == null) {
                return null;
            }
            // The background scheduler thread has no request context: start as the task creator to satisfy session ownership checks
            applyOwnerIdentity(task.getCreatedBy());
            AuthContext.setSuperAdmin(false);
            SendMessageDTO send = new SendMessageDTO();
            send.setMessage(message);
            send.setNoClarification(true);
            TaskLoopLimitHolder.set(propertiesTaskLoopLimit());
            ChatMessageResponseVO resp;
            try {
                resp = chatRuntimeService.chat(task.getSessionId(), send);
            } finally {
                TaskLoopLimitHolder.clear();
            }
            return resp == null ? null : resp.getRunId();
        } catch (Exception e) {
            log.warn("Task {} follow-up run failed: {}", task.getId(), e.getMessage());
            return null;
        } finally {
            com.buukle.agent.common.context.AuthContext.clear();
        }
    }

    /** Extraction/refine prompt: strict contract (no code blocks, no explanation, no tool calls) + schema; refine also appends validation error details. */
    private String buildExtractionPrompt(String schema, java.util.List<String> errors) {
        StringBuilder sb = new StringBuilder();
        sb.append(errors == null || errors.isEmpty() ? MSG_EXTRACT_HEADER : MSG_REFINE_HEADER);
        if (schema != null) {
            sb.append(schema);
        }
        if (errors != null && !errors.isEmpty()) {
            sb.append("\n\n[VALIDATION ERRORS]\n");
            errors.forEach(e -> sb.append("- ").append(e).append('\n'));
        }
        sb.append(MSG_EXTRACT_RULES);
        return sb.toString();
    }

    /** Persists the contract artifact (resultJson takes content directly). */
    private void saveArtifact(Long taskId, String phase, String content, String schema, Long runId) {
        try {
            AgentTaskArtifact artifact = new AgentTaskArtifact();
            artifact.setTaskId(taskId);
            artifact.setArtifactType(ARTIFACT_TYPE_TASK_CONTRACT);
            artifact.setContent(content);
            artifact.setSchemaRef(schema);
            artifact.setRunId(runId);
            artifact.setRemark("phase=" + phase);
            artifactMapper.insert(artifact);
            log.info("Task {} artifact saved (phase={}, run={})", taskId, phase, runId);
        } catch (Exception e) {
            log.warn("Task {} artifact persist failed: {}", taskId, e.getMessage());
        }
    }

    private void markTaskFailed(Long taskId, String error) {
        AgentTask task = taskMapper.selectById(taskId);
        if (task == null) {
            return;
        }
        transitionToTerminal(task, TaskEnum.STATUS_FAILED,
                JsonUtils.toJson(TaskResultPayload.error(error)));
    }

    private void markTerminal(Long taskId, String status, String resultJson) {
        AgentTask task = taskMapper.selectById(taskId);
        if (task == null) {
            return;
        }
        transitionToTerminal(task, status, resultJson);
    }

    /**
     * Terminal state + human-readable reason. {@code remark} is sent to the caller with the callback
     * ({@code TaskCallbackBody.remark}); previously all 153 production tasks had an empty remark, so the
     * caller received no readable failure explanation.
     */
    private void markTerminalWithRemark(Long taskId, String status, String resultJson, String remark) {
        AgentTask task = taskMapper.selectById(taskId);
        if (task == null) {
            return;
        }
        if (isTerminal(task.getStatus())) {
            return;
        }
        // Same "conditional update guarantees a single winner across replicas" semantics as transitionToTerminal
        int updated = taskMapper.update(null, new LambdaUpdateWrapper<AgentTask>()
                .eq(AgentTask::getId, task.getId())
                .in(AgentTask::getStatus, TaskEnum.STATUS_RUNNING, TaskEnum.STATUS_QUEUED)
                .set(AgentTask::getStatus, status)
                .set(AgentTask::getRemark, remark)
                .set(AgentTask::getResultJson, resultJson));
        if (updated > 0) {
            task.setStatus(status);
            task.setRemark(remark);
            task.setResultJson(resultJson);
            afterTerminal(task);
        }
    }

    private void transitionToTerminal(AgentTask task, String status, String resultJson) {
        if (isTerminal(task.getStatus())) {
            return;
        }
        // Conditional update guarantees a single winner across replicas; only the winner triggers notifyTerminal once
        int updated = taskMapper.update(null, new LambdaUpdateWrapper<AgentTask>()
                .eq(AgentTask::getId, task.getId())
                .in(AgentTask::getStatus, TaskEnum.STATUS_RUNNING, TaskEnum.STATUS_QUEUED)
                .set(AgentTask::getStatus, status)
                .set(AgentTask::getResultJson, resultJson));
        if (updated > 0) {
            task.setStatus(status);
            task.setResultJson(resultJson);
            afterTerminal(task);
        }
    }

    /** Post-terminal cleanup: evict the credential + send the callback. Shared by transitionToTerminal / markTerminalWithRemark. */
    private void afterTerminal(AgentTask task) {
        // The task is terminal: the credential has no reason to exist, so evict it immediately instead of waiting for the TTL.
        // Placed before notifyTerminal so cleanup completes even if the callback times out or throws.
        taskMcpCredentialStore.evict(task.getSessionId());
        taskCallbackService.notifyTerminal(task);
    }

    private boolean isTerminal(String status) {
        return TaskEnum.STATUS_COMPLETED.equals(status)
                || TaskEnum.STATUS_FAILED.equals(status)
                || TaskEnum.STATUS_CANCELLED.equals(status);
    }

    private String replyJson(RunVO run) {
        String reply = run.getAssistantReply();
        return JsonUtils.toJson(TaskResultPayload.reply(reply));
    }

    private String titleOf(String goal) {
        String title = goal == null ? "" : goal.trim();
        return title.length() > MAX_TITLE_LENGTH ? title.substring(0, MAX_TITLE_LENGTH) : title;
    }

    /** Higher loop limit for task runs (falls back to the default maxLoopCount when the config is absent). */
    private Integer propertiesTaskLoopLimit() {
        return runtimeProperties.getRunner().getTaskMaxLoopCount();
    }

    /** Assembles the task prompt: autonomous-mode instruction + goal + config + expected-output schema; forbids questions and requires strict schema-conformant structured output. */
    private String buildPrompt(CreateTaskDTO dto) {
        StringBuilder sb = new StringBuilder(MSG_AUTONOMOUS_HEADER);
        if (dto.getGoal() != null) {
            sb.append(dto.getGoal());
        }
        if (dto.getConfig() != null && !dto.getConfig().isEmpty()) {
            // Task config is rendered as Markdown rather than JSON: config holds instructions for the model to
            // execute, and JSON braces/quotes make the model read it as data; long-form rules are also harder to
            // follow as instructions.
            Map<String, Object> configMap = JsonUtils.getMapper().convertValue(dto.getConfig(),
                    new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {
                    });
            sb.append(MSG_TASK_CONFIG_HEADER).append(MarkdownRenderer.renderConfig(configMap));
        }
        if (dto.getExpectedOutput() != null && !dto.getExpectedOutput().isEmpty()) {
            sb.append(MSG_EXPECTED_OUTPUT_HEADER).append(JsonUtils.toJson(dto.getExpectedOutput()));
        }
        sb.append(MSG_STRICT_RETURN);
        return sb.toString();
    }

    private AgentTask requireTask(Long id) {
        AgentTask task = taskMapper.selectById(id);
        if (task == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Task not found: " + id);
        }
        return task;
    }

    private TaskVO toVO(AgentTask t) {
        TaskVO vo = new TaskVO();
        vo.setId(t.getId());
        vo.setGoal(t.getGoal());
        vo.setStatus(t.getStatus());
        vo.setInstanceId(t.getInstanceId());
        vo.setSessionId(t.getSessionId());
        vo.setRunId(t.getRunId());
        vo.setContextJson(t.getContextJson());
        vo.setExpectedOutputJson(t.getExpectedOutputJson());
        vo.setConfig(t.getConfig());
        vo.setResultJson(t.getResultJson());
        vo.setRemark(t.getRemark());
        vo.setCallbackUrl(t.getCallbackUrl());
        vo.setCreatedAt(t.getCreatedAt() == null ? null : t.getCreatedAt().toString());
        vo.setUpdatedAt(t.getUpdatedAt() == null ? null : t.getUpdatedAt().toString());
        return vo;
    }

    private void fillDisplayNames(List<TaskVO> records) {
        if (records == null || records.isEmpty()) {
            return;
        }
        List<Long> instanceIds = records.stream()
                .map(TaskVO::getInstanceId).filter(Objects::nonNull).distinct().toList();
        if (!instanceIds.isEmpty()) {
            try {
                KeyedList<Long, String> names = instanceSpi.instanceNames(instanceIds);
                if (names != null) {
                    for (TaskVO vo : records) {
                        vo.setInstanceName(names.get(vo.getInstanceId()));
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to resolve task instance names: {}", e.getMessage());
            }
        }
        List<Long> sessionIds = records.stream()
                .map(TaskVO::getSessionId).filter(Objects::nonNull).distinct().toList();
        if (!sessionIds.isEmpty()) {
            try {
                KeyedList<Long, String> titles = sessionSpi.sessionTitles(sessionIds);
                if (titles != null) {
                    for (TaskVO vo : records) {
                        vo.setSessionTitle(titles.get(vo.getSessionId()));
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to resolve task session titles: {}", e.getMessage());
            }
        }
    }
}
