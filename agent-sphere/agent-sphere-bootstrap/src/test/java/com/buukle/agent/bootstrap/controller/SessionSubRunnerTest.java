package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.sub.agent.ToolRefs;
import com.buukle.agent.instance.dtvo.vo.AgentSubAgentRunVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.spi.AgentSubAgentRunSpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.complete.LlmStreamStats;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.model.spi.ModelProviderSpi;
import com.buukle.agent.model.spi.RouteSpi;
import com.buukle.agent.runtime.kernel.config.FallbackRouteExecutor;
import com.buukle.agent.runtime.kernel.config.LlmRequestConfigurer;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.constants.ExecBindingKeys;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.port.ChatAttachmentResolver;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.port.vo.FlowEventType;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.prompt.RunPromptBuilder;
import com.buukle.agent.runtime.kernel.runner.sub.SessionSubRunner;
import com.buukle.agent.runtime.kernel.runner.sub.SubAgentConstants;
import com.buukle.agent.runtime.kernel.runner.sub.SubAgentPolicy;
import com.buukle.agent.runtime.kernel.runner.sub.SubRunOutcome;
import com.buukle.agent.runtime.kernel.tool.ToolExecutor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RSet;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class SessionSubRunnerTest {

    private static final String TOOL_REF = ToolRefs.agent(SubAgentConstants.DELEGATE_TOOL);

    @Mock
    ModelProviderSpi modelProviderSpi;
    @Mock
    ApiKeySpi apiKeySpi;
    @Mock
    RedissonClient redissonClient;
    @Mock
    ApplicationEventPublisher eventPublisher;
    @Mock
    ToolExecutor toolExecutor;
    @Mock
    RouteSpi routeSpi;
    @Mock
    InstanceSpi instanceSpi;
    @Mock
    AgentSubAgentRunSpi subAgentRunSpi;

    SessionSubRunner executor;
    SubAgentPolicy subAgentPolicy;

    @BeforeEach
    void setUp() {
        RouteListBuilder routeListBuilder = new RouteListBuilder(routeSpi, instanceSpi, modelProviderSpi);
        KernelLlmService llmService = new KernelLlmService(modelProviderSpi, eventPublisher,
                new AgentRuntimeProperties(),
                mock(com.buukle.agent.instance.spi.AgentLlmInteractionRecordSpi.class));
        FallbackRouteExecutor fallbackRouteExecutor = new FallbackRouteExecutor();
        RSet<Object> set = mock(RSet.class);
        lenient().when(set.contains(Boolean.TRUE)).thenReturn(false);
        lenient().when(redissonClient.getSet(anyString())).thenReturn(set);
        ObjectProvider<com.buukle.agent.instance.spi.AgentTimelineSpi> timelineProvider = mock(ObjectProvider.class);
        subAgentPolicy = new SubAgentPolicy(new AgentRuntimeProperties());
        executor = new SessionSubRunner(llmService, fallbackRouteExecutor, routeListBuilder, apiKeySpi,
                toolExecutor, new RunPromptBuilder(), eventPublisher, redissonClient,
                new AgentRuntimeProperties(),
                subAgentPolicy,
                subAgentRunSpi,
                timelineProvider,
                mock(ChatAttachmentResolver.class),
                new LlmRequestConfigurer(mock(com.buukle.agent.common.config.SystemConfigSpi.class)),
                mock(com.buukle.agent.instance.spi.ToolApprovalGrantSpi.class),
                mock(com.buukle.agent.runtime.kernel.service.ToolApprovalService.class));
    }

    private RuntimeTool delegateTool(String system) {
        Map<String, Object> binding = new HashMap<>();
        binding.put(ExecBindingKeys.DELEGATE_INSTRUCTION, "delegate {{q}}");
        if (system != null) {
            binding.put(ExecBindingKeys.DELEGATE_SYSTEM, system);
        }
        return RuntimeTool.builder()
                .capabilityType(SubAgentConstants.CAPABILITY_TYPE_SUB_AGENT)
                .llmToolName(SubAgentConstants.DELEGATE_TOOL)
                .toolRef(TOOL_REF)
                .displayName("Test Sub-Agent")
                .description("test")
                .parametersSchemaJson("{\"type\":\"object\",\"properties\":{}}")
                .execBinding(binding)
                .build();
    }

    private SubRunExecutionContext rootCtx() {
        return SubRunExecutionContext.root(1L, 2L, kernelCtx());
    }

    @Test
    void singleTurn_returnsContent() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            onEvent.accept(new LLMEvent.TextDelta("final answer"));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        SubRunOutcome result = executor.execute(delegateTool(null), "{}", rootCtx(), List.of());

        assertEquals("COMPLETED", result.status());
        assertTrue(result.finalText().contains("final answer"));
    }

    @Test
    void singleTurn_longOutputIsReturnedUntruncated() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        String longText = "x".repeat(12000);
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            onEvent.accept(new LLMEvent.TextDelta(longText));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        SubRunOutcome result = executor.execute(delegateTool(null), "{}", rootCtx(), List.of());

        assertEquals("COMPLETED", result.status());
        assertEquals(12000, result.finalText().length());
    }

    @Test
    void markdownWithoutJson_isCompleted() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        String markdown = "## Summary\n- item 1\n- item 2";
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            onEvent.accept(new LLMEvent.TextDelta(markdown));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        SubRunOutcome result = executor.execute(delegateTool(null), "{}", rootCtx(), List.of());

        assertEquals("COMPLETED", result.status());
        assertEquals(markdown, result.finalText());
    }

    @Test
    void systemPrompt_isPrependedWhenAgentRefProvidesOne() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            ChatCompletionRequestDTO request = inv.getArgument(4);
            String system = request.getMessages().stream()
                    .filter(m -> "system".equals(m.getRole()))
                    .map(m -> String.valueOf(m.getContent())).reduce("", (a, b) -> a + b);
            assertTrue(system.contains("INSTANCE-SYSTEM-PROMPT"));
            onEvent.accept(new LLMEvent.TextDelta("final answer"));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        executor.execute(delegateTool("INSTANCE-SYSTEM-PROMPT"), "{}", rootCtx(), List.of());
    }

    @Test
    void recursiveCall_rejected_byAncestry() {
        SubRunExecutionContext parent = rootCtx().child(1, List.of(TOOL_REF), "call-1", null);
        SubRunOutcome result = executor.execute(delegateTool(null), "{}", parent, List.of());
        assertEquals("FAILED", result.status());
        assertTrue(result.errorMessage().contains("recursive call"));
    }

    @Test
    void depthExceeded_rejected() {
        // Current depth 3, default max nesting 3 -> over the limit on entry
        SubRunExecutionContext parent = rootCtx().child(3, List.of("agent:other"), null, null);
        SubRunOutcome result = executor.execute(delegateTool(null), "{}", parent, List.of());
        assertEquals("FAILED", result.status());
        assertTrue(result.errorMessage().contains("nested depth"));
    }

    @Test
    void start_writesParentRunIdFromOwner() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        AgentSubAgentRunVO vo = new AgentSubAgentRunVO();
        vo.setId(1000L);
        given(subAgentRunSpi.start(any(), any(), any(), any(), anyString(), anyString(), anyString()))
                .willReturn(vo);
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            onEvent.accept(new LLMEvent.TextDelta("final answer"));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        // Top level: owner=null -> parent_run_id=null
        executor.execute(delegateTool(null), "{}", rootCtx(), List.of());
        ArgumentCaptor<Long> topParent = ArgumentCaptor.forClass(Long.class);
        verify(subAgentRunSpi).start(eq(1L), eq(2L), topParent.capture(), any(), eq("AGENT"), anyString(), anyString());
        assertNull(topParent.getValue(), "top-level run parent_run_id should be null");

        // Nested: owner=99 -> parent_run_id=99
        SubRunExecutionContext nested = rootCtx().child(1, List.of("agent:other"), "parent-call", 99L);
        executor.execute(delegateTool(null), "{}", nested, List.of());
        ArgumentCaptor<Long> nestedParent = ArgumentCaptor.forClass(Long.class);
        verify(subAgentRunSpi, org.mockito.Mockito.times(2))
                .start(eq(1L), eq(2L), nestedParent.capture(), any(), eq("AGENT"), anyString(), anyString());
        assertEquals(99L, nestedParent.getValue(), "nested run parent_run_id should be the owner sub_agent_run id");
    }

    @Test
    void reasoning_eventsCarryAgentMarker() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            onEvent.accept(new LLMEvent.ReasoningDelta("reasoning step"));
            onEvent.accept(new LLMEvent.ReasoningDelta("reasoning step"));
            onEvent.accept(new LLMEvent.TextDelta("final answer"));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        List<RuntimeEventVO> reasoningEvents = new ArrayList<>();
        doAnswer(inv -> {
            reasoningEvents.add(inv.getArgument(0));
            return null;
        }).when(eventPublisher).publishEvent(any(RuntimeEventVO.class));

        executor.execute(delegateTool(null), "{}", rootCtx(), List.of());

        List<RuntimeEventDataVO> withAgentMarker = reasoningEvents.stream()
                .filter(e -> e.getEventType() instanceof FlowEventType f
                        && f == FlowEventType.REASONING_TOKEN)
                .map(RuntimeEventVO::getData)
                .filter(d -> (d.getNodeName() != null && d.getNodeName().startsWith("agent:"))
                        || (d.getResponse() != null && d.getResponse().startsWith(subAgentPolicy.markerPrefix())))
                .toList();
        assertTrue(!withAgentMarker.isEmpty(), "sub-agent reasoning events should carry nodeName=agent: or sentinel prefix");
        assertEquals(1, withAgentMarker.stream()
                        .filter(d -> d.getResponse() != null && d.getResponse().startsWith(subAgentPolicy.markerPrefix()))
                        .count(), "sentinel prefix should only appear on the first frame");
    }

    @Test
    void contactEnvelope_isAppendedAfterRenderedGoal() {
        given(apiKeySpi.getApiKeyValueForRuntime(any(), any(), any())).willReturn("test-key");
        doAnswer(inv -> {
            Consumer<LLMEvent> onEvent = inv.getArgument(5);
            ChatCompletionRequestDTO request = inv.getArgument(4);
            List<String> userMessages = request.getMessages().stream()
                    .filter(m -> "user".equals(m.getRole()))
                    .map(m -> String.valueOf(m.getContent()))
                    .toList();
            assertTrue(userMessages.size() >= 2, "should include goal rendered message + contact envelope");
            assertTrue(userMessages.get(userMessages.size() - 1).contains("v1-delegate-contact"),
                    "contact envelope should be the last user message");
            onEvent.accept(new LLMEvent.TextDelta("final answer"));
            Runnable done = inv.getArgument(6);
            done.run();
            return LlmStreamStats.empty();
        }).when(modelProviderSpi).streamWithStats(anyString(), anyString(), anyString(), anyString(),
                any(), any(), any());

        Map<String, Object> binding = new HashMap<>();
        binding.put(ExecBindingKeys.DELEGATE_INSTRUCTION, "delegate {{q}}");
        binding.put(ExecBindingKeys.DELEGATE_CONTACT,
                "{\"schema\":\"v1-delegate-contact\",\"laneKey\":\"k_a\",\"args\":{\"q\":\"1\"},\"upstream\":{\"k_b\":{\"result\":\"ok\"}}}");
        RuntimeTool tool = RuntimeTool.builder()
                .capabilityType(SubAgentConstants.CAPABILITY_TYPE_SUB_AGENT)
                .llmToolName(SubAgentConstants.DELEGATE_TOOL)
                .toolRef(TOOL_REF)
                .displayName("Test Sub-Agent")
                .description("test")
                .parametersSchemaJson("{\"type\":\"object\",\"properties\":{}}")
                .execBinding(binding)
                .build();

        executor.execute(tool, "{}", rootCtx(), List.of());
    }

    private KernelContext kernelCtx() {
        return KernelContext.builder()
                .agentInstance(instance("Headhunter"))
                .modelRoute(route())
                .build();
    }

    private static InstanceVO instance(String name) {
        InstanceVO vo = new InstanceVO();
        vo.setId(1L);
        vo.setName(name);
        vo.setSystemPrompt("You are a helpful assistant.");
        return vo;
    }

    private static ModelRouteFullVO route() {
        ModelRouteFullVO route = new ModelRouteFullVO();
        route.setId(1L);
        route.setModelName("deepseek-v4-flash");
        route.setCompany("deepseek");
        route.setBaseUrl("https://api.deepseek.com");
        route.setApiKeyId(1L);
        return route;
    }
}
