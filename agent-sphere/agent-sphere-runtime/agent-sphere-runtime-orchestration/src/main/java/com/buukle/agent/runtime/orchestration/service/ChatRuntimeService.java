package com.buukle.agent.runtime.orchestration.service;


import com.buukle.agent.instance.dtvo.enums.RunType;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.buukle.agent.common.constant.ActiveInputMode;
import com.buukle.agent.common.constant.RunMode;
import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.common.event.SessionRunLoopExitedEvent;
import com.buukle.agent.common.event.SuspensionReadyEvent;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.mcp.SessionUserTokenStore;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.security.SessionAccessPolicy;
import com.buukle.agent.instance.domain.AgentPendingClarification;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.dto.AdmitInputMessageDTO;
import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.dto.ResolveClarificationsDTO;
import com.buukle.agent.instance.dtvo.dto.SendMessageDTO;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.dtvo.enums.TimelineKind;
import com.buukle.agent.instance.dtvo.enums.TimelineState;
import com.buukle.agent.instance.dtvo.vo.ClarificationAnswerPayloadVO;
import com.buukle.agent.instance.dtvo.vo.ClarificationVO;
import com.buukle.agent.instance.dtvo.vo.ActiveInputModeVO;
import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionInputMessageVO;
import com.buukle.agent.instance.dtvo.vo.SessionRuntimeStateVO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.repository.AgentPendingClarificationMapper;
import com.buukle.agent.instance.spi.ActiveInputModeSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.kernel.constants.ChatClarification;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.constants.RuntimeEventTypeConstant;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import com.buukle.agent.runtime.kernel.service.ReasoningEffortResolver;
import com.buukle.agent.runtime.kernel.port.vo.ClarificationStatus;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.runtime.kernel.port.vo.ToolCallStatus;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.PreparedAttachment;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.kernel.runner.SessionRunner;
import com.buukle.agent.runtime.kernel.service.ToolApprovalService;
import com.buukle.agent.runtime.orchestration.constants.ChatConstant;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ReasoningCapabilityVO;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.runtime.orchestration.pipeline.RuntimeValidator;
import com.buukle.agent.runtime.orchestration.pipeline.ValidationResult;
import com.buukle.agent.runtime.orchestration.handler.TimelineRecorder;
import com.buukle.agent.util.TextSanitizer;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChatRuntimeService {

    private final RuntimeOrchestrator orchestrator;
    private final RunSpi runSpi;
    private final SessionSpi sessionSpi;
    private final UserSpi userSpi;
    private final ApplicationEventPublisher eventPublisher;
    private final AgentPendingClarificationMapper clarificationMapper;
    private final SessionRunner sessionRunner;
    private final TimelineRecorder timelineRecorder;
    private final ChatAttachmentService chatAttachmentService;
    /** When stopping a run parked in WAITING, cancel its un-woken wait records so the waker cannot resume a run that was already stopped. */
    private final PendingWaitSpi pendingWaitSpi;
    private final ToolApprovalService toolApprovalService;
    private final SessionInputManager inputManager;
    private final RuntimeValidator runtimeValidator;
    private final ReasoningEffortResolver reasoningEffortResolver;
    private final LlmRequestConfigurer llmRequestConfigurer;
    private final CompactionService compactionService;
    /** Captures the caller token on the request thread so background MCP calls can forward it. */
    private final SessionUserTokenStore sessionUserTokenStore;
    private final BackgroundJobSpi backgroundJobSpi;
    private final ActiveInputModeSpi activeInputModeSpi;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private RunSuspensionSpi runSuspensionSpi;

    public ChatMessageResponseVO chat(Long sessionId, SendMessageDTO dto) {
        log.info("Chat request: sessionId={}, message={}", sessionId, dto.getMessage());
        assertMessageOrAttachment(dto);
        assertWritable(sessionId);
        sessionSpi.assertSurfaceAllowed(sessionId);
        if (dto.getDeviceConnectionId() != null) {
            sessionSpi.updateDeviceConnection(sessionId, dto.getDeviceConnectionId());
        }

        RunVO active = runSpi.findActiveRun(sessionId);
        ActiveInputModeVO resolvedMode = activeInputModeSpi.resolve(sessionId, null, AuthContext.getUserId());
        ActiveInputMode mode = ActiveInputMode.resolve(resolvedMode.getEffectiveMode());
        if (active != null) {
            List<RunAttachment> attachments = toRunAttachments(chatAttachmentService.resolve(dto.getAttachmentKeys()));
            String messageId = UUID.randomUUID().toString();
            String runMode = dto.getRunMode() != null && !dto.getRunMode().isBlank()
                    ? RunMode.from(dto.getRunMode()).name() : null;
            AdmitInputMessageDTO admit = new AdmitInputMessageDTO();
            admit.setSessionId(sessionId);
            admit.setMessageId(messageId);
            admit.setAnchorRunId(active.getId());
            admit.setSource(com.buukle.agent.instance.dtvo.enums.InputMessageSource.USER.name());
            admit.setMode(mode.name());
            admit.setText(dto.getMessage() != null ? dto.getMessage() : "");
            admit.setAttachments(attachments);
            admit.setModelRouteId(dto.getModelRouteId());
            admit.setReasoningEffort(dto.getReasoningEffort());
            admit.setRunMode(runMode);
            admit.setDeviceConnectionId(dto.getDeviceConnectionId());
            admit.setNoClarification(dto.getNoClarification());
            SessionInputMessageVO admitted = inputManager.admitUserInput(admit);
            sessionSpi.touchSession(sessionId);

            if (mode == ActiveInputMode.INTERRUPT) {
                inputManager.cancelPending(sessionId, "SUPERSEDED", messageId);
                boolean parked = RunStatus.AWAITING_USER.name().equals(active.getStatus())
                        || RunStatus.WAITING.name().equals(active.getStatus());
                stopRunInternal(sessionId, active.getId());
                if (parked) {
                    // Parked runs have no coordinator loop to emit SessionRunLoopExitedEvent.
                    eventPublisher.publishEvent(new SessionRunLoopExitedEvent(sessionId));
                }
                ChatMessageResponseVO interrupting = new ChatMessageResponseVO();
                interrupting.setRunId(active.getId());
                interrupting.setStatus(ChatConstant.RESPONSE_STATUS_INTERRUPTING);
                interrupting.setQueueId(admitted.getMessageId());
                interrupting.setMessageId(admitted.getMessageId());
                interrupting.setMode(mode.name());
                interrupting.setTimelineSeq(admitted.getTimelineSeq());
                return interrupting;
            }

            ChatMessageResponseVO queued = new ChatMessageResponseVO();
            queued.setRunId(active.getId());
            queued.setStatus(ChatConstant.RESPONSE_STATUS_QUEUED);
            queued.setQueueId(admitted.getMessageId());
            queued.setMessageId(admitted.getMessageId());
            queued.setMode(mode.name());
            queued.setTimelineSeq(admitted.getTimelineSeq());
            return queued;
        }

        // No active run but earlier deferred messages are still waiting for the dispatcher:
        // preserve ordering instead of jumping ahead with the new message.
        if (inputManager.hasAnyPending(sessionId)) {
            if (mode == ActiveInputMode.INTERRUPT) {
                inputManager.cancelPending(sessionId, "SUPERSEDED", null);
            } else {
                String messageId = UUID.randomUUID().toString();
                AdmitInputMessageDTO admit = new AdmitInputMessageDTO();
                admit.setSessionId(sessionId);
                admit.setMessageId(messageId);
                admit.setSource(com.buukle.agent.instance.dtvo.enums.InputMessageSource.USER.name());
                admit.setMode(mode.name());
                admit.setText(dto.getMessage() != null ? dto.getMessage() : "");
                admit.setAttachments(toRunAttachments(chatAttachmentService.resolve(dto.getAttachmentKeys())));
                admit.setModelRouteId(dto.getModelRouteId());
                admit.setReasoningEffort(dto.getReasoningEffort());
                admit.setRunMode(dto.getRunMode() != null && !dto.getRunMode().isBlank()
                        ? RunMode.from(dto.getRunMode()).name() : null);
                admit.setDeviceConnectionId(dto.getDeviceConnectionId());
                admit.setNoClarification(dto.getNoClarification());
                SessionInputMessageVO admitted = inputManager.admitUserInput(admit);
                sessionSpi.touchSession(sessionId);
                eventPublisher.publishEvent(new SessionRunLoopExitedEvent(sessionId));
                ChatMessageResponseVO queued = new ChatMessageResponseVO();
                queued.setStatus(ChatConstant.RESPONSE_STATUS_QUEUED);
                queued.setQueueId(admitted.getMessageId());
                queued.setMessageId(admitted.getMessageId());
                queued.setMode(mode.name());
                queued.setTimelineSeq(admitted.getTimelineSeq());
                return queued;
            }
        }

        RunVO run = createRun(sessionId, dto);
        startRun(run, sessionId, dto, false);

        // Unified Timeline: record the user message row (the body is resolved per run at read time)
        try {
            timelineRecorder.record(sessionId, run.getId(), TimelineKind.USER.getCode(), null,
                TimelineState.COMPLETED.getCode(), null, run.getId(), null, null, null, null);
        } catch (Exception e) {
            log.warn("Timeline user row failed: {}", e.getMessage());
        }

        ChatMessageResponseVO response = new ChatMessageResponseVO();
        response.setRunId(run.getId());
        response.setStatus(ChatConstant.RESPONSE_STATUS_PROCESSING);
        return response;
    }

    /**
     * Create a run (including delivery mode / session ownership checks) without emitting events; the caller uses the returned runId to register the stream, then calls {@link #startRun}.
     */
    public RunVO createRun(Long sessionId, SendMessageDTO dto) {
        assertWritable(sessionId);
        // Source surface (console / widget) switch: stop the conversation when the instance has disabled that source.
        // The task path is an internal server call without a source; SessionSurfaceHolder.current() returns INTERNAL → allowed.
        sessionSpi.assertSurfaceAllowed(sessionId);
        sessionSpi.touchSession(sessionId);
        // Background tool calls run on virtual threads without AuthContext; persist the caller token
        // with the session so user-scoped MCP calls can forward it later.
        sessionUserTokenStore.put(sessionId, AuthContext.getToken());
        SessionVO session = sessionSpi.getSession(sessionId);
        CreateRunDTO createRunDTO = new CreateRunDTO();
        createRunDTO.setSessionId(sessionId);
        createRunDTO.setThreadId(dto.getThreadId());
        createRunDTO.setRunMode(RunMode.from(
                dto.getRunMode() != null ? dto.getRunMode() : session.getRunMode()).name());
        createRunDTO.setUserMessage(TextSanitizer.sanitize(dto.getMessage()));
        createRunDTO.setType(RunType.AUTO);
        createRunDTO.setNoClarification(dto.getNoClarification());
        createRunDTO.setAttachments(resolveRunAttachments(dto));
        createRunDTO.setReasoningEffort(dto.getReasoningEffort());
        RunVO run = runSpi.createRun(createRunDTO);
        if (dto.getDelivery() != null) {
            run.setDelivery(dto.getDelivery());
        }
        log.info("Run created: runId={}, type={}", run.getId(), run.getType());
        return run;
    }

    /** Attachment references persisted with the run (only fileKey+contentType; bytes stay in agent_file_store) for Timeline display. */
    private List<RunAttachment> resolveRunAttachments(SendMessageDTO dto) {
        if (dto.getAttachmentKeys() == null || dto.getAttachmentKeys().isEmpty()) {
            return java.util.Collections.emptyList();
        }
        return chatAttachmentService.resolve(dto.getAttachmentKeys()).stream()
                .map(a -> new RunAttachment(a.fileKey(), a.contentType()))
                .toList();
    }

    /** Message and attachments cannot both be empty (image-only sends allow empty text). */
    private static void assertMessageOrAttachment(SendMessageDTO dto) {
        boolean blankMessage = dto.getMessage() == null || dto.getMessage().isBlank();
        boolean hasAttachment = dto.getAttachmentKeys() != null && !dto.getAttachmentKeys().isEmpty();
        if (blankMessage && !hasAttachment) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Message and attachments cannot both be empty");
        }
    }

    /**
     * Publish RUN_STARTED (PENDING) and start the runner asynchronously.
     */
    public void startRun(RunVO run, Long sessionId, SendMessageDTO dto, boolean isClarificationResume) {
        eventPublisher.publishEvent(new RuntimeEventVO(
                RunStatus.PENDING,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(run.getId())
                        .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId()).build()));

        orchestrator.asyncHandleUserMessage(run, sessionId, dto.getMessage(), dto.getModelRouteId(),
                isClarificationResume, chatAttachmentService.resolve(dto.getAttachmentKeys()));
        log.info("Async execution started for runId={}", run.getId());
    }

    /** Artifact for a time-based wait resume (unchanged historical shape). */
    private static String waitResumeArtifact(PendingWaitVO wait) {
        long nowMs = System.currentTimeMillis();
        return "{\"status\":\"waiting\",\"elapsed_ms\":" + wait.getWaitMs()
                + ",\"resumed_at\":\"" + java.time.LocalDateTime.now() + "\""
                + ",\"resumed_at_ms\":" + nowMs + "}";
    }

    /**
     * Applies a suspension that the dispatcher already claimed (run is RESUMING with a fresh fence).
     * The suspension stays CLAIMED until the runtime actually assembles the resumed turn and calls markApplied.
     */
    public void applySuspensionResume(com.buukle.agent.instance.dtvo.vo.RunSuspensionVO suspension,
                                      PendingWaitVO wait) {
        if (suspension == null || wait == null) {
            throw new IllegalArgumentException("suspension and wait are required");
        }
        TenantUtil.stop();
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        Long sessionId = suspension.getSessionId();
        Long runId = suspension.getRunId();
        if (sessionRunner.isRunCancelled(runId) || sessionRunner.isSessionCancelled(sessionId)) {
            if (runSuspensionSpi != null) {
                runSuspensionSpi.cancelOpenForRun(runId, "cancelled before resume");
            }
            throw new IllegalStateException("run cancelled before suspension resume");
        }
        RunVO run = runSpi.getRun(runId);
        if (run == null) {
            throw new IllegalStateException("run missing for suspension resume: " + runId);
        }
        String createdBy = run.getCreatedBy();
        boolean ctx = createdBy != null && !createdBy.isBlank();
        if (run.getTenantId() != null) {
            TenantContext.set(run.getTenantId());
            TenantScopeHolder.start(TenantScope.tenantOnly(run.getTenantId(), createdBy));
        }
        if (ctx) {
            applyOwnerIdentity(createdBy);
        }
        try {
            sessionSpi.touchSession(sessionId);
            long timeoutMs = wait.getWaitMs() == null ? 0L : wait.getWaitMs();
            boolean llmRetry = WaitConstants.KIND_LLM_RETRY.equals(wait.getKind());
            boolean clarification = WaitConstants.KIND_CLARIFICATION.equals(wait.getKind());
            boolean toolApproval = WaitConstants.KIND_TOOL_APPROVAL.equals(wait.getKind());
            recordSiblingWaitTools(suspension, wait, sessionId, runId);
            if (llmRetry) {
                orchestrator.asyncResumeForRetry(run, sessionId,
                        suspension.getId(), suspension.getExecutionFence());
            } else if (clarification) {
                String response = wait.getResultJson() == null ? "" : wait.getResultJson();
                orchestrator.asyncHandleSuspensionResume(run, sessionId,
                        ChatClarification.CLARIFICATION_RESUME_PREFIX + response,
                        run.getModelRouteId(), true, List.of(),
                        suspension.getId(), suspension.getExecutionFence());
            } else if (toolApproval) {
                String approvalId = wait.getReason() == null ? "" : wait.getReason();
                orchestrator.asyncResumeToolApproval(run, sessionId, approvalId,
                        suspension.getId(), suspension.getExecutionFence());
            } else {
                recordWaitToolSucceeded(wait, sessionId, runId, waitResumeArtifact(wait), suspension.getExecutionFence());
                orchestrator.asyncHandleSuspensionResume(run, sessionId,
                        WaitConstants.WAIT_RESUME_PREFIX + timeoutMs + "ms elapsed.",
                        run.getModelRouteId(), true, List.of(),
                        suspension.getId(), suspension.getExecutionFence());
            }
            if (llmRetry) {
                TimelineRecorder.RunStatusRow row = timelineRecorder.markRetryResumed(sessionId, runId);
                if (row != null) {
                    eventPublisher.publishEvent(new RuntimeEventVO(RunStatus.RUNNING,
                            RuntimeEventDataVO.builder()
                                    .sessionId(sessionId)
                                    .runId(runId)
                                    .executionFence(suspension.getExecutionFence())
                                    .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + runId)
                                    .seq(row.seq())
                                    .kind(TimelineKind.RUN_STATUS.getCode())
                                    .statusTitle(row.title())
                                    .status(RunStatus.RUNNING.value()).build()));
                }
            } else if (!clarification && !toolApproval) {
                timelineRecorder.markWaitResumed(sessionId, runId, timeoutMs);
            }
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            if (ctx) {
                AuthContext.clear();
            }
        }
    }

    /**
     * Completes sibling wait/job tool calls in the same suspension batch:
     * ALL fills each resolved sibling's real result; ANY marks the losing siblings superseded.
     */
    private void recordSiblingWaitTools(com.buukle.agent.instance.dtvo.vo.RunSuspensionVO suspension,
                                        PendingWaitVO trigger, Long sessionId, Long runId) {
        if (pendingWaitSpi == null || suspension == null || suspension.getId() == null || trigger == null) {
            return;
        }
        boolean joinAll = com.buukle.agent.common.constant.RunSuspensionConstants.JOIN_ALL
                .equalsIgnoreCase(suspension.getJoinPolicy());
        List<PendingWaitVO> conditions;
        try {
            conditions = pendingWaitSpi.listBySuspension(suspension.getId());
        } catch (Exception e) {
            log.warn("Failed to list sibling suspension conditions: suspensionId={} error={}",
                    suspension.getId(), e.getMessage());
            return;
        }
        if (conditions == null || conditions.isEmpty()) {
            return;
        }
        for (PendingWaitVO condition : conditions) {
            if (condition == null || Objects.equals(condition.getId(), trigger.getId())) {
                continue;
            }
            if (!WaitConstants.KIND_WAIT.equals(condition.getKind())) {
                continue;
            }
            if (condition.getCallId() == null || condition.getCallId().isBlank()
                    || Objects.equals(condition.getCallId(), trigger.getCallId())) {
                continue;
            }
            String artifact = joinAll && WaitConstants.READY_STATUS.equals(condition.getStatus())
                    ? waitResumeArtifact(condition)
                    : WaitConstants.SUPERSEDED_RESULT;
            try {
                eventPublisher.publishEvent(new RuntimeEventVO(ToolCallStatus.SUCCEEDED,
                        RuntimeEventDataVO.builder()
                                .sessionId(sessionId)
                                .runId(runId)
                                .executionFence(suspension.getExecutionFence())
                                .toolName(WaitConstants.TOOL_NAME)
                                .displayNameCn(WaitConstants.DISPLAY_NAME_CN)
                                .displayNameEn(WaitConstants.DISPLAY_NAME)
                                .artifact(artifact)
                                .compressEnabled(true)
                                .publishId(RuntimeEventTypeConstant.PUBLISH_ID_TOOL + condition.getCallId()).build()));
            } catch (Exception e) {
                log.warn("Failed to record sibling wait child result: waitId={} runId={} error={}",
                        condition.getId(), runId, e.getMessage());
            }
        }
    }

    /** Record the success result of that wait tool call; failures only warn and do not affect the resume outcome. */
    private boolean recordWaitToolSucceeded(PendingWaitVO wait, Long sessionId, Long runId, String artifact, Long executionFence) {
        if (wait.getCallId() == null || wait.getCallId().isBlank()) {
            return false;
        }
        try {
            eventPublisher.publishEvent(new RuntimeEventVO(ToolCallStatus.SUCCEEDED,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(runId)
                            .executionFence(executionFence)
                            .toolName(WaitConstants.TOOL_NAME)
                            .displayNameCn(WaitConstants.DISPLAY_NAME_CN)
                            .displayNameEn(WaitConstants.DISPLAY_NAME)
                            .artifact(artifact)
                            .compressEnabled(true)
                            .publishId(RuntimeEventTypeConstant.PUBLISH_ID_TOOL + wait.getCallId()).build()));
            return true;
        } catch (Exception e) {
            log.warn("Failed to record wait tool success: waitId={} runId={}", wait.getId(), runId, e);
            return false;
        }
    }

    public ChatMessageResponseVO resumeFromClarification(Long sessionId, Long runId, String response, String clarificationId) {
        assertWritable(sessionId);

        LambdaQueryWrapper<AgentPendingClarification> query = new LambdaQueryWrapper<AgentPendingClarification>()
                .eq(AgentPendingClarification::getSessionId, sessionId)
                .eq(AgentPendingClarification::getRunId, runId)
                .isNull(AgentPendingClarification::getUserResponse)
                .orderByDesc(AgentPendingClarification::getCreatedAt);
        if (clarificationId != null && !clarificationId.isBlank()) {
            query.eq(AgentPendingClarification::getClarificationId, clarificationId);
        }
        AgentPendingClarification pending = clarificationMapper.selectOne(
                query.last(ChatClarification.CLARIFYING_SQL_LIMIT));
        if (pending == null) {
            // Idempotency: the clarification may already be answered (duplicate submit) or the run may have moved on. Do not throw,
            // otherwise a swallowed duplicate submit leaves the frontend without a terminal state and stuck on "running".
            AgentPendingClarification latest = clarificationMapper.selectOne(
                    new LambdaQueryWrapper<AgentPendingClarification>()
                            .eq(AgentPendingClarification::getSessionId, sessionId)
                            .eq(AgentPendingClarification::getRunId, runId)
                            .orderByDesc(AgentPendingClarification::getCreatedAt)
                            .last(ChatClarification.CLARIFYING_SQL_LIMIT));
            if (latest != null && latest.getUserResponse() != null) {
                ChatMessageResponseVO result = new ChatMessageResponseVO();
                result.setRunId(runId);
                result.setStatus(ChatConstant.RESPONSE_STATUS_PROCESSING);
                return result;
            }
            throw new BizException(CommonErrorCode.PARAM_INVALID, ChatClarification.CLARIFYING_ERROR_NOT_FOUND);
        }
        pending.setUserResponse(response);
        clarificationMapper.updateById(pending);

        String resumeText = ChatClarification.CLARIFICATION_RESUME_PREFIX + response;

        // Notify frontend which clarification was responded and with what text
        eventPublisher.publishEvent(new RuntimeEventVO(
                ClarificationStatus.RESPONDED,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .clarificationId(pending.getClarificationId())
                        .response(response).build()));

        sessionSpi.touchSession(sessionId);

        // Try to resume the original run; fall back to forking a new run.
        RunVO originalRun = runSpi.getRun(runId);
        if (originalRun != null && RunStatus.AWAITING_USER.name().equals(originalRun.getStatus())) {
            var suspension = runSuspensionSpi == null ? null : runSuspensionSpi.findOpenByRunId(runId);
            if (suspension != null && RunSuspensionConstants.KIND_CLARIFICATION.equals(suspension.getKind())
                    && pendingWaitSpi.triggerClarificationReady(suspension.getId(),
                    pending.getClarificationId(), response)) {
                eventPublisher.publishEvent(new SuspensionReadyEvent(suspension.getId()));
                ChatMessageResponseVO result = new ChatMessageResponseVO();
                result.setRunId(runId);
                result.setStatus(ChatConstant.RESPONSE_STATUS_PROCESSING);
                return result;
            }
            // Fallback direct resume must not leave the previous suspension parked forever.
            if (runSuspensionSpi != null) {
                runSuspensionSpi.cancelOpenForRun(runId, "clarification resolved without wait condition");
            }
            pendingWaitSpi.cancelPendingByRunId(runId);
            originalRun.setStatus(RunStatus.RUNNING.name());
            runSpi.updateRun(originalRun);
            log.info("Clarification resume: reusing runId={} for session={}", runId, sessionId);
            orchestrator.asyncHandleUserMessage(originalRun, sessionId, resumeText, originalRun.getModelRouteId(), true);

            ChatMessageResponseVO result = new ChatMessageResponseVO();
            result.setRunId(runId);
            result.setStatus(ChatConstant.RESPONSE_STATUS_PROCESSING);
            return result;
        }
        if (runSuspensionSpi != null) {
            runSuspensionSpi.cancelOpenForRun(runId, "clarification forked to a new run");
        }
        pendingWaitSpi.cancelPendingByRunId(runId);

        // Fork — create a new run
        SessionVO session = sessionSpi.getSession(sessionId);
        CreateRunDTO createRunDTO = new CreateRunDTO();
        createRunDTO.setSessionId(sessionId);
        createRunDTO.setUserMessage(ChatClarification.CLARIFICATION_RESUME_PREFIX + response);
        createRunDTO.setType(RunType.AUTO);
        createRunDTO.setRunMode(RunMode.from(session.getRunMode()).name());
        RunVO run = runSpi.createRun(createRunDTO);
        log.info("Clarification fork: new runId={} for session={} from previous runId={}", run.getId(), sessionId, runId);

        eventPublisher.publishEvent(new RuntimeEventVO(
                RunStatus.PENDING,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(run.getId())
                        .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId()).build()));

        orchestrator.asyncHandleUserMessage(run, sessionId, resumeText, null, true);

        ChatMessageResponseVO result = new ChatMessageResponseVO();
        result.setRunId(run.getId());
        result.setStatus(ChatConstant.RESPONSE_STATUS_PROCESSING);
        return result;
    }

    public List<ClarificationVO> pendingClarifications(Long sessionId) {
        assertReadable(sessionId);
        RunVO active = runSpi.findActiveRun(sessionId);
        // Only the active run can still accept answers. Historical unanswered rows from terminal runs
        // are orphan artifacts and must never be shown as actionable cards.
        if (active == null) {
            return List.of();
        }
        List<AgentPendingClarification> rows = clarificationMapper.selectList(
                new LambdaQueryWrapper<AgentPendingClarification>()
                        .eq(AgentPendingClarification::getSessionId, sessionId)
                        .eq(AgentPendingClarification::getRunId, active.getId())
                        .isNull(AgentPendingClarification::getUserResponse)
                        .isNull(AgentPendingClarification::getTargetUserId)
                        .orderByAsc(AgentPendingClarification::getCreatedAt));
        List<ClarificationVO> out = new ArrayList<>();
        for (AgentPendingClarification row : rows) {
            ClarificationVO vo = new ClarificationVO();
            vo.setClarificationId(row.getClarificationId());
            vo.setRunId(row.getRunId());
            vo.setSessionId(row.getSessionId());
            vo.setMessageId(row.getMessageId());
            vo.setTitle(row.getTitle());
            vo.setType(row.getType());
            vo.setMultiple(Boolean.TRUE.equals(row.getMultiple()));
            vo.setOptions(row.getOptions());
            vo.setDescription(row.getDescription());
            vo.setStatus(ChatConstant.CLARIFICATION_STATUS_PENDING);
            out.add(vo);
        }
        return out;
    }

    public ChatMessageResponseVO resolveClarifications(Long sessionId, Long runId,
                                                       ResolveClarificationsDTO dto) {
        assertWritable(sessionId);
        List<AgentPendingClarification> pending = clarificationMapper.selectList(
                new LambdaQueryWrapper<AgentPendingClarification>()
                        .eq(AgentPendingClarification::getSessionId, sessionId)
                        .eq(AgentPendingClarification::getRunId, runId)
                        .isNull(AgentPendingClarification::getUserResponse)
                        .orderByAsc(AgentPendingClarification::getCreatedAt));
        if (pending.isEmpty()) {
            return processingResponse(runId);
        }
        RunVO originalRun = runSpi.getRun(runId);
        if (isTerminalOrMissingRun(originalRun)) {
            // Never fork a new run from an orphan clarification of a finished run.
            for (AgentPendingClarification row : pending) {
                row.setUserResponse(ChatClarification.CLARIFICATION_RESPONSE_DISMISSED);
                clarificationMapper.updateById(row);
            }
            return processingResponse(runId);
        }
        Map<String, ResolveClarificationsDTO.Answer> answers = new LinkedHashMap<>();
        if (dto != null && dto.getAnswers() != null) {
            for (ResolveClarificationsDTO.Answer answer : dto.getAnswers()) {
                if (answer != null && answer.getClarificationId() != null) {
                    answers.put(answer.getClarificationId(), answer);
                }
            }
        }
        for (AgentPendingClarification row : pending) {
            ResolveClarificationsDTO.Answer answer = answers.get(row.getClarificationId());
            if (answer == null || (isEmpty(answer.getSelected())
                    && (answer.getText() == null || answer.getText().isBlank()))) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Every pending clarification must be answered");
            }
        }

        StringBuilder resumeBody = new StringBuilder();
        for (AgentPendingClarification row : pending) {
            ResolveClarificationsDTO.Answer answer = answers.get(row.getClarificationId());
            String responseJson = answerJson(answer);
            row.setUserResponse(responseJson);
            clarificationMapper.updateById(row);
            eventPublisher.publishEvent(new RuntimeEventVO(
                    ClarificationStatus.RESPONDED,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(runId)
                            .clarificationId(row.getClarificationId())
                            .multiple(Boolean.TRUE.equals(row.getMultiple()))
                            .response(answerText(answer)).build()));
            if (!resumeBody.isEmpty()) {
                resumeBody.append('\n');
            }
            resumeBody.append("Q: ").append(row.getTitle() == null ? "" : row.getTitle())
                    .append("\nA: ").append(answerText(answer));
        }
        sessionSpi.touchSession(sessionId);

        // Prefer the durable suspension path so the batch is claimed, resumed and closed by the
        // dispatcher. This also covers the race where the answer arrives before the run has parked:
        // the READY condition stays queued until RunParkedEvent dispatches it.
        if (runSuspensionSpi != null) {
            var suspension = runSuspensionSpi.findOpenByRunId(runId);
            if (suspension != null && pendingWaitSpi != null
                    && RunSuspensionConstants.KIND_CLARIFICATION.equals(suspension.getKind())) {
                String combinedResponse = resumeBody.toString();
                boolean triggered = false;
                for (AgentPendingClarification row : pending) {
                    triggered |= pendingWaitSpi.triggerClarificationReady(
                            suspension.getId(), row.getClarificationId(), combinedResponse);
                }
                if (triggered) {
                    eventPublisher.publishEvent(new SuspensionReadyEvent(suspension.getId()));
                    return processingResponse(runId);
                }
            }
            // Stale/mismatched batch with no matching wait condition: close it before the direct fallback.
            if (suspension != null) {
                runSuspensionSpi.cancelOpenForRun(runId, "clarification resolved without suspension resume");
                if (pendingWaitSpi != null) {
                    pendingWaitSpi.cancelPendingByRunId(runId);
                }
            }
        }
        return resumeRunWithText(sessionId, runId,
                ChatClarification.CLARIFICATION_RESUME_PREFIX + resumeBody);
    }

    private static boolean isTerminalOrMissingRun(RunVO run) {
        if (run == null) {
            return true;
        }
        String status = run.getStatus();
        return RunStatus.COMPLETED.name().equals(status)
                || RunStatus.FAILED.name().equals(status)
                || RunStatus.CANCELLED.name().equals(status);
    }

    private ChatMessageResponseVO resumeRunWithText(Long sessionId, Long runId, String resumeText) {
        RunVO originalRun = runSpi.getRun(runId);
        if (originalRun != null && RunStatus.AWAITING_USER.name().equals(originalRun.getStatus())) {
            originalRun.setStatus(RunStatus.RUNNING.name());
            runSpi.updateRun(originalRun);
            orchestrator.asyncHandleUserMessage(originalRun, sessionId, resumeText, originalRun.getModelRouteId(), true);
            return processingResponse(runId);
        }

        SessionVO session = sessionSpi.getSession(sessionId);
        CreateRunDTO createRunDTO = new CreateRunDTO();
        createRunDTO.setSessionId(sessionId);
        createRunDTO.setUserMessage(resumeText);
        createRunDTO.setType(RunType.AUTO);
        createRunDTO.setRunMode(RunMode.from(session.getRunMode()).name());
        RunVO run = runSpi.createRun(createRunDTO);
        eventPublisher.publishEvent(new RuntimeEventVO(
                RunStatus.PENDING,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(run.getId())
                        .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId()).build()));
        orchestrator.asyncHandleUserMessage(run, sessionId, resumeText, null, true);
        return processingResponse(run.getId());
    }

    private static ChatMessageResponseVO processingResponse(Long runId) {
        ChatMessageResponseVO result = new ChatMessageResponseVO();
        result.setRunId(runId);
        result.setStatus(ChatConstant.RESPONSE_STATUS_PROCESSING);
        return result;
    }

    private static boolean isEmpty(List<String> values) {
        return values == null || values.isEmpty();
    }

    private static String answerJson(ResolveClarificationsDTO.Answer answer) {
        ClarificationAnswerPayloadVO payload = new ClarificationAnswerPayloadVO();
        payload.setSelected(answer.getSelected() == null ? List.of() : answer.getSelected());
        payload.setText(answer.getText() == null ? "" : answer.getText());
        return JsonUtils.toJson(payload);
    }

    private static String answerText(ResolveClarificationsDTO.Answer answer) {
        String selected = answer.getSelected() == null ? "" : String.join(", ", answer.getSelected());
        String text = answer.getText() == null ? "" : answer.getText().trim();
        if (selected.isBlank()) return text;
        if (text.isBlank()) return selected;
        return selected + "; " + text;
    }

    public List<SessionInputMessageVO> pendingQueue(Long sessionId) {
        assertReadable(sessionId);
        return inputManager.listPersistedPending(sessionId);
    }

    public SessionInputManager.WithdrawResult withdrawQueue(Long sessionId, String queueId) {
        assertWritable(sessionId);
        return inputManager.withdraw(sessionId, queueId);
    }

    public com.buukle.agent.instance.dtvo.vo.ToolApprovalVO pendingToolApproval(Long sessionId) {
        assertReadable(sessionId);
        return toolApprovalService.getPending(sessionId);
    }

    /**
     * Session run state: the single authoritative source for send-lock and pending decisions.
     *
     * <p>All fields come from source tables; {@code agent_timeline} is not read.
     */
    public SessionRuntimeStateVO getState(Long sessionId) {
        assertReadable(sessionId);
        RunVO active = runSpi.findActiveRun(sessionId);
        List<ClarificationVO> clarifications = pendingClarifications(sessionId);
        ToolApprovalVO approval = pendingToolApproval(sessionId);
        int queueSize = pendingQueue(sessionId).size();
        SessionVO session = sessionSpi.getSession(sessionId);

        // Only pending items belonging to the active run can be answered by the user; with no active run, historical leftovers must not keep the input locked
        int pendingClarificationCount = active == null ? 0 : clarifications.size();
        int pendingApprovalCount = active != null && approval != null
                && active.getId().equals(approval.getRunId()) ? 1 : 0;

        SessionRuntimeStateVO vo = new SessionRuntimeStateVO();
        vo.setSessionId(sessionId);
        vo.setRunId(active == null ? null : active.getId());
        vo.setRunStatus(active == null ? null : active.getStatus());
        vo.setLoopCount(active == null ? null : active.getLoopCount());
        vo.setLoopLimit(active == null ? null : active.getLoopLimit());
        vo.setRunMode(session == null ? null : session.getRunMode());
        ActiveInputModeVO inputMode = activeInputModeSpi.resolve(sessionId,
                session == null ? null : session.getAgentInstanceId(), AuthContext.getUserId());
        vo.setActiveInputMode(inputMode.getEffectiveMode());
        vo.setActiveInputModeSource(inputMode.getSource());
        vo.setPendingClarifications(pendingClarificationCount);
        vo.setPendingToolApprovals(pendingApprovalCount);
        vo.setPendingQueue(queueSize);
        // LLM retry countdown: RunVO is already enriched by fillRetryState (when WAITING + LLM_RETRY)
        if (active != null) {
            vo.setWaitKind(active.getWaitKind());
            vo.setRetryAttempt(active.getRetryAttempt());
            vo.setRetryMax(active.getRetryMax());
            vo.setNextRetryAt(active.getNextRetryAt());
            if (active.getNextRetryAt() != null) {
                vo.setRetryRemainingMs(Math.max(0L,
                        active.getNextRetryAt() - System.currentTimeMillis()));
            }
        }

        SessionActionPolicy.Decision decision = SessionActionPolicy.decide(
                vo.getRunStatus(), vo.getPendingClarifications(), vo.getPendingToolApprovals());
        vo.setCanSend(decision.canSend());
        vo.setBlockReasons(decision.blockReasons());
        vo.setServerTime(java.time.LocalDateTime.now());
        return vo;
    }

    /**
     * Session reasoning-effort capability: dynamic default level + feasibility per level.
     *
     * <p>Infeasible levels are still returned (the frontend shows and warns about them); only "supported" decides whether the whole block is displayed.
     * When the route/key is not ready, do not error; return supported=false so the chat page does not fail because of a capability call.
     */
    public ReasoningCapabilityVO reasoningCapability(Long sessionId, Long modelRouteId) {
        assertReadable(sessionId);
        RunVO active = runSpi.findActiveRun(sessionId);
        ReasoningCapabilityVO vo = new ReasoningCapabilityVO();
        vo.setRunning(active != null);
        vo.setRunId(active == null ? null : active.getId());

        // While running, use only the route pinned on the run; when idle, use the route the user currently selected (an unsent override).
        Long routeId = active != null && active.getModelRouteId() != null
                ? active.getModelRouteId() : modelRouteId;
        ValidationResult validated;
        try {
            validated = runtimeValidator.validate(sessionId, routeId);
        } catch (BizException e) {
            log.warn("Reasoning capability unavailable: sessionId={}, reason={}", sessionId, e.getMessage());
            vo.setSupported(false);
            vo.setLevels(List.of());
            return vo;
        }

        Integer instanceMaxOutput = llmRequestConfigurer.resolveMaxOutputTokens(
                validated.getAgentInstance().getConfig());
        // Same source as SessionRunner: instance config.max_tokens first, then the route's max_output_tokens.
        // The actual per-turn max_tokens is further shrunk by remaining context; this is the nominal cap.
        int nominal = compactionService.resolveNominalChatMaxOutput(
                instanceMaxOutput, validated.getModelRoute().getMaxOutputTokens());
        ReasoningEffortResolver.Resolved resolved = reasoningEffortResolver.resolve(
                validated.getModelRoute(), validated.getModelRoute().getConfig(),
                nominal, active == null ? null : active.getReasoningEffort());

        vo.setSupported(resolved.supported());
        vo.setMode(resolved.mode());
        vo.setEffectiveMaxOutputTokens(resolved.effectiveMaxOutputTokens());
        vo.setAnswerReserveTokens(resolved.answerReserveTokens());
        vo.setDefaultLevel(resolved.defaultLevel());
        vo.setSelectedLevel(resolved.selectedLevel());
        vo.setEffectiveLevel(resolved.effectiveLevel());
        List<ReasoningCapabilityVO.Level> levels = new ArrayList<>();
        for (ReasoningEffortResolver.LevelView view : resolved.levels()) {
            ReasoningCapabilityVO.Level level = new ReasoningCapabilityVO.Level();
            level.setValue(view.value());
            level.setMinOutputTokens(view.minOutputTokens());
            level.setFeasible(view.feasible());
            levels.add(level);
        }
        vo.setLevels(levels);
        return vo;
    }

    public void resolveToolApproval(Long sessionId, Long runId, String approvalId,
                                    List<com.buukle.agent.common.approval.ApprovalDecisionDTO> decisions) {
        resolveToolApproval(sessionId, runId, approvalId, decisions,
                AuthContext.getUsername());
    }

    public void resolveToolApproval(Long sessionId, Long runId, String approvalId,
                                    List<com.buukle.agent.common.approval.ApprovalDecisionDTO> decisions,
                                    String approvedBy) {
        assertWritable(sessionId);
        ToolApprovalVO approval = toolApprovalService.getByApprovalId(approvalId);
        if (approval == null
                || !runId.equals(approval.getRunId())
                || !sessionId.equals(approval.getSessionId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Tool approval not found");
        }
        if (ToolApprovalState.PENDING.equals(approval.getStatus())) {
            if (!toolApprovalService.resolve(sessionId, runId, approvalId, decisions, approvedBy)) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Tool approval is not pending or decisions are invalid");
            }
        } else if (!ToolApprovalState.APPROVED.equals(approval.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "Tool approval is already closed");
        }

        RunVO run = runSpi.getRun(runId);
        if (run != null && RunStatus.AWAITING_USER.name().equals(run.getStatus())) {
            if (runSuspensionSpi != null) {
                var suspension = runSuspensionSpi.findOpenByRunId(runId);
                if (suspension != null && com.buukle.agent.common.constant.RunSuspensionConstants.KIND_TOOL_APPROVAL.equals(suspension.getKind())
                        && pendingWaitSpi.triggerApprovalReady(suspension.getId(), approvalId,
                        WaitConstants.OUTCOME_APPROVED, approvalId)) {
                    eventPublisher.publishEvent(new com.buukle.agent.common.event.SuspensionReadyEvent(suspension.getId()));
                    return;
                }
            }
            run.setStatus(RunStatus.RUNNING.name());
            runSpi.updateRun(run);
            orchestrator.asyncResumeToolApproval(run, sessionId, approvalId);
        }
    }

    private static boolean isApprovalResponse(String response) {
        if (response == null) return false;
        String v = response.trim().toLowerCase(java.util.Locale.ROOT);
        return v.equals("allow") || v.equals("approve") || v.equals("approved")
                || v.equals("yes") || v.equals("允许") || v.equals("确认");
    }

    /**
     * Session-level stop: does not depend on a runId. A running run is terminated by the SessionRunner loop via CANCELLED_SESSIONS;
     * the boundaries for parked states (AWAITING_USER) and for no active run are handled here.
     */
    public void stopSession(Long sessionId) {
        assertWritable(sessionId);
        inputManager.cancelPending(sessionId, "USER_STOP", null);
        sessionRunner.cancelSession(sessionId);
        // Only cancel foreground SYNC jobs to unblock the stopped run's tool threads. Background
        // (BACKGROUND delivery) jobs have an independent lifecycle and are stopped manually by the user.
        try {
            for (com.buukle.agent.instance.dtvo.vo.BackgroundJobVO job
                    : backgroundJobSpi.listRunningForegroundBySession(sessionId)) {
                backgroundJobSpi.cancelQuiet(job.getJobId(), AuthContext.getUsername());
            }
        } catch (Exception e) {
            log.warn("Cancel running foreground jobs failed for session {}: {}", sessionId, e.getMessage());
        }
        RunVO active = runSpi.findActiveRun(sessionId);
        if (active == null) {
            // No active run: clear the flag so a newly started run is not killed by mistake;
            // but the session may still have unanswered clarifications (the run is terminal/cleaned up), so emit dismissed explicitly,
            // otherwise the frontend stays frozen on pending clarification / "running".
            sessionRunner.clearSessionCancelled(sessionId);
            dismissPendingClarifications(sessionId);
        } else if (RunStatus.AWAITING_USER.name().equals(active.getStatus())
                || RunStatus.WAITING.name().equals(active.getStatus())) {
            // Parked state (waiting for a person / for time): the loop has exited and the flag would not take effect → reuse stopRun's parked-state
            // finalization (CANCELLED + cancel waits + emit terminal event), then clear the flag.
            stopRun(sessionId, active.getId());
            sessionRunner.clearSessionCancelled(sessionId);
        } else {
            // RUNNING/PENDING → first use stopRun to write the run-level cancel flag and conditionally mark terminal,
            // covering the window where "the loop exits and suspends just before the cancel"; then clear the session flag.
            stopRun(sessionId, active.getId());
            sessionRunner.clearSessionCancelled(sessionId);
        }
        // RUNNING/PENDING → the loop checks CANCELLED_SESSIONS to terminate; the finalization point consumes the flag and publishes the terminal state
    }

    public void stopRun(Long sessionId, Long runId) {
        assertWritable(sessionId);
        stopRunInternal(sessionId, runId);
        inputManager.cancelPending(sessionId, "USER_STOP", null);
    }

    private void stopRunInternal(Long sessionId, Long runId) {
        RunVO run = runSpi.getRun(runId);
        if (run == null) return;

        if (RunStatus.AWAITING_USER.name().equals(run.getStatus())
                || RunStatus.WAITING.name().equals(run.getStatus())) {
            // Parked state (waiting for a person / for time): the loop has exited, so nothing consumes the cancel flag → mark terminal directly.
            // Still write the run-level cancel flag: if the loop happens to be wrapping up, the wake/resume path must see the cancel;
            // otherwise a wait inserted after the cancel could still be woken (production run 2999 at 14:58:39: the first cancel did not take effect).
            sessionRunner.cancelRun(runId);
            // Conditional update: do not finalize again when another path already did.
            if (!runSpi.cancelIfActive(runId)) {
                pendingWaitSpi.cancelPendingByRunId(runId);
                toolApprovalService.cancelByRunId(runId);
                return;
            }

            List<AgentPendingClarification> pendingList = clarificationMapper.selectList(
                    new LambdaQueryWrapper<AgentPendingClarification>()
                            .eq(AgentPendingClarification::getRunId, runId)
                            .isNull(AgentPendingClarification::getUserResponse));
            for (AgentPendingClarification pending : pendingList) {
                pending.setUserResponse(ChatClarification.CLARIFICATION_RESPONSE_DISMISSED);
                clarificationMapper.updateById(pending);
                eventPublisher.publishEvent(new RuntimeEventVO(
                        ClarificationStatus.DISMISSED,
                        RuntimeEventDataVO.builder()
                                .sessionId(sessionId)
                                .runId(runId)
                                .clarificationId(pending.getClarificationId()).build()));
            }

            int cancelledWaits = pendingWaitSpi.cancelPendingByRunId(runId);
            if (cancelledWaits > 0) {
                log.info("Stop run {}: cancelled {} pending wait record(s)", runId, cancelledWaits);
            }
            if (runSuspensionSpi != null) {
                runSuspensionSpi.cancelOpenForRun(runId, "USER_STOP");
            }
            toolApprovalService.cancelByRunId(runId);
            publishCancelled(sessionId, runId);
        } else {
            // RUNNING/PENDING: write the run-level cancel flag first (a live loop exits at its next checkpoint),
            // then conditionally set CANCELLED, covering the window where "the loop has exited but the run is still WAITING/RUNNING".
            sessionRunner.cancelRun(runId);
            boolean cancelling = runSpi.markCancelling(runId);
            boolean cancelled = false;
            if (!cancelling) {
                // Fallback for a run that left RUNNING/PENDING just before this request (or old wiring/tests).
                cancelled = runSpi.cancelIfActive(runId);
            }
            pendingWaitSpi.cancelPendingByRunId(runId);
            if (runSuspensionSpi != null) {
                runSuspensionSpi.cancelOpenForRun(runId, "USER_STOP");
            }
            toolApprovalService.cancelByRunId(runId);
            if (cancelled) {
                publishCancelled(sessionId, runId);
            }
        }
    }

    private void publishCancelled(Long sessionId, Long runId) {
        eventPublisher.publishEvent(new RuntimeEventVO(
                RunStatus.CANCELLED,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .assistantReply(RunnerConstants.CANCEL_MSG)
                        .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + runId).build()));
    }

    /**
     * With no active run, emit dismissed events as a fallback for this session's unanswered clarifications:
     * the run may be terminal/cleaned up, but the clarification row is still PENDING, which locks the frontend on "running".
     */
    private void dismissPendingClarifications(Long sessionId) {
        List<AgentPendingClarification> pendingList = clarificationMapper.selectList(
                new LambdaQueryWrapper<AgentPendingClarification>()
                        .eq(AgentPendingClarification::getSessionId, sessionId)
                        .isNull(AgentPendingClarification::getUserResponse));
        for (AgentPendingClarification pending : pendingList) {
            pending.setUserResponse(ChatClarification.CLARIFICATION_RESPONSE_DISMISSED);
            clarificationMapper.updateById(pending);
            eventPublisher.publishEvent(new RuntimeEventVO(
                    ClarificationStatus.DISMISSED,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(pending.getRunId())
                            .clarificationId(pending.getClarificationId()).build()));
        }
    }

    private static List<RunAttachment> toRunAttachments(List<PreparedAttachment> attachments) {
        if (attachments == null || attachments.isEmpty()) {
            return List.of();
        }
        return attachments.stream().map(a -> new RunAttachment(a.fileKey(), a.contentType())).toList();
    }

    private static List<PreparedAttachment> toPreparedAttachments(List<RunAttachment> attachments) {
        if (attachments == null || attachments.isEmpty()) {
            return List.of();
        }
        return attachments.stream().map(a -> new PreparedAttachment(a.fileKey(), a.contentType())).toList();
    }

    @Async("runtimeAsyncExecutor")
    @EventListener
    public void onRunLoopExited(SessionRunLoopExitedEvent event) {
        if (event != null && event.getSessionId() != null) {
            dispatchPendingInput(event.getSessionId());
        }
    }

    /**
     * Dispatches the oldest persisted PENDING input as a fresh run when the session has no active run.
     * Called after an interrupted run's loop exits, and by the scheduled reconciler as a fallback.
     */
    public void dispatchPendingInput(Long sessionId) {
        if (sessionId == null) {
            return;
        }
        SessionInputMessageVO claimed = null;
        TenantUtil.stop();
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        try {
            SessionVO session = sessionSpi.getSessionShared(sessionId);
            if (session == null) {
                return;
            }
            String createdBy = session.getCreatedBy();
            if (session.getTenantId() != null) {
                TenantContext.set(session.getTenantId());
                TenantScopeHolder.start(TenantScope.tenantOnly(session.getTenantId(), createdBy));
            }
            if (createdBy != null && !createdBy.isBlank()) {
                applyOwnerIdentity(createdBy);
            }
            if (runSpi.findActiveRun(sessionId) != null) {
                return;
            }
            claimed = inputManager.claimNextPending(sessionId);
            if (claimed == null) {
                return;
            }
            CreateRunDTO createRunDTO = new CreateRunDTO();
            createRunDTO.setSessionId(sessionId);
            createRunDTO.setUserMessage(TextSanitizer.sanitize(claimed.getText()));
            createRunDTO.setType(RunType.AUTO);
            String runMode = claimed.getRunMode() != null && !claimed.getRunMode().isBlank()
                    ? claimed.getRunMode() : session.getRunMode();
            createRunDTO.setRunMode(RunMode.from(runMode).name());
            createRunDTO.setNoClarification(claimed.getNoClarification());
            createRunDTO.setAttachments(claimed.getAttachments() != null ? claimed.getAttachments() : List.of());
            createRunDTO.setReasoningEffort(claimed.getReasoningEffort());
            createRunDTO.setPromptSource(
                    com.buukle.agent.instance.dtvo.enums.InputMessageSource.BACKGROUND.name()
                            .equalsIgnoreCase(claimed.getSource()) ? "BACKGROUND" : "USER");
            RunVO run = runSpi.createRun(createRunDTO);
            eventPublisher.publishEvent(new RuntimeEventVO(
                    RunStatus.PENDING,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(run.getId())
                            .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId())
                            .build()));
            orchestrator.asyncHandleUserMessage(run, sessionId, claimed.getText(), claimed.getModelRouteId(),
                    false, toPreparedAttachments(claimed.getAttachments()));
            inputManager.markConsumed(claimed.getMessageId(), run.getId(), 0L);
            log.info("Dispatched persisted input: sessionId={} messageId={} runId={}",
                    sessionId, claimed.getMessageId(), run.getId());
        } catch (Exception e) {
            log.warn("Dispatch persisted input failed: sessionId={} messageId={} error={}",
                    sessionId, claimed != null ? claimed.getMessageId() : null, e.getMessage());
            if (claimed != null) {
                inputManager.markFailed(claimed.getMessageId(), e.getMessage());
            }
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    /** Resolves the owner's user id for runtime threads that only carry the username. */
    private void applyOwnerIdentity(String username) {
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
            log.warn("Failed to resolve runtime owner userId: username={}, error={}", username, e.getMessage());
        }
    }

    private void assertReadable(Long sessionId) {
        SessionVO session = sessionSpi.getSession(sessionId);
        if (session == null || !SessionAccessPolicy.canRead(
                session.getTenantId(), session.getCreatedBy(), session.getSessionType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
    }

    private void assertWritable(Long sessionId) {
        SessionVO session = sessionSpi.getSession(sessionId);
        if (session == null || !SessionAccessPolicy.canWrite(
                session.getTenantId(), session.getCreatedBy(), session.getSessionType(),
                session.getParentSessionId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
    }
}
