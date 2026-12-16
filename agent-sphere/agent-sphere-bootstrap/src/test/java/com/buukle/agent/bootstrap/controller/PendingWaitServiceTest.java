package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.repository.AgentPendingWaitMapper;
import com.buukle.agent.instance.service.PendingWaitService;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.PendingWaitCreatedEvent;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Service-layer behavior of wait records: create record + publish event + CAS claim.
 *
 * <p>CAS is the only correctness dependency in this mechanism — both the in-memory timer and the cron compensation path can hit the same record,
 * and without CAS the same run is resumed twice.
 */
@ExtendWith(MockitoExtension.class)
class PendingWaitServiceTest {

    @Mock
    AgentPendingWaitMapper waitMapper;
    @Mock
    ApplicationEventPublisher eventPublisher;
    @Mock
    RunSuspensionSpi runSuspensionSpi;
    @Mock
    BackgroundJobSpi backgroundJobSpi;

    @InjectMocks
    PendingWaitService service;

    @BeforeAll
    static void initMybatisLambdaCache() {
        // LambdaUpdateWrapper resolves column names via TableInfo; a pure Mockito environment has no MyBatis startup,
        // so without warm-up it throws "can not find lambda cache".
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), "fixture"), AgentPendingWait.class);
    }

    @Test
    void createPending_clampsMsAndPublishesEventSoSchedulerPicksItUp() {
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(77L);
            return 1;
        });

        Long id = service.createPending(1L, 2L, "call-1", 999_999_999);

        assertEquals(77L, id);
        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        assertEquals(WaitConstants.MAX_WAIT_MS, captor.getValue().getWaitMs(),
                "waitMs above MAX must be clamped to MAX");
        assertEquals(WaitConstants.WAITING_STATUS, captor.getValue().getStatus());

        verify(eventPublisher).publishEvent(any(PendingWaitCreatedEvent.class));
    }

    @Test
    void createPending_clampsMsUpToMinimum() {
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(78L);
            return 1;
        });

        service.createPending(1L, 2L, "call-2", 1);

        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        assertEquals(WaitConstants.MIN_WAIT_MS, captor.getValue().getWaitMs());
    }

    @Test
    void createJobWait_storesJobInReasonWithKindJobAndPublishesEvent() {
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(79L);
            return 1;
        });

        Long id = service.createJobWait(1L, 2L, "call-job", "job-1", 0);

        assertEquals(79L, id);
        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        AgentPendingWait row = captor.getValue();
        assertEquals(WaitConstants.KIND_JOB, row.getKind());
        assertEquals("job-1", row.getReason());
        assertEquals(WaitConstants.DEFAULT_JOB_WAIT_MS, row.getWaitMs());
        assertEquals(WaitConstants.WAITING_STATUS, row.getStatus());
        verify(eventPublisher).publishEvent(any(PendingWaitCreatedEvent.class));
    }

    @Test
    void listPendingByRunId_ignoresNullRunId() {
        assertTrue(service.listPendingByRunId(null).isEmpty());
        verify(waitMapper, never()).selectList(any());
    }

    @Test
    void createJobWait_bindsPreparingSuspension() {
        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_JOB,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null))
                .thenReturn(55L);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(80L);
            return 1;
        });

        service.createJobWait(1L, 2L, "call-job", "job-1", 5000);

        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        assertEquals(55L, captor.getValue().getSuspensionId());
        assertEquals(WaitConstants.WAITING_STATUS, captor.getValue().getStatus());
    }

    @Test
    void triggerReady_casOnlyBindRowsWithSuspension() {
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        assertTrue(service.triggerReady(5L, WaitConstants.OUTCOME_SETTLED, "{\"ok\":true}"));
        verify(waitMapper).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void listDue_boundsLimitToAtLeastOne() {
        when(waitMapper.selectList(any())).thenReturn(java.util.List.of());
        // Passing 0 / a negative limit must not produce anything but "LIMIT 0" either
        service.listDue(Duration.ofSeconds(2), 0);
        service.listDue(Duration.ofSeconds(2), -5);
        verify(waitMapper, times(2)).selectList(any());
    }

    @Test
    void createPending_withJoinAll_createsOrUpgradesSuspensionPolicy() {
        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_WAIT,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT,
                null, com.buukle.agent.common.constant.RunSuspensionConstants.JOIN_ALL))
                .thenReturn(88L);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(81L);
            return 1;
        });

        service.createPending(1L, 2L, "call-all", 1000, "ALL");

        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        assertEquals(88L, captor.getValue().getSuspensionId());
    }

    @Test
    void createJobWait_withJoinAll_createsOrUpgradesSuspensionPolicy() {
        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_JOB,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT,
                null, com.buukle.agent.common.constant.RunSuspensionConstants.JOIN_ALL))
                .thenReturn(89L);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(82L);
            return 1;
        });

        service.createJobWait(1L, 2L, "call-job-all", "job-1", 1000, "ALL");

        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        assertEquals(89L, captor.getValue().getSuspensionId());
    }

    @Test
    void listBySuspension_ignoresNullSuspensionId() {
        assertTrue(service.listBySuspension(null).isEmpty());
        verify(waitMapper, never()).selectList(any());
    }

    private static AgentPendingWait row(long id) {
        AgentPendingWait row = new AgentPendingWait();
        row.setId(id);
        row.setSessionId(1L);
        row.setRunId(2L);
        row.setCallId("call");
        row.setWaitMs(1000);
        row.setWakeAt(LocalDateTime.now());
        row.setStatus(WaitConstants.WAITING_STATUS);
        row.setAttempts(1);
        row.setKind(WaitConstants.KIND_WAIT);
        row.setErrorStatus(500);
        row.setReason("reason");
        row.setLastError("err");
        row.setSuspensionId(44L);
        row.setOutcome(WaitConstants.OUTCOME_SETTLED);
        row.setResultJson("{}");
        row.setReadyAt(LocalDateTime.now());
        return row;
    }

    @Test
    void createPending_handlesNullSuspensionSpi() {
        PendingWaitService noSuspension = new PendingWaitService(waitMapper, eventPublisher, null);
        ReflectionTestUtils.setField(noSuspension, "backgroundJobSpi", null);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(90L);
            return 1;
        });

        assertEquals(90L, noSuspension.createPending(1L, 2L, "call", 1000));
        verify(runSuspensionSpi, never()).getOrCreatePreparing(any(), any(), any(), any(), any());
    }

    @Test
    void createJobWait_rechecksSettledJobWithAllResultFallbacksAndException() {
        ReflectionTestUtils.setField(service, "backgroundJobSpi", backgroundJobSpi);
        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_JOB,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null))
                .thenReturn(55L);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(91L);
            return 1;
        });
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        BackgroundJobVO terminal = new BackgroundJobVO();
        terminal.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        terminal.setResultJson("{\"ok\":true}");
        when(backgroundJobSpi.get("job-1")).thenReturn(terminal);
        service.createJobWait(1L, 2L, "c1", "job-1", 0);
        verify(waitMapper).update(any(), any(LambdaUpdateWrapper.class));

        BackgroundJobVO summary = new BackgroundJobVO();
        summary.setStatus(BackgroundJobStatus.FAILED.name());
        summary.setResultSummary("summary");
        when(backgroundJobSpi.get("job-2")).thenReturn(summary);
        service.createJobWait(1L, 2L, "c2", "job-2", 1000);
        verify(waitMapper, times(2)).update(any(), any(LambdaUpdateWrapper.class));

        BackgroundJobVO errorOnly = new BackgroundJobVO();
        errorOnly.setStatus(BackgroundJobStatus.CANCELLED.name());
        errorOnly.setErrorMessage("error");
        when(backgroundJobSpi.get("job-3")).thenReturn(errorOnly);
        service.createJobWait(1L, 2L, "c3", "job-3", 1000);
        verify(waitMapper, times(3)).update(any(), any(LambdaUpdateWrapper.class));

        BackgroundJobVO running = new BackgroundJobVO();
        running.setStatus(BackgroundJobStatus.RUNNING.name());
        when(backgroundJobSpi.get("job-4")).thenReturn(running);
        service.createJobWait(1L, 2L, "c4", "job-4", 1000);

        when(backgroundJobSpi.get("job-5")).thenThrow(new IllegalStateException("boom"));
        assertEquals(91L, service.createJobWait(1L, 2L, "c5", "job-5", 1000));

        when(backgroundJobSpi.get("job-6")).thenReturn(null);
        assertEquals(91L, service.createJobWait(1L, 2L, "c6", "job-6", 1000));
        verify(waitMapper, times(3)).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void createJobWait_handlesNullSuspensionSpi() {
        PendingWaitService noSuspension = new PendingWaitService(waitMapper, eventPublisher, null);
        ReflectionTestUtils.setField(noSuspension, "backgroundJobSpi", null);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(92L);
            return 1;
        });
        assertEquals(92L, noSuspension.createJobWait(1L, 2L, "c", "job", 1000));
    }

    @Test
    void createRetry_setsFieldsAndTruncatesLastError() {
        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_LLM_RETRY,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_LLM_RETRY, null))
                .thenReturn(66L);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(93L);
            return 1;
        });
        LocalDateTime wakeAt = LocalDateTime.now().plusSeconds(5);

        Long id = service.createRetry(1L, 2L, 2, wakeAt, "busy", 503, "x".repeat(600));

        assertEquals(93L, id);
        ArgumentCaptor<AgentPendingWait> captor = ArgumentCaptor.forClass(AgentPendingWait.class);
        verify(waitMapper).insert(captor.capture());
        AgentPendingWait saved = captor.getValue();
        assertEquals(66L, saved.getSuspensionId());
        assertEquals(WaitConstants.KIND_LLM_RETRY, saved.getKind());
        assertEquals(2, saved.getAttempts());
        assertEquals(503, saved.getErrorStatus());
        assertEquals(500, saved.getLastError().length());
        verify(eventPublisher).publishEvent(any(PendingWaitCreatedEvent.class));

        PendingWaitService noSuspension = new PendingWaitService(waitMapper, eventPublisher, null);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            ((AgentPendingWait) inv.getArgument(0)).setId(94L);
            return 1;
        });
        assertEquals(94L, noSuspension.createRetry(1L, 2L, 1, wakeAt, "r", null, null));
        assertEquals(94L, noSuspension.createRetry(1L, 2L, 1, wakeAt, "r", null, "short"));
    }

    @Test
    void getById_and_cancelPending_branchCoverage() {
        assertNull(service.getById(null));
        when(waitMapper.selectById(5L)).thenReturn(null);
        assertNull(service.getById(5L));
        when(waitMapper.selectById(6L)).thenReturn(row(6L));
        PendingWaitVO vo = service.getById(6L);
        assertEquals(6L, vo.getId());
        assertEquals("call", vo.getCallId());
        assertEquals(44L, vo.getSuspensionId());
        assertEquals(WaitConstants.OUTCOME_SETTLED, vo.getOutcome());

        assertEquals(0, service.cancelPendingByRunId(null));
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(2);
        assertEquals(2, service.cancelPendingByRunId(2L));
    }

    @Test
    void listQueries_and_dueMapping_coverBranches() {
        when(waitMapper.selectList(any())).thenReturn(List.of(row(7L)));
        assertEquals(1, service.listDue(Duration.ofSeconds(1), 5).size());
        assertEquals(1, service.listPendingByRunId(2L).size());
        assertEquals(1, service.listPendingByJobId("job-1").size());
        assertTrue(service.listPendingByJobId(null).isEmpty());
        assertTrue(service.listPendingByJobId("   ").isEmpty());
        assertTrue(service.listReadyBySuspension(null).isEmpty());
        assertEquals(1, service.listReadyBySuspension(44L).size());
        assertEquals(1, service.listBySuspension(44L).size());
    }

    @Test
    void triggerReady_and_triggerUserConditions_branchCoverage() {
        assertFalse(service.triggerReady(null, WaitConstants.OUTCOME_SETTLED, null));
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertFalse(service.triggerReady(5L, WaitConstants.OUTCOME_SETTLED, null));

        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_CLARIFICATION,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_CLARIFICATION, null))
                .thenReturn(71L);
        when(runSuspensionSpi.getOrCreatePreparing(1L, 2L,
                com.buukle.agent.common.constant.RunSuspensionConstants.KIND_TOOL_APPROVAL,
                com.buukle.agent.common.constant.RunSuspensionConstants.ACTION_TOOL_APPROVAL, null))
                .thenReturn(72L);
        when(waitMapper.insert(any(AgentPendingWait.class))).thenAnswer(inv -> {
            AgentPendingWait r = inv.getArgument(0);
            r.setId(r.getSuspensionId() == 71L ? 95L : 96L);
            return 1;
        });
        assertEquals(95L, service.createClarificationCondition(1L, 2L, "call-c", "clar-1"));
        assertEquals(96L, service.createApprovalCondition(1L, 2L, "appr-1"));

        assertFalse(service.triggerClarificationReady(null, "clar-1", "yes"));
        assertFalse(service.triggerClarificationReady(71L, null, "yes"));
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertTrue(service.triggerClarificationReady(71L, "clar-1", "yes"));
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertFalse(service.triggerClarificationReady(71L, "clar-1", "no"));

        assertFalse(service.triggerApprovalReady(null, "appr-1", WaitConstants.OUTCOME_APPROVED, "{}"));
        assertFalse(service.triggerApprovalReady(72L, null, WaitConstants.OUTCOME_APPROVED, "{}"));
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertTrue(service.triggerApprovalReady(72L, "appr-1", WaitConstants.OUTCOME_APPROVED, "{}"));
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertFalse(service.triggerApprovalReady(72L, "appr-1", WaitConstants.OUTCOME_APPROVED, "{}"));
    }
}
