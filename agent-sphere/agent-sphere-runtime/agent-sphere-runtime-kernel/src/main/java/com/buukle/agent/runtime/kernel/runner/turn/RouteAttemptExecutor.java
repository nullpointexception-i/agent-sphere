package com.buukle.agent.runtime.kernel.runner.turn;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.ReasoningEffort;
import com.buukle.agent.model.dtvo.complete.FinishReason;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.dto.complete.ThinkingDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.config.RouteAttemptException;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionMeta;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionType;
import com.buukle.agent.runtime.kernel.runner.tool.LiveToolResultPolicy;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import com.buukle.agent.runtime.kernel.service.ReasoningEffortResolver;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Executes one model route: projects messages, gates compaction, builds the request, starts the
 * stream and awaits it with cancellation/timeout.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RouteAttemptExecutor {

    private static final String THINKING_DISABLED = "disabled";

    private final AgentRuntimeProperties properties;
    private final CompactionService compactionService;
    private final LlmRequestConfigurer llmRequestConfigurer;
    private final ReasoningEffortResolver reasoningEffortResolver;
    private final KernelLlmService kernelLlmService;
    private final TurnEventSink turnEventSink;
    private final RouteSelector routeSelector;
    private final com.buukle.agent.runtime.kernel.runner.support.RunCancellationStore cancellationStore;

    public void executeRoute(int routeIndex, ModelRouteFullVO route, TurnAttemptState s) {
        if (cancellationStore.isRunCancelled(s.runId) || cancellationStore.isSessionCancelled(s.sessionId)) {
            s.cancelled.set(true);
            throw new RuntimeException("Run cancelled");
        }
        s.lastAttemptedRouteId.set(route.getId());
        if (s.exhaustedRouteIds.contains(route.getId())) {
            if (routeIndex < s.activeRoutes.size() - 1) {
                throw new RouteAttemptException("Route " + route.getId()
                        + " exhausted the context budget; trying the next fallback route", null, true);
            }
            s.errorRef.set(RunnerConstants.RUN_CONTEXT_OVERFLOW_MSG);
            s.errorRetryableRef.set(false);
            return;
        }
        // Accumulated independently per route: the fallback must not carry over the previous route's partial state.
        turnEventSink.resetForNewAttempt(s);
        s.reasoningOnlyTruncatedRef.set(false);

        // Project only the request copy: canonical messages keep the full tool results for compaction/snapshots.
        Map<String, Boolean> compressByTool = new HashMap<>();
        for (var t : s.tools) {
            compressByTool.put(t.getLlmToolName(), t.isCompressEnabled());
        }
        List<ChatMessageDTO> projectedMessages = LiveToolResultPolicy.project(s.messages,
                properties.getRunner().getLiveToolResultMaxChars(),
                properties.getRunner().getLiveToolResultBudgetChars(),
                properties.getRunner().getLiveToolResultKeepRecent(),
                properties.getRunner().getLiveBrowserFullMaxChars(),
                compressByTool);

        CompactionService.CompactionDecision decision = compactionService.evaluate(
                projectedMessages, route, s.toolDefs);
        long maxInputTokens = route.getMaxInputTokens() != null
                ? route.getMaxInputTokens() : RunnerConstants.DEFAULT_MAX_INPUT_TOKENS;
        int nominalChatMax = compactionService.resolveNominalChatMaxOutput(
                s.instanceMaxOutput, route.getMaxOutputTokens());
        int requestMax = compactionService.resolveRequestMaxOutput(
                maxInputTokens, decision == null ? 0 : decision.estimated(), nominalChatMax);

        boolean outputExhausted = requestMax < RunnerConstants.MIN_CHAT_OUTPUT_TOKENS;
        s.outputExhaustedRef.set(outputExhausted);
        // A freshly compacted baseline bypasses only the soft threshold; a hard context overflow
        // must still go through compaction (subject to max-per-run / attempts limits).
        boolean softTrigger = decision != null && decision.shouldCompact() && !s.skipCompaction;
        if (softTrigger || outputExhausted) {
            s.compactionTriggered.set(true);
            s.compactionDecisionRef.set(decision);
            return;
        }

        String apiKey = routeSelector.resolveApiKey(route);
        long turnDeadlineNanos = System.nanoTime()
                + TimeUnit.SECONDS.toNanos(properties.getRunner().getTurnTimeout().getSeconds());
        int maxRecoveryRetries = maxReasoningRecoveryRetries();

        int reasoningStart = reasoningLength(s);
        ReasoningEffortResolver.Resolved reasoning = reasoningEffortResolver.resolve(
                route, route.getConfig(), requestMax, s.ctx.getReasoningEffort());
        ChatCompletionRequestDTO request = buildRequest(route, s, projectedMessages, requestMax, reasoning);
        CompletableFuture<Void> future = startAndAwait(route, apiKey, request, routeIndex,
                projectedMessages, s, turnDeadlineNanos);
        throwIfStreamFailed(route, s, future);

        int recoveryRetries = s.reasoningRecoveryCount.get();
        while (true) {
            boolean reasoningOnly = isReasoningOnlyTruncation(s, reasoningStart);
            s.reasoningOnlyTruncatedRef.set(reasoningOnly);
            if (!reasoningOnly) {
                break;
            }
            int reasoningChars = reasoningLength(s) - reasoningStart;
            log.warn("Reasoning-only truncation detected: session={}, run={}, route={}, model={}, "
                            + "maxTokens={}, reasoningChars={}, recoveryRetries={}/{}",
                    s.sessionId, s.runId, route.getId(), route.getModelName(), requestMax,
                    reasoningChars, recoveryRetries, maxRecoveryRetries);
            if (recoveryRetries >= maxRecoveryRetries) {
                break;
            }
            ReasoningEffortResolver.Resolved recoveryReasoning = reasoningEffortResolver.resolve(
                    route, route.getConfig(), requestMax, ReasoningEffort.NONE);
            if (!recoveryReasoning.supported()
                    || !ReasoningEffort.NONE.equalsIgnoreCase(recoveryReasoning.effectiveLevel())) {
                log.warn("Reasoning-only truncation recovery skipped: session={}, run={}, route={}, "
                                + "provider={} has no feasible none reasoning level",
                        s.sessionId, s.runId, route.getId(), route.getCompany());
                break;
            }
            ensureTurnActive(route, s, turnDeadlineNanos);
            recoveryRetries++;
            s.reasoningRecoveryCount.incrementAndGet();
            log.warn("Retrying turn with reasoning disabled: session={}, run={}, route={}, retry={}/{}",
                    s.sessionId, s.runId, route.getId(), recoveryRetries, maxRecoveryRetries);
            turnEventSink.resetForNewAttempt(s);
            s.reasoningOnlyTruncatedRef.set(false);
            reasoningStart = reasoningLength(s);
            request = buildRequest(route, s, projectedMessages, requestMax, recoveryReasoning);
            future = startAndAwait(route, apiKey, request, routeIndex,
                    projectedMessages, s, turnDeadlineNanos);
            throwIfStreamFailed(route, s, future);
            log.info("Reasoning-disabled retry finished: session={}, run={}, route={}, finishReason={}, "
                            + "contentLen={}, toolCalls={}",
                    s.sessionId, s.runId, route.getId(), s.finishReasonRef.get(),
                    s.contentRef.get() == null ? 0 : s.contentRef.get().length(), s.toolCalls.size());
        }
    }

    private int maxReasoningRecoveryRetries() {
        AgentRuntimeProperties.RunnerConfig runner = properties.getRunner();
        AgentRuntimeProperties.RunnerConfig.ReasoningTruncationConfig cfg =
                runner == null ? null : runner.getReasoningTruncation();
        if (cfg == null || !cfg.isEnabled()) {
            return 0;
        }
        return Math.max(0, cfg.getMaxRetries());
    }

    private int reasoningLength(TurnAttemptState s) {
        String reasoning = s.reasoningRef.get();
        return reasoning == null ? 0 : reasoning.length();
    }

    private boolean isReasoningOnlyTruncation(TurnAttemptState s, int reasoningStart) {
        if (s.errorRef.get() != null || s.cancelled.get()) {
            return false;
        }
        if (!FinishReason.LENGTH.equals(s.finishReasonRef.get())) {
            return false;
        }
        String content = s.contentRef.get();
        if (content != null && !content.isBlank()) {
            return false;
        }
        if (!s.toolCalls.isEmpty()) {
            return false;
        }
        String reasoning = s.reasoningRef.get();
        return reasoning != null
                && reasoning.length() > reasoningStart
                && !reasoning.substring(reasoningStart).isBlank();
    }

    private ChatCompletionRequestDTO buildRequest(ModelRouteFullVO route, TurnAttemptState s,
                                                  List<ChatMessageDTO> projectedMessages, int requestMax,
                                                  ReasoningEffortResolver.Resolved reasoning) {
        ChatCompletionRequestDTO request = new ChatCompletionRequestDTO()
                .setModel(route.getModelName())
                .setStream(true)
                .setMessages(projectedMessages);
        if (!s.toolDefs.isEmpty()) {
            request.setTools(s.toolDefs);
        }
        llmRequestConfigurer.applyChat(request, s.instanceConfig);
        if (reasoning.supported() && reasoning.effectiveLevel() != null) {
            request.setReasoningEffort(reasoning.effectiveLevel());
            if (ReasoningEffort.NONE.equalsIgnoreCase(reasoning.effectiveLevel())) {
                // Override applyChat's global thinking=true so the retry actually stops producing reasoning.
                request.setThinking(new ThinkingDTO().setType(THINKING_DISABLED));
                request.setEnableThinking(false);
                request.setThinkingBudget(null);
            } else if (reasoning.thinkingBudgetTokens() != null) {
                request.setThinkingBudget(reasoning.thinkingBudgetTokens());
            }
        }
        if (requestMax > 0) {
            request.setMaxTokens(requestMax);
        }
        if (request.getParallelToolCalls() == null) {
            request.setParallelToolCalls(true);
        }
        return request;
    }

    private CompletableFuture<Void> startAndAwait(ModelRouteFullVO route, String apiKey,
                                                  ChatCompletionRequestDTO request, int routeIndex,
                                                  List<ChatMessageDTO> projectedMessages,
                                                  TurnAttemptState s, long turnDeadlineNanos) {
        CountDownLatch streamDone = new CountDownLatch(1);
        CompletableFuture<Void> future = kernelLlmService.stream(
                route.getCompany(), route.getBaseUrl(), apiKey, route.getModelName(), request,
                event -> turnEventSink.handle(event, s),
                new LlmInteractionMeta().setRunId(s.runId).setSessionId(s.sessionId)
                        .setSuperAgentId(s.ctx.getSession() == null ? null : s.ctx.getSession().getSuperAgentId())
                        .setSessionType(s.ctx.getSession() == null ? null : s.ctx.getSession().getSessionType())
                        .setThreadId(s.ctx.getSession() == null ? null : s.ctx.getSession().getThreadId())
                        .setInteractionType(LlmInteractionType.CHAT_REPLY)
                        .setTurnNo(s.loopCount)
                        .setAttemptNo(routeIndex)
                        .setRetryAttempt(s.retryMark)
                        .setModelRouteId(route.getId())
                        .setEstimatedPromptTokens((int) compactionService.estimatePromptTokens(
                                projectedMessages, s.toolDefs)));
        future.whenComplete((v, ex) -> streamDone.countDown());
        awaitStream(route, s, future, streamDone, turnDeadlineNanos);
        return future;
    }

    private void throwIfStreamFailed(ModelRouteFullVO route, TurnAttemptState s,
                                     CompletableFuture<Void> future) {
        if (future.isCompletedExceptionally()) {
            s.acceptingEvents.set(false);
            throw new RouteAttemptException("Route failed: " + futureFailureMessage(future), null, true);
        }
        String error = s.errorRef.get();
        if (error != null) {
            s.acceptingEvents.set(false);
            throw new RouteAttemptException("Route failed: " + error,
                    s.errorStatusRef.get(), s.errorRetryableRef.get());
        }
    }

    private void ensureTurnActive(ModelRouteFullVO route, TurnAttemptState s, long turnDeadlineNanos) {
        if (cancellationStore.isRunCancelled(s.runId) || cancellationStore.isSessionCancelled(s.sessionId)) {
            s.cancelled.set(true);
            throw new RuntimeException("Run cancelled");
        }
        if (System.nanoTime() >= turnDeadlineNanos) {
            throw new RuntimeException("Turn timed out for route " + route.getId());
        }
    }

    private void awaitStream(ModelRouteFullVO route, TurnAttemptState s,
                             CompletableFuture<Void> future, CountDownLatch streamDone,
                             long deadlineNanos) {
        try {
            while (!streamDone.await(1, TimeUnit.SECONDS)) {
                if (cancellationStore.isRunCancelled(s.runId)
                        || cancellationStore.isSessionCancelled(s.sessionId)) {
                    s.cancelled.set(true);
                    future.cancel(true);
                    throw new RuntimeException("Run cancelled");
                }
                if (System.nanoTime() >= deadlineNanos) {
                    future.cancel(true);
                    throw new RuntimeException("Turn timed out for route " + route.getId());
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }
    }

    /** Extracts a persistable failure reason from an abnormally completed future. */
    static String futureFailureMessage(CompletableFuture<?> future) {
        try {
            future.get();
            return "LLM stream failed";
        } catch (java.util.concurrent.ExecutionException e) {
            Throwable cause = e.getCause();
            if (cause == null) {
                return "LLM stream failed";
            }
            String message = cause.getMessage();
            return message != null && !message.isBlank()
                    ? message : cause.getClass().getSimpleName();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "LLM stream interrupted";
        } catch (Exception e) {
            String message = e.getMessage();
            return message != null && !message.isBlank()
                    ? message : e.getClass().getSimpleName();
        }
    }
}
