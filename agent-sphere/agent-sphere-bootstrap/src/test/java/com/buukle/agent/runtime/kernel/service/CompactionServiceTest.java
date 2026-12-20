package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.bootstrap.support.TestMaps;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.AgentRuntimeProperties.RunnerConfig.CompactionTier;
import com.buukle.agent.instance.spi.AgentCompactRecordSpi;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessagePartDTO;
import com.buukle.agent.model.dtvo.dto.complete.FunctionDefinitionDTO;
import com.buukle.agent.model.dtvo.dto.complete.ToolCallDTO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.model.dtvo.dto.complete.ToolDefinitionDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.runtime.kernel.config.FallbackRouteExecutor;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

/**
 * The compaction threshold must include tool schemas: a production 32k route (max_input=32000, 10 tools ≈ 11.7k tokens)
 * returned 400 on an actual request of 32,852 tokens while the messages estimate was only 19,953 — below 0.7×32000=22,400,
 * so compaction never triggered. This test locks in "messages + tools × 1.1" using the real character counts of the failing request.
 */
class CompactionServiceTest {

    private CompactionService service;
    private AgentRuntimeProperties props;

    @BeforeEach
    void setUp() {
        props = new AgentRuntimeProperties();
        props.getRunner().getCompaction().setBudgetRatio(0.7);
        service = new CompactionService(props,
                mock(RunSpi.class), mock(SessionSpi.class), mock(KernelLlmService.class),
                mock(ApiKeySpi.class), mock(AgentCompactRecordSpi.class),
                mock(AgentToolCallRecordSpi.class), mock(ApplicationEventPublisher.class),
                mock(RouteListBuilder.class), mock(FallbackRouteExecutor.class),
                mock(LlmRequestConfigurer.class));
    }

    private static ModelRouteFullVO route(long id, Long maxInput) {
        ModelRouteFullVO route = new ModelRouteFullVO();
        route.setId(id);
        route.setMaxInputTokens(maxInput);
        return route;
    }

    /** Reproduce the failing request: messages 58,564 chars + tool args 1,295 chars; the JSON of 10 tools is about 35k chars. */
    private static List<ChatMessageDTO> failingMessages() {
        ToolCallDTO call = ToolCallDTO.builder()
                .id("call-1").type("function")
                .function(FunctionDefinitionDTO.builder()
                        .name("builtin_5").arguments("y".repeat(1295)).build())
                .build();
        return List.of(new ChatMessageDTO()
                .setRole("assistant")
                .setContent("x".repeat(58_564))
                .setToolCalls(List.of(call)));
    }

    private static List<ToolDefinitionDTO> toolsWithJsonChars(int descriptionChars) {
        return List.of(ToolDefinitionDTO.builder()
                .type("function")
                .function(FunctionDefinitionDTO.builder()
                        .name("builtin_5")
                        .description("d".repeat(descriptionChars))
                        .parameters(TestMaps.map())
                        .build())
                .build());
    }

    @Test
    void messagesAloneStaysUnderBudget_butToolsPushItOver() {
        ModelRouteFullVO route = route(101L, 32_000L);
        // 18,000 chars -> 10,000 tokens; x1.1=11,000 < 22,400
        List<ChatMessageDTO> messages = List.of(
                new ChatMessageDTO().setRole("user").setContent("u".repeat(18_000)));
        List<ToolDefinitionDTO> tools = toolsWithJsonChars(40_000);

        assertFalse(service.shouldCompact(messages, route, List.of()),
                "messages alone stay under budget");

        // tools 40,000 chars → ≈11,429 tokens (JSON uses the 3.5 divisor); total ≈23,571 > 22,400
        assertTrue(service.shouldCompact(messages, route, tools),
                "tool schemas must count toward the threshold; otherwise the real prompt overflows 32k first");
    }

    @Test
    void safetyFactorCatchesBorderlineCase() {
        ModelRouteFullVO route = route(101L, 32_000L);
        // 38,000 chars → 21,111 tokens (without the safety factor, < 22,400); ×1.1 ≈23,222 > 22,400
        List<ChatMessageDTO> messages = List.of(
                new ChatMessageDTO().setRole("user").setContent("u".repeat(38_000)));

        assertTrue(service.shouldCompact(messages, route, List.of()),
                "the 10% safety factor must cover low character-density estimates");
    }

    @Test
    void chineseDensityTriggersCompactionWhereOldDivisorDidNot() {
        ModelRouteFullVO route = route(101L, 32_000L);
        // 40,000 chars: old divisor 3 → 13,333×1.1≈14,667 (not triggered); 1.8 → 22,222×1.1≈24,444 (triggered)
        List<ChatMessageDTO> messages = List.of(
                new ChatMessageDTO().setRole("user").setContent("\u4E2D".repeat(40_000)));

        assertTrue(service.shouldCompact(messages, route, List.of()),
                "1.8 chars/token lets CJK conversation trigger compaction before overflow");
    }

    @Test
    void infeasibleCompactionIsSkipped_whenFixedPartExceedsMaxInput() {
        // Production route 4: max_input=20000; the main system (30k chars≈16.7k) + tools (35k chars≈19.4k) already exceed the hard cap.
        ModelRouteFullVO route = route(4L, 20_000L);
        List<ChatMessageDTO> messages = new ArrayList<>();
        messages.add(new ChatMessageDTO().setRole("system").setContent("s".repeat(30_000)));
        messages.add(new ChatMessageDTO().setRole("user").setContent("hi"));
        List<ToolDefinitionDTO> tools = toolsWithJsonChars(35_000);

        assertFalse(service.shouldCompact(messages, route, tools),
                "fixed overhead already exceeds max_input; compaction is impossible and must be skipped");
        assertFalse(service.shouldCompact(messages, route, tools),
                "repeated checks must also skip and warn only once per route");
    }

    @Test
    void reducibleHistoryStillCompacts_whenFixedPartFitsBudget() {
        ModelRouteFullVO route = route(4L, 20_000L);
        List<ChatMessageDTO> messages = new ArrayList<>();
        messages.add(new ChatMessageDTO().setRole("system").setContent("s".repeat(6_000)));
        messages.add(new ChatMessageDTO().setRole("user").setContent("u".repeat(60_000)));
        // Fixed part ≈ 3,334+3,334=6,668 < max_input 20,000; history can still be compacted → must trigger.
        List<ToolDefinitionDTO> tools = toolsWithJsonChars(6_000);

        assertTrue(service.shouldCompact(messages, route, tools),
                "history compaction remains effective while the fixed part fits the hard limit");
    }

    @Test
    void imagePartsCountTowardsEstimate() {
        ModelRouteFullVO route = route(101L, 20_000L);
        List<ChatMessagePartDTO> parts = new ArrayList<>();
        for (int i = 0; i < 15; i++) {
            parts.add(new ChatMessagePartDTO()
                    .setType(ChatMessagePartDTO.TYPE_IMAGE_URL)
                    .setImageUrl(new ChatMessagePartDTO.ImageUrl().setUrl("data:image/png;base64,xxx")));
        }
        List<ChatMessageDTO> messages = List.of(new ChatMessageDTO()
                .setRole("user")
                .setContent(parts));

        // 15 images at 1,000 tokens each; budget 14,000, ×1.1 gives 16,500 → must trigger
        assertTrue(service.shouldCompact(messages, route, List.of()),
                "image tokens must be counted so multimodal requests do not compact too late");
    }

    @Test
    void triggerIsIndependentFromOutputCap() {
        ModelRouteFullVO route = route(101L, 32_000L);
        List<ChatMessageDTO> messages = List.of(
                new ChatMessageDTO().setRole("user").setContent("u".repeat(21_000)));

        // Budget 0.7×32000=22,400; 21,000/1.8×1.1≈12,834 → not triggered (independent of the output cap)
        assertFalse(service.shouldCompact(messages, route, List.of()));
    }

    @Test
    void requestMaxOutputShrinksToRemainingContext() {
        // route 4: 1M context, 384k nominal output; margin = 5%
        assertEquals(384_000, service.resolveRequestMaxOutput(1_000_000L, 200_000L, 384_000));
        assertEquals(384_000, service.resolveRequestMaxOutput(1_000_000L, 500_000L, 384_000));
        assertEquals(300_000, service.resolveRequestMaxOutput(1_000_000L, 650_000L, 384_000));
        assertEquals(200_000, service.resolveRequestMaxOutput(1_000_000L, 750_000L, 384_000));
        assertEquals(0, service.resolveRequestMaxOutput(1_000_000L, 990_000L, 384_000));
    }

    @Test
    void nominalChatOutputPrefersInstanceThenRoute() {
        assertEquals(20_000, service.resolveNominalChatMaxOutput(20_000, 384_000L));
        assertEquals(384_000, service.resolveNominalChatMaxOutput(null, 384_000L));
        assertEquals(16_000, service.resolveNominalChatMaxOutput(null, null));
    }

    @Test
    void cursorStopsAtLastActuallyIncludedRun() {
        RunVO first = run(11L, "a".repeat(10_000));
        RunVO second = run(12L, "b".repeat(10_000));
        // Each run's body is truncated to 2,000 chars first (≈1,112 tokens); a 1,500 cap fits only the first
        CompactionService.CompactInput input = service.buildCompactInput(
                1L, List.of(first, second), 1_500);

        assertEquals(11L, input.lastRunId(), "cursor must advance only to the last run actually written to the summary");
        assertEquals(1, input.includedRuns());
        assertFalse(input.truncated());
    }

    @Test
    void oversizedFirstRunIsTruncatedAndIncluded_notSkipped() {
        RunVO huge = run(21L, "x".repeat(100_000));
        RunVO newer = run(22L, "y".repeat(1_000));
        CompactionService.CompactInput input = service.buildCompactInput(
                1L, List.of(huge, newer), 1_000);

        assertEquals(21L, input.lastRunId(),
                "an oversized first run must be truncated and included; never skip it to summarize newer runs");
        assertEquals(1, input.includedRuns());
        assertTrue(input.truncated());
        assertTrue(input.text().contains("[truncated"), "truncation must be explicitly marked");
    }

    @Test
    void onlyFinishedRunsAreEligibleForCompaction() {
        assertTrue(CompactionService.isCompactionEligible("COMPLETED"));
        assertTrue(CompactionService.isCompactionEligible("FAILED"));
        assertTrue(CompactionService.isCompactionEligible("CANCELLED"));
        assertFalse(CompactionService.isCompactionEligible("RUNNING"));
        assertFalse(CompactionService.isCompactionEligible("WAITING"));
        assertFalse(CompactionService.isCompactionEligible("AWAITING_USER"));
    }

    private static RunVO run(Long id, String userMessage) {
        RunVO run = new RunVO();
        run.setId(id);
        run.setSessionId(1L);
        run.setUserMessage(userMessage);
        return run;
    }

    @Test
    void tierSelectionInterpolatesTriggerOnly() {
        props.getRunner().getCompaction().setTiers(List.of(
                tier(64_000L, 50_000L),
                tier(128_000L, 100_000L)));

        CompactionTier at64 = service.resolveTier(64_000L);
        assertEquals(50_000L, at64.getTriggerTokens());

        CompactionTier at96 = service.resolveTier(96_000L);
        assertEquals(75_000L, at96.getTriggerTokens());
    }

    @Test
    void calibrationCanPreventFalsePositiveCompaction() {
        props.getRunner().getCompaction().setTiers(List.of(
                tier(64_000L, 50_000L)));
        ModelRouteFullVO route = route(201L, 64_000L);
        List<ChatMessageDTO> messages = List.of(
                new ChatMessageDTO().setRole("user").setContent("x".repeat(100_000)));

        assertTrue(service.shouldCompact(messages, route, List.of()),
                "without calibration 100k chars estimate about 55.5k, above the 50k trigger");

        service.recordCalibration(201L, 10_000, 8_000); // ratio 0.8
        assertFalse(service.shouldCompact(messages, route, List.of()),
                "after calibration the estimate is about 46.7k and must not trigger");
    }

    @Test
    void calibrationIgnoresAbnormalRatio() {
        props.getRunner().getCompaction().setTiers(List.of(
                tier(64_000L, 50_000L)));
        ModelRouteFullVO route = route(202L, 64_000L);
        List<ChatMessageDTO> messages = List.of(
                new ChatMessageDTO().setRole("user").setContent("x".repeat(100_000)));

        service.recordCalibration(202L, 10_000, 30_000); // ratio 3.0, abnormal
        assertTrue(service.shouldCompact(messages, route, List.of()),
                "abnormal calibration ratios must be ignored");
    }

    private static CompactionTier tier(long maxInput, long trigger) {
        CompactionTier tier = new CompactionTier();
        tier.setMaxInputTokens(maxInput);
        tier.setTriggerTokens(trigger);
        return tier;
    }

    @Test
    void missingMaxInputFallsBackWithoutThrowing() {
        ModelRouteFullVO route = route(999L, null);
        // Default 1M → budget 700k; these messages are far below the threshold; only verify no exception is thrown
        assertFalse(service.shouldCompact(failingMessages(), route, toolsWithJsonChars(100)));
    }

    @Test
    void estimateMessagesTokensCountsReasoning() {
        ChatMessageDTO msg = new ChatMessageDTO()
                .setRole("assistant")
                .setContent("answer");
        long without = service.estimateMessagesTokens(List.of(msg));
        msg.setReasoningContent("r".repeat(1800));
        long with = service.estimateMessagesTokens(List.of(msg));

        assertTrue(with - without >= 550,
                "reasoning must be counted in the context budget so restored runs do not underestimate the request");
        assertEquals(600, service.estimateReasoningTokens("r".repeat(1800)),
                "English reasoning uses the 3.0 chars/token divisor to avoid the 1.8 Chinese-prose overestimate");
        assertEquals(1000, service.estimateReasoningTokens("\u4E2D".repeat(1800)),
                "Chinese reasoning keeps the 1.8 chars/token divisor");
        assertEquals(16_000, service.estimateReasoningTokens("r".repeat(48_000)),
                "Production DeepSeek reasoning of 48,000 ASCII chars was about 16,000 tokens");
    }
}
