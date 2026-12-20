package com.buukle.agent.runtime.kernel.runner.turn;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.model.dtvo.complete.FinishReason;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.dto.complete.ToolDefinitionDTO;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.contract.CompactionOutcome;
import com.buukle.agent.runtime.kernel.contract.TurnResult;
import com.buukle.agent.runtime.kernel.contract.TurnToolCall;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Folds an attempt's streaming refs into a {@link TurnResult}.
 *
 * <p>Owns compaction fallback, transient-retry classification and finish_reason mapping, keeping
 * the retry loop itself small.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TurnFinalizer {

    private final AgentRuntimeProperties properties;
    private final CompactionService compactionService;

    /** @return null when the caller should retry inline */
    public TurnResult finalizeAttempt(Long sessionId, Long runId, KernelContext ctx, int loopCount,
                                      int failureNo, AgentRuntimeProperties.RunnerConfig retryCfg,
                                      int maxAttempts,
                                      AtomicBoolean compactionTriggered,
                                      AtomicReference<CompactionService.CompactionDecision> compactionDecisionRef,
                                      AtomicBoolean outputExhaustedRef,
                                      int runCompactionAttempts, int runCompactionCount,
                                      int lastRunCompactionLoop,
                                      AtomicBoolean cancelled,
                                      AtomicReference<String> contentRef, List<TurnToolCall> toolCalls,
                                      AtomicReference<String> errorRef,
                                      AtomicReference<Integer> errorStatusRef,
                                      AtomicBoolean errorRetryableRef,
                                      AtomicReference<String> finishReasonRef,
                                      AtomicReference<String> reasoningRef,
                                      AtomicBoolean reasoningOnlyTruncatedRef,
                                      AtomicReference<String> turnReasoningOut,
                                      List<ChatMessageDTO> messages, List<ToolDefinitionDTO> toolDefs,
                                      int currentRunStart) {
        if (compactionTriggered.get()) {
            return finalizeCompaction(sessionId, runId, ctx, loopCount, compactionDecisionRef,
                    outputExhaustedRef, runCompactionAttempts, runCompactionCount, lastRunCompactionLoop,
                    messages, toolDefs, currentRunStart);
        }

        if (cancelled.get()) {
            turnReasoningOut.set(reasoningRef.get());
            return TurnResult.cancelled(contentRef.get(), toolCalls);
        }

        String error = errorRef.get();
        // Transient failure with no output yet — graded retry: first steps sleep in place, later steps suspend.
        if (error != null && LlmRetryPolicy.isTransient(errorStatusRef.get(), errorRetryableRef.get())
                && contentRef.get().isEmpty() && toolCalls.isEmpty()
                && failureNo <= maxAttempts
                && !LlmRetryPolicy.overTotalWindow(retryCfg, failureNo)) {
            if (LlmRetryPolicy.inline(retryCfg, failureNo)) {
                return null;
            }
            turnReasoningOut.set(reasoningRef.get());
            return TurnResult.retryLater(error, errorStatusRef.get(),
                    LlmRetryPolicy.hintOf(errorStatusRef.get()), failureNo);
        }
        turnReasoningOut.set(reasoningRef.get());
        String finishReason = finishReasonRef.get();
        if (error != null) {
            return TurnResult.error(error).withFinishReason(finishReason);
        }
        if (!toolCalls.isEmpty()) {
            // Tool loop: even if the body was truncated, the tool arguments are already complete or were never usable.
            return TurnResult.toolCalls(contentRef.get(), toolCalls).withFinishReason(finishReason);
        }
        // Partial output without LLMEvent.Finish must not be treated as completion.
        if ((finishReason == null || finishReason.isBlank()) && !contentRef.get().isEmpty()) {
            return TurnResult.error("LLM stream ended without finish_reason (missing LLMEvent.Finish); "
                    + "refusing to treat partial output as completion");
        }
        if (FinishReason.LENGTH.equals(finishReason)) {
            if (reasoningOnlyTruncatedRef != null && reasoningOnlyTruncatedRef.get()) {
                return TurnResult.error(RunnerConstants.RUN_REASONING_TRUNCATED_MSG)
                        .withFinishReason(finishReason);
            }
            return TurnResult.error("output truncated by max_tokens (finish_reason=length): "
                    + "raise max_tokens or shorten the requested answer")
                    .withFinishReason(finishReason);
        }
        if (FinishReason.CONTENT_FILTER.equals(finishReason)) {
            return TurnResult.error("output blocked by content filter (finish_reason=content_filter)")
                    .withFinishReason(finishReason);
        }
        return TurnResult.complete(contentRef.get()).withFinishReason(finishReason);
    }

    private TurnResult finalizeCompaction(Long sessionId, Long runId, KernelContext ctx, int loopCount,
                                          AtomicReference<CompactionService.CompactionDecision> compactionDecisionRef,
                                          AtomicBoolean outputExhaustedRef,
                                          int runCompactionAttempts, int runCompactionCount,
                                          int lastRunCompactionLoop,
                                          List<ChatMessageDTO> messages, List<ToolDefinitionDTO> toolDefs,
                                          int currentRunStart) {
        CompactionService.CompactionDecision decision = compactionDecisionRef.get();
        if (outputExhaustedRef.get()) {
            log.warn("Context output space exhausted: run={}, loop={}, estimated={}, maxInput={}, budget={}, "
                            + "runCompactionAttempts={}, runCompactionCount={}",
                    runId, loopCount, decision == null ? null : decision.estimated(),
                    decision == null ? null : decision.maxInputTokens(),
                    decision == null ? null : decision.budget(),
                    runCompactionAttempts, runCompactionCount);
        }
        if (compactionService.sessionContextEnabled()) {
            return finalizeSessionContextCompaction(sessionId, runId, ctx, loopCount, decision,
                    outputExhaustedRef, runCompactionAttempts, runCompactionCount,
                    lastRunCompactionLoop, messages, toolDefs, currentRunStart);
        }
        return finalizeLegacyCompaction(sessionId, runId, ctx, loopCount, decision,
                outputExhaustedRef, runCompactionAttempts, runCompactionCount,
                lastRunCompactionLoop, messages, toolDefs, currentRunStart);
    }

    private TurnResult finalizeSessionContextCompaction(Long sessionId, Long runId, KernelContext ctx, int loopCount,
                                                        CompactionService.CompactionDecision decision,
                                                        AtomicBoolean outputExhaustedRef,
                                                        int runCompactionAttempts, int runCompactionCount,
                                                        int lastRunCompactionLoop,
                                                        List<ChatMessageDTO> messages,
                                                        List<ToolDefinitionDTO> toolDefs,
                                                        int currentRunStart) {
        int maxPerRun = properties.getRunner().getCompaction().getMaxPerRun();
        int cooldownTurns = properties.getRunner().getCompaction().getCooldownTurns();
        boolean outputExhausted = outputExhaustedRef.get();
        boolean hardCeiling = decision != null
                && decision.estimated() >= decision.maxInputTokens() * 0.9;
        boolean coolingDown = decision != null && !hardCeiling
                && loopCount - lastRunCompactionLoop < cooldownTurns;
        boolean sameLoopAlreadyCompacted = runCompactionCount > 0
                && lastRunCompactionLoop == loopCount;
        if (sameLoopAlreadyCompacted && outputExhausted) {
            return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
        }
        if (runCompactionAttempts >= 2) {
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
            log.warn("Compaction attempts exhausted for run {}; sending oversized context", runId);
        } else if (runCompactionCount >= maxPerRun) {
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
            log.warn("Compaction count reached max-per-run ({}) for run {}; sending oversized context",
                    maxPerRun, runId);
        } else if (coolingDown && !outputExhausted) {
            log.info("Compaction cooling down for run {} (lastLoop={}, loop={}, cooldown={}); "
                    + "sending current context", runId, lastRunCompactionLoop, loopCount, cooldownTurns);
        } else {
            CompactionService.RunCompactionResult runResult =
                    compactionService.compactSessionContext(sessionId, runId, ctx,
                            messages, currentRunStart, toolDefs);
            if (runResult != null && runResult.outcome() == CompactionOutcome.COMPLETED) {
                return TurnResult.runCompacted(runResult.messages(), runResult.currentRunStart());
            }
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
            log.warn("Session context compaction did not complete for run {} (outcome={}); continuing",
                    runId, runResult == null ? null : runResult.outcome());
        }
        return TurnResult.compacted(CompactionOutcome.NO_PROGRESS);
    }

    private TurnResult finalizeLegacyCompaction(Long sessionId, Long runId, KernelContext ctx, int loopCount,
                                                CompactionService.CompactionDecision decision,
                                                AtomicBoolean outputExhaustedRef,
                                                int runCompactionAttempts, int runCompactionCount,
                                                int lastRunCompactionLoop,
                                                List<ChatMessageDTO> messages,
                                                List<ToolDefinitionDTO> toolDefs,
                                                int currentRunStart) {
        CompactionOutcome sessionOutcome = compactionService.compact(sessionId, runId, ctx);
        if (sessionOutcome == CompactionOutcome.COMPLETED) {
            return TurnResult.compacted(sessionOutcome);
        }
        int maxPerRun = properties.getRunner().getCompaction().getMaxPerRun();
        int cooldownTurns = properties.getRunner().getCompaction().getCooldownTurns();
        boolean outputExhausted = outputExhaustedRef.get();
        boolean hardCeiling = decision != null
                && decision.estimated() >= decision.maxInputTokens() * 0.9;
        boolean coolingDown = decision != null && !hardCeiling
                && loopCount - lastRunCompactionLoop < cooldownTurns;
        if (runCompactionAttempts >= 2) {
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
            log.warn("Run compaction attempts exhausted for run {}; sending oversized context", runId);
        } else if (runCompactionCount >= maxPerRun) {
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
            log.warn("Run compaction count reached max-per-run ({}) for run {}; sending oversized context",
                    maxPerRun, runId);
        } else if (coolingDown) {
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
            log.info("Run compaction cooling down for run {} (lastLoop={}, loop={}, cooldown={}); "
                    + "sending current context", runId, lastRunCompactionLoop, loopCount, cooldownTurns);
        } else {
            log.warn("Session compaction made no progress (outcome={}); attempting run-local compaction "
                    + "for run {} (attempt {}, runCount {})", sessionOutcome, runId,
                    runCompactionAttempts + 1, runCompactionCount);
            CompactionService.RunCompactionResult runResult = compactionService.compactRun(sessionId, runId, ctx,
                    new ArrayList<>(messages), currentRunStart, toolDefs);
            if (runResult != null && runResult.outcome() == CompactionOutcome.COMPLETED) {
                return TurnResult.runCompacted(runResult.messages(), runResult.currentRunStart());
            }
            if (outputExhausted) {
                return reclaimOversizedOrError(sessionId, runId, ctx, messages, currentRunStart, toolDefs);
            }
        }
        return TurnResult.compacted(sessionOutcome != null
                ? sessionOutcome : CompactionOutcome.NO_PROGRESS);
    }

    /**
     * Last in-memory fallback when output space is exhausted and summarization cannot free enough:
     * trim stale reasoning / oversized tool payloads before failing the run. If even that cannot
     * fit, return the terminal overflow error and let the caller try the next fallback route.
     */
    private TurnResult reclaimOversizedOrError(Long sessionId, Long runId, KernelContext ctx,
                                               List<ChatMessageDTO> messages, int currentRunStart,
                                               List<ToolDefinitionDTO> toolDefs) {
        CompactionService.RunCompactionResult reclaimed = compactionService.reclaimOversizedContext(
                sessionId, runId, ctx, messages, currentRunStart, toolDefs);
        if (reclaimed != null && reclaimed.outcome() == CompactionOutcome.COMPLETED) {
            log.info("Oversized context reclaimed in memory for run {} (postEstimate={}, target={})",
                    runId, reclaimed.postEstimate(), reclaimed.target());
            return TurnResult.runCompacted(reclaimed.messages(), reclaimed.currentRunStart());
        }
        log.warn("Context overflow could not be recovered for run {} (reclaimOutcome={})",
                runId, reclaimed == null ? null : reclaimed.outcome());
        return TurnResult.error(RunnerConstants.RUN_CONTEXT_OVERFLOW_MSG);
    }
}
