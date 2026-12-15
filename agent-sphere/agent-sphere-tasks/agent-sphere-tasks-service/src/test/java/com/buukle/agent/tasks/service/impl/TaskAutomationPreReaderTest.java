package com.buukle.agent.tasks.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TaskAutomationPreReaderTest {

    @Mock
    private AgentTaskAutomationMapper automationMapper;
    @Mock
    private AgentTaskAutomationLogMapper logMapper;
    @Mock
    private TaskAutomationSettings settings;
    @Mock
    private TaskAutomationNextFire nextFire;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentTaskAutomation.class);
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentTaskAutomationLog.class);
    }

    private TaskAutomationPreReader reader() {
        lenient().when(settings.getBatchSize()).thenReturn(100);
        lenient().when(settings.getPreReadMs()).thenReturn(5000L);
        lenient().when(settings.getMisfireGraceMs()).thenReturn(5000L);
        return new TaskAutomationPreReader(automationMapper, logMapper, settings, nextFire);
    }

    @Test
    void skipsWhenAnotherReplicaHoldsTheScheduleLock() {
        when(automationMapper.tryAcquireScheduleLock()).thenReturn(false);
        List<TaskAutomationTimeWheel.Fire> fires =
                reader().preRead(LocalDateTime.of(2026, 12, 15, 10, 0, 4));
        assertTrue(fires.isEmpty());
        verify(automationMapper, never()).selectList(any());
    }

    @Test
    void dueAutomationIsAdvancedAndReturnedAsFire() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 15, 10, 0, 4);
        LocalDateTime scheduled = now.plusSeconds(2);
        AgentTaskAutomation automation = automation(scheduled);
        when(automationMapper.tryAcquireScheduleLock()).thenReturn(true);
        when(automationMapper.selectList(any())).thenReturn(List.of(automation));
        when(nextFire.nextBeforeEnd(eq(automation.getCron()), eq(automation.getTimezone()),
                eq(scheduled), isNull())).thenReturn(scheduled.plusHours(1));
        when(automationMapper.update(isNull(), any())).thenReturn(1);

        List<TaskAutomationTimeWheel.Fire> fires = reader().preRead(now);

        assertEquals(1, fires.size());
        assertEquals(automation.getId(), fires.get(0).automationId());
        assertEquals(scheduled, fires.get(0).scheduledFireAt());
        verify(logMapper, never()).insertIgnore(any());
    }

    @Test
    void failedCasDoesNotProduceFire() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 15, 10, 0, 4);
        LocalDateTime scheduled = now.plusSeconds(2);
        AgentTaskAutomation automation = automation(scheduled);
        when(automationMapper.tryAcquireScheduleLock()).thenReturn(true);
        when(automationMapper.selectList(any())).thenReturn(List.of(automation));
        when(nextFire.nextBeforeEnd(eq(automation.getCron()), eq(automation.getTimezone()),
                eq(scheduled), isNull())).thenReturn(scheduled.plusHours(1));

        assertTrue(reader().preRead(now).isEmpty());
    }

    @Test
    void misfireSkipAdvancesAndLogsSkipped() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 15, 10, 0, 4);
        LocalDateTime scheduled = now.minusSeconds(10);
        AgentTaskAutomation automation = automation(scheduled);
        when(automationMapper.tryAcquireScheduleLock()).thenReturn(true);
        when(automationMapper.selectList(any())).thenReturn(List.of(automation));
        when(nextFire.nextBeforeEnd(eq(automation.getCron()), eq(automation.getTimezone()),
                eq(now), isNull())).thenReturn(now.plusHours(1));
        when(automationMapper.update(isNull(), any())).thenReturn(1);

        assertTrue(reader().preRead(now).isEmpty());

        ArgumentCaptor<AgentTaskAutomationLog> captor =
                ArgumentCaptor.forClass(AgentTaskAutomationLog.class);
        verify(logMapper).insertIgnore(captor.capture());
        assertEquals(TaskAutomationConstants.LOG_SKIPPED, captor.getValue().getStatus());
        assertEquals(scheduled, captor.getValue().getScheduledFireAt());
    }

    @Test
    void misfireFireOnceIsReturnedAsFire() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 15, 10, 0, 4);
        LocalDateTime scheduled = now.minusSeconds(10);
        AgentTaskAutomation automation = automation(scheduled);
        automation.setMisfirePolicy(TaskAutomationConstants.MISFIRE_FIRE_ONCE);
        when(automationMapper.tryAcquireScheduleLock()).thenReturn(true);
        when(automationMapper.selectList(any())).thenReturn(List.of(automation));
        when(nextFire.nextBeforeEnd(eq(automation.getCron()), eq(automation.getTimezone()),
                eq(now), isNull())).thenReturn(now.plusHours(1));
        when(automationMapper.update(isNull(), any())).thenReturn(1);

        List<TaskAutomationTimeWheel.Fire> fires = reader().preRead(now);

        assertEquals(1, fires.size());
        assertEquals(scheduled, fires.get(0).scheduledFireAt());
        verify(logMapper, never()).insertIgnore(any());
    }

    @Test
    void maxRunsReachedMarksCompletedWithoutFire() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 15, 10, 0, 4);
        LocalDateTime scheduled = now.plusSeconds(2);
        AgentTaskAutomation automation = automation(scheduled);
        automation.setMaxRuns(3);
        automation.setFireCount(3);
        when(automationMapper.tryAcquireScheduleLock()).thenReturn(true);
        when(automationMapper.selectList(any())).thenReturn(List.of(automation));

        assertTrue(reader().preRead(now).isEmpty());
        verify(automationMapper).update(isNull(), any(LambdaUpdateWrapper.class));
        verify(nextFire, never()).nextBeforeEnd(any(), any(), any(), any());
    }

    private static AgentTaskAutomation automation(LocalDateTime nextFireAt) {
        AgentTaskAutomation automation = new AgentTaskAutomation();
        automation.setId(1L);
        automation.setTenantId(9L);
        automation.setSessionId(2L);
        automation.setInstanceId(3L);
        automation.setCron("0 0 9 * * *");
        automation.setTimezone("Asia/Shanghai");
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        automation.setMisfirePolicy(TaskAutomationConstants.MISFIRE_SKIP);
        automation.setFireCount(0);
        automation.setNextFireAt(nextFireAt);
        return automation;
    }
}
