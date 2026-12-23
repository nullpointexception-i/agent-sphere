package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.instance.dtvo.dto.SendMessageDTO;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationInputVO;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import com.buukle.agent.tasks.repository.TaskTenantMetadata;
import com.buukle.agent.tasks.repository.TaskTenantMetadataMapper;
import com.buukle.agent.util.json.JsonUtils;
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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TaskAutomationTriggerHandlerTest {

    private static final long AUTOMATION_ID = 1L;
    private static final long SESSION_ID = 2L;
    private static final LocalDateTime SCHEDULED = LocalDateTime.of(2026, 12, 16, 9, 0);

    @Mock
    private AgentTaskAutomationMapper automationMapper;
    @Mock
    private AgentTaskAutomationLogMapper logMapper;
    @Mock
    private SessionSpi sessionSpi;
    @Mock
    private RunSpi runSpi;
    @Mock
    private ChatRuntimeService chatRuntimeService;
    @Mock
    private TaskAutomationSettings settings;
    @Mock
    private TaskAutomationDeferredQueue deferredQueue;
    @Mock
    private TaskTenantMetadataMapper tenantMetadataMapper;
    @Mock
    private com.buukle.agent.instance.spi.UserSpi userSpi;

    private TaskAutomationTerminalLogWriter terminalLogWriter() {
        return new TaskAutomationTerminalLogWriter(
                automationMapper, logMapper, runSpi, settings);
    }

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentTaskAutomation.class);
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentTaskAutomationLog.class);
    }

    private TaskAutomationTriggerHandler handler() {
        lenient().when(settings.getRetryMax()).thenReturn(0);
        lenient().when(settings.getRetryDelayMs()).thenReturn(0L);
        lenient().when(settings.getQueueDelayMs()).thenReturn(30000L);
        lenient().when(settings.getAutoPauseFailures()).thenReturn(5);
        return new TaskAutomationTriggerHandler(automationMapper, logMapper, sessionSpi,
                runSpi, chatRuntimeService, settings, deferredQueue, terminalLogWriter(),
                tenantMetadataMapper, userSpi);
    }

    @Test
    void triggerRunsWithCompleteTenantScope() {
        AgentTaskAutomation automation = automation();
        automation.setTenantId(5L);
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        when(runSpi.findActiveRun(SESSION_ID)).thenReturn(null);
        SessionVO session = new SessionVO();
        session.setId(SESSION_ID);
        when(sessionSpi.getSession(SESSION_ID)).thenReturn(session);
        when(logMapper.insertIgnore(any())).thenReturn(1);
        TaskTenantMetadata metadata = new TaskTenantMetadata();
        metadata.setId(5L);
        metadata.setTenantKind("ORGANIZATION");
        metadata.setRootEnterpriseId(2L);
        metadata.setPath("/1/2/5/");
        metadata.setDepth(2);
        when(tenantMetadataMapper.selectById(5L)).thenReturn(metadata);
        when(userSpi.findUserIdByUsername("u1")).thenReturn(88L);
        ChatMessageResponseVO response = new ChatMessageResponseVO();
        response.setRunId(99L);
        java.util.concurrent.atomic.AtomicReference<com.buukle.agent.common.context.TenantScope> scopeRef =
                new java.util.concurrent.atomic.AtomicReference<>();
        when(chatRuntimeService.chat(eq(SESSION_ID), any(SendMessageDTO.class))).thenAnswer(inv -> {
            assertEquals(88L, com.buukle.agent.common.context.AuthContext.getUserId());
            scopeRef.set(com.buukle.agent.common.context.TenantScopeHolder.get());
            return response;
        });

        handler().trigger(new TaskAutomationTimeWheel.Fire(AUTOMATION_ID, SCHEDULED));

        com.buukle.agent.common.context.TenantScope scope = scopeRef.get();
        org.junit.jupiter.api.Assertions.assertNotNull(scope);
        assertEquals(5L, scope.currentTenantId());
        assertEquals("ORGANIZATION", scope.tenantKind());
        assertEquals(2L, scope.rootEnterpriseId());
        assertEquals("/1/2/5/", scope.path());
        assertEquals(Integer.valueOf(2), scope.depth());
    }

    @Test
    void activeSessionRunBlocksTrigger() {
        AgentTaskAutomation automation = automation();
        automation.setBlockPolicy(TaskAutomationConstants.BLOCK_SKIP);
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        RunVO active = new RunVO();
        active.setId(77L);
        when(runSpi.findActiveRun(SESSION_ID)).thenReturn(active);
        when(logMapper.insertIgnore(any())).thenReturn(1);

        handler().trigger(new TaskAutomationTimeWheel.Fire(AUTOMATION_ID, SCHEDULED));

        ArgumentCaptor<AgentTaskAutomationLog> captor =
                ArgumentCaptor.forClass(AgentTaskAutomationLog.class);
        verify(logMapper).insertIgnore(captor.capture());
        assertEquals(TaskAutomationConstants.LOG_BLOCKED, captor.getValue().getStatus());
        verify(chatRuntimeService, never()).chat(anyLong(), any());
    }

    @Test
    void queuePolicyDefersBlockedTrigger() {
        AgentTaskAutomation automation = automation();
        automation.setBlockPolicy(TaskAutomationConstants.BLOCK_QUEUE);
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        RunVO active = new RunVO();
        active.setId(77L);
        when(runSpi.findActiveRun(SESSION_ID)).thenReturn(active);

        TaskAutomationTimeWheel.Fire fire =
                new TaskAutomationTimeWheel.Fire(AUTOMATION_ID, SCHEDULED);
        handler().trigger(fire);

        verify(deferredQueue).offer(fire, 30000L);
        verify(logMapper, never()).insertIgnore(any());
    }

    @Test
    void successfulTriggerSendsPromptAndRecordsRun() {
        AgentTaskAutomation automation = automation();
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        when(runSpi.findActiveRun(SESSION_ID)).thenReturn(null);
        SessionVO session = new SessionVO();
        session.setId(SESSION_ID);
        session.setDeviceConnectionId(88L);
        when(sessionSpi.getSession(SESSION_ID)).thenReturn(session);
        when(logMapper.insertIgnore(any())).thenReturn(1);
        ChatMessageResponseVO response = new ChatMessageResponseVO();
        response.setRunId(99L);
        when(chatRuntimeService.chat(eq(SESSION_ID), any(SendMessageDTO.class)))
                .thenReturn(response);

        handler().trigger(new TaskAutomationTimeWheel.Fire(AUTOMATION_ID, SCHEDULED));

        ArgumentCaptor<SendMessageDTO> messageCaptor = ArgumentCaptor.forClass(SendMessageDTO.class);
        verify(chatRuntimeService).chat(eq(SESSION_ID), messageCaptor.capture());
        assertEquals("daily report", messageCaptor.getValue().getMessage());
        assertEquals(Boolean.TRUE, messageCaptor.getValue().getNoClarification());
        assertEquals(88L, messageCaptor.getValue().getDeviceConnectionId());
        ArgumentCaptor<AgentTaskAutomationLog> logCaptor =
                ArgumentCaptor.forClass(AgentTaskAutomationLog.class);
        verify(logMapper).insertIgnore(logCaptor.capture());
        TaskAutomationInputVO input = JsonUtils.parse(
                logCaptor.getValue().getInputJson(), TaskAutomationInputVO.class);
        assertEquals("daily report", input.getMessage());
        assertEquals(Boolean.TRUE, input.getNoClarification());
        assertEquals(88L, input.getDeviceConnectionId());
        verify(logMapper).update(isNull(), any());
        verify(automationMapper).update(isNull(), any());
    }

    @Test
    void chatFailureRecordsFailure() {
        AgentTaskAutomation automation = automation();
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        when(runSpi.findActiveRun(SESSION_ID)).thenReturn(null);
        SessionVO session = new SessionVO();
        session.setId(SESSION_ID);
        when(sessionSpi.getSession(SESSION_ID)).thenReturn(session);
        when(logMapper.insertIgnore(any())).thenReturn(1);
        when(chatRuntimeService.chat(eq(SESSION_ID), any(SendMessageDTO.class)))
                .thenThrow(new IllegalStateException("boom"));

        handler().trigger(new TaskAutomationTimeWheel.Fire(AUTOMATION_ID, SCHEDULED));

        verify(logMapper).update(isNull(), any());
        verify(automationMapper).update(isNull(), any());
    }

    @Test
    void missingSessionCancelsAutomation() {
        AgentTaskAutomation automation = automation();
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        when(runSpi.findActiveRun(SESSION_ID)).thenReturn(null);
        when(sessionSpi.getSession(SESSION_ID)).thenThrow(new IllegalStateException("closed"));
        when(logMapper.insertIgnore(any())).thenReturn(1);

        handler().trigger(new TaskAutomationTimeWheel.Fire(AUTOMATION_ID, SCHEDULED));

        ArgumentCaptor<AgentTaskAutomationLog> captor =
                ArgumentCaptor.forClass(AgentTaskAutomationLog.class);
        verify(logMapper).insertIgnore(captor.capture());
        assertEquals(TaskAutomationConstants.LOG_FAILED, captor.getValue().getStatus());
        TaskAutomationInputVO input = JsonUtils.parse(
                captor.getValue().getInputJson(), TaskAutomationInputVO.class);
        assertEquals("daily report", input.getMessage());
        assertEquals(Boolean.TRUE, input.getNoClarification());
        assertNull(input.getDeviceConnectionId());
        verify(automationMapper).update(isNull(), any());
        verify(chatRuntimeService, never()).chat(anyLong(), any());
    }

    @Test
    void terminalRunFinalizesTriggerLogWithReply() {
        AgentTaskAutomation automation = automation();
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        AgentTaskAutomationLog log = triggeredLog();
        when(logMapper.selectList(any())).thenReturn(List.of(log));
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        RunVO run = new RunVO();
        run.setId(99L);
        run.setAssistantReply("final answer");
        when(runSpi.getRunMeta(99L)).thenReturn(run);

        handler().onRunTerminal(99L, RunStatus.COMPLETED);

        assertEquals(TaskAutomationConstants.LOG_SUCCEEDED, log.getStatus());
        assertEquals("final answer", log.getResultText());
        assertNull(log.getErrorMessage());
        verify(logMapper).update(isNull(), any());
        verify(automationMapper).update(isNull(), any());
    }

    @Test
    void terminalRunFailureKeepsPartialReplyAndRunError() {
        AgentTaskAutomation automation = automation();
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        AgentTaskAutomationLog log = triggeredLog();
        when(logMapper.selectList(any())).thenReturn(List.of(log));
        when(automationMapper.selectById(AUTOMATION_ID)).thenReturn(automation);
        RunVO run = new RunVO();
        run.setId(99L);
        run.setAssistantReply("partial answer");
        run.setErrorMessage("upstream timeout");
        when(runSpi.getRunMeta(99L)).thenReturn(run);

        handler().onRunTerminal(99L, RunStatus.FAILED);

        assertEquals(TaskAutomationConstants.LOG_FAILED, log.getStatus());
        assertEquals("partial answer", log.getResultText());
        assertEquals("upstream timeout", log.getErrorMessage());
        verify(logMapper).update(isNull(), any());
        verify(automationMapper).update(isNull(), any());
    }

    @Test
    void reconcileTerminalRepairsMissedRunEvent() {
        AgentTaskAutomation automation = automation();
        AgentTaskAutomationLog log = triggeredLog();
        RunVO run = new RunVO();
        run.setId(99L);
        run.setStatus(RunStatus.COMPLETED.name());
        run.setAssistantReply("reconciled reply");
        when(runSpi.getRunMeta(99L)).thenReturn(run);

        terminalLogWriter().reconcile(automation, log);

        assertEquals(TaskAutomationConstants.LOG_SUCCEEDED, log.getStatus());
        assertEquals("reconciled reply", log.getResultText());
        verify(logMapper).update(isNull(), any());
        verify(automationMapper).update(isNull(), any());
    }

    private static AgentTaskAutomationLog triggeredLog() {
        AgentTaskAutomationLog log = new AgentTaskAutomationLog();
        log.setId(5L);
        log.setAutomationId(AUTOMATION_ID);
        log.setRunId(99L);
        log.setStatus(TaskAutomationConstants.LOG_TRIGGERED);
        log.setActualFireAt(LocalDateTime.now().minusSeconds(1));
        log.setDurationMs(500);
        return log;
    }

    private static AgentTaskAutomation automation() {
        AgentTaskAutomation automation = new AgentTaskAutomation();
        automation.setId(AUTOMATION_ID);
        automation.setTenantId(1L);
        automation.setSessionId(SESSION_ID);
        automation.setInstanceId(3L);
        automation.setName("daily report");
        automation.setPrompt("daily report");
        automation.setCron("0 0 9 * * *");
        automation.setTimezone("Asia/Shanghai");
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        automation.setMisfirePolicy(TaskAutomationConstants.MISFIRE_SKIP);
        automation.setBlockPolicy(TaskAutomationConstants.BLOCK_SKIP);
        automation.setFireCount(1);
        automation.setConsecutiveFailures(0);
        automation.setNextFireAt(SCHEDULED.plusDays(1));
        automation.setCreatedBy("u1");
        return automation;
    }
}
