package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.repository.AgentPendingWaitMapper;
import com.buukle.agent.instance.service.PendingWaitService;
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

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
                "超过上限的 ms 应被夹到 MAX，避免无限空转窗口");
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
}
