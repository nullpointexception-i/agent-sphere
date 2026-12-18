package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.instance.dtvo.dto.SubAgentReportDTO;
import com.buukle.agent.instance.dtvo.vo.AgentSubAgentRunVO;
import com.buukle.agent.instance.spi.AgentSubAgentRunSpi;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.SubAgentReportSpi;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.runner.sub.DelegateTask;
import com.buukle.agent.runtime.kernel.runner.sub.SubAgentCoordinator;
import com.buukle.agent.runtime.kernel.runner.sub.SubRunOutcome;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class SubAgentCoordinatorTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Mock
    AgentSubAgentRunSpi runSpi;
    @Mock
    SubAgentReportSpi reportSpi;
    @Mock
    ObjectProvider<AgentTimelineSpi> timelineSpiProvider;

    SubAgentCoordinator coordinator;

    @BeforeEach
    void setUp() {
        coordinator = new SubAgentCoordinator(runSpi, reportSpi, new AgentRuntimeProperties(), timelineSpiProvider);
    }

    @AfterEach
    void tearDown() {
        coordinator.shutdown();
    }

    private SubRunExecutionContext ctx() {
        return SubRunExecutionContext.root(1L, 2L, null);
    }

    private AgentSubAgentRunVO run(long id, long sessionId, String status) {
        AgentSubAgentRunVO vo = new AgentSubAgentRunVO();
        vo.setId(id);
        vo.setSessionId(sessionId);
        vo.setStatus(status);
        return vo;
    }

    @Test
    void submitSingle_returnsImmediately_andDeliversReportAsynchronously() throws Exception {
        given(runSpi.start(eq(1L), eq(2L), isNull(), isNull(), anyString(), anyString(), anyString(),
                isNull(), isNull())).willReturn(run(101L, 1L, "RUNNING"));

        String out = coordinator.submitSingle(ctx(), List.of(),
                new DelegateTask("delegate", "goal", null, List.of(), null), "desc",
                (task, upstream, runId, name, parentCtx, tools) ->
                        SubRunOutcome.completed("plain markdown answer", 7, runId));

        JsonNode immediate = JSON.readTree(out);
        assertEquals("running", immediate.get("status").asText());
        assertEquals(101L, immediate.get("subAgentRunId").asLong());

        ArgumentCaptor<SubAgentReportDTO> captor = ArgumentCaptor.forClass(SubAgentReportDTO.class);
        verify(reportSpi, timeout(3000)).enqueue(captor.capture());
        SubAgentReportDTO report = captor.getValue();
        assertEquals("subagent", report.getKind());
        assertEquals(101L, report.getSubAgentRunId());
        assertEquals(1L, report.getParentSessionId());
        assertEquals(2L, report.getParentRunId());
        assertEquals("COMPLETED", report.getStatus());
        JsonNode payload = JSON.readTree(report.getPayloadJson());
        assertEquals("plain markdown answer", payload.get("result").asText());
        verify(runSpi).finishResult(101L, "COMPLETED", "plain markdown answer", null, null, 7L);
    }

    @Test
    void submitDag_runsDependenciesInOrder_andEnqueuesGroupReport() throws Exception {
        AtomicInteger ids = new AtomicInteger(200);
        given(runSpi.start(eq(1L), eq(2L), isNull(), isNull(), anyString(), anyString(), anyString(), any(),
                anyString())).willAnswer(inv -> run(ids.incrementAndGet(), 1L, "RUNNING"));
        AtomicInteger aCalls = new AtomicInteger();
        AtomicReference<String> bUpstreamResult = new AtomicReference<>();

        String out = coordinator.submitDag(ctx(), List.of(), List.of(
                new DelegateTask("a", "ga", null, List.of(), null),
                new DelegateTask("b", "gb", null, List.of("a"), null)), (task, upstream, runId, name, parentCtx, tools) -> {
            if ("a".equals(task.key())) {
                aCalls.incrementAndGet();
                return SubRunOutcome.completed("A RESULT", 1, runId);
            }
            SubRunOutcome up = upstream.get("a");
            bUpstreamResult.set(up != null ? up.finalText() : null);
            return SubRunOutcome.completed("B RESULT", 1, runId);
        });

        JsonNode immediate = JSON.readTree(out);
        assertEquals("running", immediate.get("status").asText());
        assertNotNull(immediate.get("groupId").asText());

        ArgumentCaptor<SubAgentReportDTO> captor = ArgumentCaptor.forClass(SubAgentReportDTO.class);
        verify(reportSpi, timeout(3000)).enqueue(captor.capture());
        SubAgentReportDTO report = captor.getValue();
        assertEquals("subagent-group", report.getKind());
        assertEquals("COMPLETED", report.getStatus());
        JsonNode payload = JSON.readTree(report.getPayloadJson());
        assertEquals(2, payload.get("overall").get("completed").asInt());
        assertEquals(2, payload.get("results").size());
        assertEquals("a", payload.get("results").get(0).get("key").asText());
        assertEquals("A RESULT", payload.get("results").get(0).get("result").asText());
        assertEquals("B RESULT", payload.get("results").get(1).get("result").asText());
        assertEquals("A RESULT", bUpstreamResult.get());
        assertEquals(1, aCalls.get());
    }

    @Test
    void submitDag_retriesOnlyRetryableLlmFailure() throws Exception {
        AtomicInteger ids = new AtomicInteger(300);
        given(runSpi.start(eq(1L), eq(2L), isNull(), isNull(), anyString(), anyString(), anyString(), any(),
                anyString())).willAnswer(inv -> run(ids.incrementAndGet(), 1L, "RUNNING"));
        AtomicInteger aCalls = new AtomicInteger();

        coordinator.submitDag(ctx(), List.of(), List.of(new DelegateTask("a", "ga", null, List.of(), null)),
                (task, upstream, runId, name, parentCtx, tools) -> aCalls.getAndIncrement() == 0
                        ? SubRunOutcome.failed(SubRunOutcome.CAT_LLM_ERROR, "temporary", 1, runId)
                        : SubRunOutcome.completed("recovered", 1, runId));

        ArgumentCaptor<SubAgentReportDTO> captor = ArgumentCaptor.forClass(SubAgentReportDTO.class);
        verify(reportSpi, timeout(3000)).enqueue(captor.capture());
        assertEquals("COMPLETED", captor.getValue().getStatus());
        JsonNode payload = JSON.readTree(captor.getValue().getPayloadJson());
        assertEquals("recovered", payload.get("results").get(0).get("result").asText());
        assertEquals(2, aCalls.get());
    }

    @Test
    void submitDag_doesNotRetryTimeout() throws Exception {
        given(runSpi.start(eq(1L), eq(2L), isNull(), isNull(), anyString(), anyString(), anyString(), any(),
                anyString())).willReturn(run(401L, 1L, "RUNNING"));
        AtomicInteger calls = new AtomicInteger();

        coordinator.submitDag(ctx(), List.of(), List.of(new DelegateTask("a", "ga", null, List.of(), null)),
                (task, upstream, runId, name, parentCtx, tools) -> {
                    calls.incrementAndGet();
                    return SubRunOutcome.timeout("timeout", 1, runId);
                });

        ArgumentCaptor<SubAgentReportDTO> captor = ArgumentCaptor.forClass(SubAgentReportDTO.class);
        verify(reportSpi, timeout(3000)).enqueue(captor.capture());
        assertEquals("FAILED", captor.getValue().getStatus());
        assertEquals(1, calls.get());
    }

    @Test
    void submitFollowUp_missingRunReturnsError() throws Exception {
        given(runSpi.getById(999L)).willReturn(null);

        String out = coordinator.submitFollowUp(ctx(), List.of(),
                new DelegateTask("delegate", "again", null, List.of(), null), 999L, null,
                (task, upstream, runId, name, parentCtx, tools) -> SubRunOutcome.completed("x", 1, runId));

        assertTrue(JSON.readTree(out).has("error"));
    }

    @Test
    void submitFollowUp_marksExistingRunRunningAndReportsUnderSameId() throws Exception {
        given(runSpi.getById(555L)).willReturn(run(555L, 1L, "COMPLETED"));
        AtomicReference<Long> seenId = new AtomicReference<>();

        String out = coordinator.submitFollowUp(ctx(), List.of(),
                new DelegateTask("delegate", "again", null, List.of(), null), 555L, "follow-up",
                (task, upstream, runId, name, parentCtx, tools) -> {
                    seenId.set(runId);
                    return SubRunOutcome.completed("continued", 2, runId);
                });

        assertEquals("running", JSON.readTree(out).get("status").asText());
        verify(runSpi).markRunning(555L);
        ArgumentCaptor<SubAgentReportDTO> captor = ArgumentCaptor.forClass(SubAgentReportDTO.class);
        verify(reportSpi, timeout(3000)).enqueue(captor.capture());
        assertEquals(555L, captor.getValue().getSubAgentRunId());
        assertEquals(555L, seenId.get());
    }

    @Test
    void submitFollowUp_whileRunning_queuesAndRunsAfterCurrentTurn() throws Exception {
        given(runSpi.start(eq(1L), eq(2L), isNull(), isNull(), anyString(), anyString(), anyString(),
                isNull(), isNull())).willReturn(run(700L, 1L, "RUNNING"));
        given(runSpi.getById(700L)).willReturn(run(700L, 1L, "RUNNING"));
        java.util.concurrent.CountDownLatch entered = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch release = new java.util.concurrent.CountDownLatch(1);
        AtomicInteger calls = new AtomicInteger();

        coordinator.submitSingle(ctx(), List.of(),
                new DelegateTask("delegate", "first", null, List.of(), null), "desc",
                (task, upstream, runId, name, parentCtx, tools) -> {
                    calls.incrementAndGet();
                    if ("first".equals(task.goal())) {
                        entered.countDown();
                        try {
                            release.await(3, java.util.concurrent.TimeUnit.SECONDS);
                        } catch (InterruptedException e) {
                            Thread.currentThread().interrupt();
                        }
                        return SubRunOutcome.completed("first result", 1, runId);
                    }
                    return SubRunOutcome.completed("second result", 1, runId);
                });
        assertTrue(entered.await(3, java.util.concurrent.TimeUnit.SECONDS));

        String queued = coordinator.submitFollowUp(ctx(), List.of(),
                new DelegateTask("delegate", "second", null, List.of(), null), 700L, "desc",
                (task, upstream, runId, name, parentCtx, tools) -> {
                    calls.incrementAndGet();
                    return SubRunOutcome.completed("second result", 1, runId);
                });
        assertTrue(JSON.readTree(queued).get("output").asText().contains("queued"));
        release.countDown();

        ArgumentCaptor<SubAgentReportDTO> captor = ArgumentCaptor.forClass(SubAgentReportDTO.class);
        verify(reportSpi, timeout(3000)).enqueue(captor.capture());
        JsonNode payload = JSON.readTree(captor.getValue().getPayloadJson());
        assertEquals("second result", payload.get("result").asText());
        assertEquals(2, calls.get());
    }
}
