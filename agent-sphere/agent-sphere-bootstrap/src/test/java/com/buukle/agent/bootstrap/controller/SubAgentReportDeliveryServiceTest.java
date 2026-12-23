package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.SubAgentReportVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.SubAgentReportSpi;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.orchestration.background.SubAgentReportDeliveryService;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.runtime.orchestration.wait.WaitResumeDispatcher;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class SubAgentReportDeliveryServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Mock
    SubAgentReportSpi reportSpi;
    @Mock
    RunSpi runSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    SessionInputManager inputManager;
    @Mock
    RuntimeOrchestrator orchestrator;
    @Mock
    ApplicationEventPublisher eventPublisher;
    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    WaitResumeDispatcher waitResumeDispatcher;
    @Mock
    com.buukle.agent.instance.spi.UserSpi userSpi;

    SubAgentReportDeliveryService service;

    @BeforeEach
    void setUp() {
        service = new SubAgentReportDeliveryService(reportSpi, runSpi, sessionSpi, inputManager,
                orchestrator, eventPublisher, pendingWaitSpi, waitResumeDispatcher, userSpi);
    }

    private RunVO run(long id) {
        RunVO run = new RunVO();
        run.setId(id);
        return run;
    }

    private SessionVO session(long id) {
        SessionVO s = new SessionVO();
        s.setId(id);
        s.setTenantId(1L);
        s.setCreatedBy("tester");
        s.setRunMode("INTERACTIVE");
        return s;
    }

    private SubAgentReportVO singleReport(String result) {
        SubAgentReportVO r = new SubAgentReportVO();
        r.setReportId("r-1");
        r.setParentSessionId(1L);
        r.setParentRunId(2L);
        r.setSubAgentRunId(10L);
        r.setGroupId(null);
        r.setKind("subagent");
        r.setStatus("COMPLETED");
        r.setPayloadJson("{\"kind\":\"subagent\",\"status\":\"COMPLETED\",\"result\":" + JSON.valueToTree(result)
                + ",\"durationMs\":5,\"subAgentRunId\":10,\"taskKey\":\"delegate\",\"displayName\":\"research\"}");
        return r;
    }

    @Test
    void activeParent_queuesBackgroundResultMessage() {
        given(reportSpi.listPending(20)).willReturn(List.of(singleReport("hello parent")));
        given(reportSpi.claim("r-1")).willReturn(singleReport("hello parent"));
        given(sessionSpi.getSession(1L)).willReturn(session(1L));
        given(sessionSpi.getSessionShared(1L)).willReturn(session(1L));
        given(runSpi.findActiveRun(1L)).willReturn(run(2L));

        int delivered = service.deliverPending();

        assertEquals(1, delivered);
        ArgumentCaptor<String> message = ArgumentCaptor.forClass(String.class);
        verify(inputManager).queue(eq(1L), message.capture(), isNull(), eq(false), anyList(), isNull());
        assertTrue(message.getValue().contains("<background-result kind=\"subagent\""));
        assertTrue(message.getValue().contains("subAgentRunId=\"10\""));
        assertTrue(message.getValue().contains("hello parent"));
        verify(reportSpi).markDelivered("r-1");
    }

    @Test
    void idleParent_startsNewBackgroundRun() {
        given(reportSpi.listPending(20)).willReturn(List.of(singleReport("idle result")));
        given(reportSpi.claim("r-1")).willReturn(singleReport("idle result"));
        given(sessionSpi.getSession(1L)).willReturn(session(1L));
        given(runSpi.findActiveRun(1L)).willReturn(null);
        given(runSpi.createRun(any(CreateRunDTO.class))).willReturn(run(77L));

        int delivered = service.deliverPending();

        assertEquals(1, delivered);
        ArgumentCaptor<CreateRunDTO> dto = ArgumentCaptor.forClass(CreateRunDTO.class);
        verify(runSpi).createRun(dto.capture());
        assertEquals("BACKGROUND", dto.getValue().getPromptSource());
        verify(orchestrator).asyncHandleUserMessage(any(RunVO.class), eq(1L), anyString(), isNull(), eq(false), anyList());
        verify(reportSpi).markDelivered("r-1");
    }

    @Test
    void groupReport_rendersPerLaneResultsAndErrors() {
        SubAgentReportVO report = new SubAgentReportVO();
        report.setReportId("g-1");
        report.setParentSessionId(1L);
        report.setGroupId("g-xyz");
        report.setKind("subagent-group");
        report.setStatus("PARTIAL");
        report.setPayloadJson("""
                {"kind":"subagent-group","groupId":"g-xyz",
                 "overall":{"total":2,"completed":1,"failed":1,"failedKeys":["b"]},
                 "results":[
                   {"key":"a","status":"COMPLETED","result":"A OK","subAgentRunId":11},
                   {"key":"b","status":"TIMEOUT","result":null,"error":{"category":"TIMEOUT","message":"timed out"},
                    "subAgentRunId":12}]}""");
        given(reportSpi.listPending(20)).willReturn(List.of(report));
        given(reportSpi.claim("g-1")).willReturn(report);
        given(sessionSpi.getSession(1L)).willReturn(session(1L));
        given(sessionSpi.getSessionShared(1L)).willReturn(session(1L));
        given(runSpi.findActiveRun(1L)).willReturn(run(3L));

        service.deliverPending();

        ArgumentCaptor<String> message = ArgumentCaptor.forClass(String.class);
        verify(inputManager).queue(eq(1L), message.capture(), isNull(), eq(false), anyList(), isNull());
        String text = message.getValue();
        assertTrue(text.contains("<background-result kind=\"subagent-group\""));
        assertTrue(text.contains("groupId=\"g-xyz\""));
        assertTrue(text.contains("<subagent-result key=\"a\""));
        assertTrue(text.contains("A OK"));
        assertTrue(text.contains("<subagent-result key=\"b\""));
        assertTrue(text.contains("timed out"));
    }

    @Test
    void missingClaim_skipsConcurrentDelivery() {
        given(reportSpi.listPending(20)).willReturn(List.of(singleReport("x")));
        given(reportSpi.claim("r-1")).willReturn(null);

        int delivered = service.deliverPending();

        assertEquals(0, delivered);
    }

    @Test
    void deliveryFailure_requeuesForRetry() {
        SubAgentReportVO report = singleReport("x");
        given(reportSpi.listPending(20)).willReturn(List.of(report));
        given(reportSpi.claim("r-1")).willReturn(report);
        given(sessionSpi.getSession(1L)).willThrow(new RuntimeException("db down"));

        int delivered = service.deliverPending();

        assertEquals(0, delivered);
        verify(reportSpi).requeue(eq("r-1"), anyString());
    }
}
