package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.runtime.kernel.constants.ExecBindingKeys;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.runner.sub.DelegateService;
import com.buukle.agent.runtime.kernel.runner.sub.SessionSubRunner;
import com.buukle.agent.runtime.kernel.runner.sub.SubAgentCoordinator;
import com.buukle.agent.runtime.kernel.runner.sub.SubRunOutcome;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class DelegateServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Mock
    ObjectProvider<SessionSubRunner> subRunnerProvider;
    @Mock
    ObjectProvider<SubAgentCoordinator> coordinatorProvider;
    @Mock
    SessionSubRunner subRunner;
    @Mock
    InstanceSpi instanceSpi;

    DelegateService service;

    @BeforeEach
    void setUp() {
        service = new DelegateService(subRunnerProvider, instanceSpi, new AgentRuntimeProperties(), coordinatorProvider);
    }

    private SubRunExecutionContext ctx() {
        return SubRunExecutionContext.root(1L, 2L, null);
    }

    private void runnerReturns(SubRunOutcome outcome) {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willReturn(outcome);
    }

    @Test
    void main_returnsInstructions_withoutSubRun() throws Exception {
        String out = service.execute("{\"goal\":\"do it\",\"mode\":\"main\"}", ctx(), List.of());
        JsonNode node = JSON.readTree(out);

        assertEquals("main", node.get("mode").asText());
        assertEquals("do it", node.get("instructions").asText());
        verify(subRunnerProvider, never()).getIfAvailable();
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void subagent_returnsPlainMarkdownTextAsCompleted() throws Exception {
        String markdown = "## Summary\n\n- item one\n- item two";
        runnerReturns(SubRunOutcome.completed(markdown, 12, 1000L));

        String out = service.execute("{\"goal\":\"do it\",\"mode\":\"subagent\",\"args\":{\"q\":\"1\"}}",
                ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals("COMPLETED", node.get("status").asText());
        assertEquals(markdown, node.get("result").asText());
        assertTrue(node.get("error").isNull());
        assertEquals(1000L, node.get("subAgentRunId").asLong());
        verify(subRunner, times(1)).execute(any(RuntimeTool.class), anyString(),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void subagent_preservesLongAndArbitraryOutputWithoutFailure() throws Exception {
        String longText = "x".repeat(12000) + "\n" + "{\"unclosed\":";
        runnerReturns(SubRunOutcome.completed(longText, 5, 7L));

        String out = service.execute("{\"goal\":\"do it\",\"mode\":\"subagent\"}", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals("COMPLETED", node.get("status").asText());
        assertEquals(longText.length(), node.get("result").asText().length());
    }

    @Test
    void subagent_preservesArgsInContactEnvelope() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willAnswer(invocation -> {
                    RuntimeTool tool = invocation.getArgument(0);
                    Object contact = tool.getExecBinding().get(ExecBindingKeys.DELEGATE_CONTACT);
                    assertNotNull(contact);
                    assertTrue(contact.toString().contains("\"q\":\"1\""));
                    return SubRunOutcome.completed("ok", 1, 1L);
                });

        String out = service.execute("{\"goal\":\"do it\",\"mode\":\"subagent\",\"args\":{\"q\":\"1\",\"n\":2}}",
                ctx(), List.of());

        assertEquals("COMPLETED", JSON.readTree(out).get("status").asText());
        verify(subRunner, times(1)).execute(any(RuntimeTool.class), org.mockito.ArgumentMatchers.eq("{\"q\":\"1\",\"n\":2}"),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void tasks_dagRunsEachKeyInParallel() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willReturn(SubRunOutcome.completed("lane-ok", 3, 11L));

        String out = service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"a","goal":"ga","args":{"x":1}},
                  {"key":"b","goal":"gb","args":{"y":2}}]}""", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals("parallel-subagents", node.get("mode").asText());
        assertEquals(2, node.get("results").size());
        assertEquals(2, node.get("overall").get("completed").asInt());
        assertEquals(0, node.get("overall").get("failed").asInt());
        verify(subRunner, times(2)).execute(any(RuntimeTool.class), anyString(),
                any(SubRunExecutionContext.class), anyList());
        verify(subRunner, times(1)).execute(any(RuntimeTool.class), org.mockito.ArgumentMatchers.eq("{\"x\":1}"),
                any(SubRunExecutionContext.class), anyList());
        verify(subRunner, times(1)).execute(any(RuntimeTool.class), org.mockito.ArgumentMatchers.eq("{\"y\":2}"),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void task_contactEnvelope_carriesUpstreamTextAndStatus() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willAnswer(inv -> {
                    RuntimeTool t = inv.getArgument(0);
                    if ("agent:a".equals(t.getToolRef())) {
                        return SubRunOutcome.completed("upstream body text", 2, 1L);
                    }
                    Object contact = t.getExecBinding().get(ExecBindingKeys.DELEGATE_CONTACT);
                    assertNotNull(contact);
                    assertTrue(contact.toString().contains("upstream body text"));
                    assertTrue(contact.toString().contains("\"status\":\"COMPLETED\""));
                    return SubRunOutcome.completed("downstream ok", 2, 2L);
                });

        String out = service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"a","goal":"ga"},
                  {"key":"b","goal":"gb","dependsOn":["a"]}]}""", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals(2, node.get("overall").get("completed").asInt());
        verify(subRunner, times(2)).execute(any(RuntimeTool.class), anyString(),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void upstreamFailure_skipsDownstreamWithoutFormatRetry() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willReturn(SubRunOutcome.timeout("Sub-agent execution timeout", 10, 1L));

        String out = service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"a","goal":"ga"},
                  {"key":"b","goal":"gb","dependsOn":["a"]}]}""", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals(2, node.get("overall").get("failed").asInt());
        assertEquals("TIMEOUT", node.get("results").get(0).get("error").get("category").asText());
        JsonNode b = node.get("results").get(1);
        assertEquals("UPSTREAM_FAILED", b.get("error").get("category").asText());
        assertTrue(b.get("error").get("message").asText().contains("a"));
        // timeout is not retryable: only lane a dispatched once, b never dispatched
        verify(subRunner, times(1)).execute(any(RuntimeTool.class), anyString(),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void retryableLlmFailure_retriedOnce_thenDownstreamDispatched() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        AtomicInteger aCalls = new AtomicInteger();
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willAnswer(inv -> {
                    RuntimeTool t = inv.getArgument(0);
                    if ("agent:a".equals(t.getToolRef())) {
                        return aCalls.getAndIncrement() == 0
                                ? SubRunOutcome.failed(SubRunOutcome.CAT_LLM_ERROR, "temporary", 1, 1L)
                                : SubRunOutcome.completed("a-ok", 1, 1L);
                    }
                    return SubRunOutcome.completed("b-ok", 1, 2L);
                });

        String out = service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"a","goal":"ga"},
                  {"key":"b","goal":"gb","dependsOn":["a"]}]}""", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals(2, node.get("overall").get("completed").asInt());
        assertEquals(2, aCalls.get());
        verify(subRunner, times(3)).execute(any(RuntimeTool.class), anyString(),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void retryableFailure_isRetriedAtMostOnce() throws Exception {
        runnerReturns(SubRunOutcome.failed(SubRunOutcome.CAT_LLM_ERROR, "still broken", 1, 1L));

        String out = service.execute("{\"goal\":\"do it\",\"mode\":\"subagent\"}", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals("FAILED", node.get("status").asText());
        assertEquals("LLM_ERROR", node.get("error").get("category").asText());
        // Single sub-agent does not use DAG retry; dispatch once
        verify(subRunner, times(1)).execute(any(RuntimeTool.class), anyString(),
                any(SubRunExecutionContext.class), anyList());
    }

    @Test
    void subagent_topLevel_withCoordinator_returnsRunningReference() throws Exception {
        SubAgentCoordinator coordinator = org.mockito.Mockito.mock(SubAgentCoordinator.class);
        given(coordinatorProvider.getIfAvailable()).willReturn(coordinator);
        given(coordinator.submitSingle(any(), anyList(), any(), anyString(), any()))
                .willReturn("{\"status\":\"running\",\"subAgentRunId\":42}");

        String out = service.execute("{\"goal\":\"do it\",\"mode\":\"subagent\"}", ctx(), List.of());

        assertEquals("running", JSON.readTree(out).get("status").asText());
        assertEquals(42L, JSON.readTree(out).get("subAgentRunId").asLong());
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void subagent_followUp_delegatesToCoordinator() throws Exception {
        SubAgentCoordinator coordinator = org.mockito.Mockito.mock(SubAgentCoordinator.class);
        given(coordinatorProvider.getIfAvailable()).willReturn(coordinator);
        given(coordinator.submitFollowUp(any(), anyList(), any(), eq(77L), isNull(), any()))
                .willReturn("{\"status\":\"running\",\"subAgentRunId\":77}");

        String out = service.execute(
                "{\"goal\":\"continue\",\"mode\":\"subagent\",\"subAgentRunId\":77}", ctx(), List.of());

        assertEquals("running", JSON.readTree(out).get("status").asText());
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void tasks_requiresSubagentMode() throws Exception {
        String out = service.execute("""
                {"goal":"dag","mode":"main","tasks":[{"key":"a","goal":"ga"}]}""", ctx(), List.of());
        assertTrue(JSON.readTree(out).has("error"));
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void tasks_cycleReturnsError() throws Exception {
        String out = service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"a","goal":"ga","dependsOn":["b"]},
                  {"key":"b","goal":"gb","dependsOn":["a"]}]}""", ctx(), List.of());

        assertTrue(JSON.readTree(out).has("error"));
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void unknownDependsOn_returnsError() throws Exception {
        String out = service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"a","goal":"ga","dependsOn":["missing"]}]}""", ctx(), List.of());
        assertTrue(JSON.readTree(out).has("error"));
    }

    @Test
    void agentRefNotFound_returnsFailedOutcome() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(instanceSpi.getInstance(999L)).willReturn(null);

        String out = service.execute(
                "{\"goal\":\"g\",\"mode\":\"subagent\",\"agentRef\":\"instance:999\"}", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals("FAILED", node.get("status").asText());
        assertEquals("INVALID_DEFINITION", node.get("error").get("category").asText());
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void agentRefInvalidFormat_returnsFailedOutcome() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        String out = service.execute(
                "{\"goal\":\"g\",\"mode\":\"subagent\",\"agentRef\":\"bogus\"}", ctx(), List.of());

        JsonNode node = JSON.readTree(out);
        assertEquals("FAILED", node.get("status").asText());
        verify(subRunner, never()).execute(any(), anyString(), any(), anyList());
    }

    @Test
    void captor_buildsDistinctTaskToolRefs() throws Exception {
        given(subRunnerProvider.getIfAvailable()).willReturn(subRunner);
        given(subRunner.execute(any(RuntimeTool.class), anyString(), any(SubRunExecutionContext.class), anyList()))
                .willReturn(SubRunOutcome.completed("ok", 1, 1L));

        service.execute("""
                {"goal":"dag","mode":"subagent","tasks":[
                  {"key":"alpha","goal":"ga"},{"key":"beta","goal":"gb"}]}""", ctx(), List.of());

        ArgumentCaptor<RuntimeTool> captor = ArgumentCaptor.forClass(RuntimeTool.class);
        verify(subRunner, times(2)).execute(captor.capture(), anyString(),
                any(SubRunExecutionContext.class), anyList());
        assertTrue(captor.getAllValues().stream().anyMatch(t -> "agent:alpha".equals(t.getToolRef())));
        assertTrue(captor.getAllValues().stream().anyMatch(t -> "agent:beta".equals(t.getToolRef())));
    }
}
