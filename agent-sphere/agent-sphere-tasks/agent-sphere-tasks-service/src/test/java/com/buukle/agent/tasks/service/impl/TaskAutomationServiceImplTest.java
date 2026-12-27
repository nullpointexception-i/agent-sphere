package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.CreateTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationLogVO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.dtvo.automation.UpdateTaskAutomationDTO;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.util.PageResult;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TaskAutomationServiceImplTest {

    private static final long SESSION_ID = 100L;
    private static final String USERNAME = "u1";
    private static final LocalDateTime FIRST_FIRE = LocalDateTime.of(2026, 12, 16, 9, 0);

    @Mock
    private AgentTaskAutomationMapper automationMapper;
    @Mock
    private AgentTaskAutomationLogMapper logMapper;
    @Mock
    private SessionSpi sessionSpi;
    @Mock
    private TaskAutomationSettings settings;
    @Mock
    private TaskAutomationNextFire nextFire;
    @Mock
    private TaskAutomationTerminalLogWriter terminalLogWriter;

    private TaskAutomationServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentTaskAutomation.class);
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentTaskAutomationLog.class);
    }

    @BeforeEach
    void setUp() {
        AuthContext.setUsername(USERNAME);
        lenient().when(settings.getMinIntervalSeconds()).thenReturn(60L);
        lenient().when(settings.getMaxPromptLength()).thenReturn(4000);
        lenient().when(settings.getLogLimit()).thenReturn(50);
        lenient().when(settings.getMaxPerSession()).thenReturn(10);
        lenient().when(settings.getMaxPerUser()).thenReturn(50);
        lenient().when(nextFire.normalizeTimezone(any())).thenAnswer(inv -> {
            Object value = inv.getArgument(0);
            return value == null || value.toString().isBlank()
                    ? TaskAutomationConstants.DEFAULT_TIMEZONE : value.toString();
        });
        lenient().when(nextFire.next(anyString(), anyString(), any())).thenReturn(FIRST_FIRE);
        lenient().when(nextFire.previewFrom(anyString(), anyString(), any(), eq(3)))
                .thenReturn(List.of(FIRST_FIRE));
        service = new TaskAutomationServiceImpl(automationMapper, logMapper, sessionSpi,
                settings, nextFire, terminalLogWriter);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
    }

    @Test
    void createPersistsActiveAutomationBoundToSession() {
        when(sessionSpi.getSession(SESSION_ID)).thenReturn(session());
        when(automationMapper.selectCount(any())).thenReturn(0L);
        when(automationMapper.insert(any(AgentTaskAutomation.class))).thenAnswer(inv -> {
            AgentTaskAutomation entity = inv.getArgument(0);
            entity.setId(10L);
            return 1;
        });
        CreateTaskAutomationDTO dto = new CreateTaskAutomationDTO();
        dto.setPrompt("daily report");
        dto.setCron("0 0 9 * * *");

        TaskAutomationVO vo = service.create(SESSION_ID, dto);

        assertEquals(10L, vo.getId());
        assertEquals(TaskAutomationConstants.STATUS_ACTIVE, vo.getStatus());
        assertEquals(FIRST_FIRE, vo.getNextFireAt());
        assertEquals(USERNAME, vo.getCreatedBy());
        assertEquals(SESSION_ID, vo.getSessionId());
        verify(automationMapper).insert(any(AgentTaskAutomation.class));
    }

    @Test
    void createRejectsWhenSessionQuotaReached() {
        when(sessionSpi.getSession(SESSION_ID)).thenReturn(session());
        when(automationMapper.selectCount(any())).thenReturn(10L);
        CreateTaskAutomationDTO dto = new CreateTaskAutomationDTO();
        dto.setPrompt("daily report");
        dto.setCron("0 0 9 * * *");

        assertThrows(BizException.class, () -> service.create(SESSION_ID, dto));
        verify(automationMapper, never()).insert(any(AgentTaskAutomation.class));
    }

    @Test
    void otherUsersAutomationCannotBeEditedOrCancelled() {
        AgentTaskAutomation automation = automation(7L, TaskAutomationConstants.STATUS_ACTIVE);
        automation.setCreatedBy("u2");
        when(automationMapper.selectById(7L)).thenReturn(automation);

        assertThrows(BizException.class,
                () -> service.update(null, 7L, new UpdateTaskAutomationDTO()));
        assertThrows(BizException.class, () -> service.cancel(null, 7L));
        verify(automationMapper, never()).updateById(any(AgentTaskAutomation.class));
    }

    @Test
    void crossTenantAutomationCannotBeReadOrMutated() {
        TenantContext.set(3L);
        AgentTaskAutomation otherTenant = automation(21L, TaskAutomationConstants.STATUS_PAUSED);
        otherTenant.setTenantId(2L);
        when(automationMapper.selectById(21L)).thenReturn(otherTenant);

        assertThrows(BizException.class, () -> service.get(21L));
        assertThrows(BizException.class, () -> service.pause(null, 21L));
        assertThrows(BizException.class, () -> service.resume(null, 21L));
        assertThrows(BizException.class, () -> service.cancel(null, 21L));
        verify(automationMapper, never()).updateById(any(AgentTaskAutomation.class));
        verify(logMapper, never()).selectList(any());
    }

    @Test
    void crossTenantSessionCannotCreateAutomation() {
        TenantContext.set(3L);
        when(sessionSpi.getSession(SESSION_ID)).thenReturn(session());

        CreateTaskAutomationDTO dto = new CreateTaskAutomationDTO();
        dto.setPrompt("daily report");
        dto.setCron("0 0 9 * * *");

        assertThrows(BizException.class, () -> service.create(SESSION_ID, dto));
        verify(automationMapper, never()).insert(any(AgentTaskAutomation.class));
    }

    @Test
    void listAndPageFilterByCurrentTenant() {
        TenantContext.set(3L);
        when(automationMapper.selectList(any())).thenReturn(List.of());
        Page<AgentTaskAutomation> mpPage = new Page<>(1, 20, 0);
        mpPage.setRecords(List.of());
        when(automationMapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(mpPage);

        service.list(null, null);
        service.page(null, null, null, null, 1, 20);

        ArgumentCaptor<Wrapper> listCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(automationMapper).selectList(listCaptor.capture());
        String listSql = listCaptor.getValue().getSqlSegment();
        Collection<Object> listParams = ((AbstractWrapper<?, ?, ?>) listCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(listSql.contains("tenant_id"));
        assertTrue(listParams.contains(3L));

        ArgumentCaptor<Wrapper> pageCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(automationMapper).selectPage(any(Page.class), pageCaptor.capture());
        String pageSql = pageCaptor.getValue().getSqlSegment();
        Collection<Object> pageParams = ((AbstractWrapper<?, ?, ?>) pageCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(pageSql.contains("tenant_id"));
        assertTrue(pageParams.contains(3L));
    }

    @Test
    void pauseAndResumeToggleStatusAndNextFire() {
        AgentTaskAutomation paused = automation(8L, TaskAutomationConstants.STATUS_PAUSED);
        when(automationMapper.selectById(8L)).thenReturn(paused);
        when(automationMapper.updateById(any(AgentTaskAutomation.class))).thenReturn(1);

        TaskAutomationVO resumed = service.resume(null, 8L);

        assertEquals(TaskAutomationConstants.STATUS_ACTIVE, resumed.getStatus());
        assertEquals(FIRST_FIRE, resumed.getNextFireAt());
        assertEquals(0, resumed.getConsecutiveFailures());

        AgentTaskAutomation active = automation(9L, TaskAutomationConstants.STATUS_ACTIVE);
        when(automationMapper.selectById(9L)).thenReturn(active);
        TaskAutomationVO pausedResult = service.pause(null, 9L);
        assertEquals(TaskAutomationConstants.STATUS_PAUSED, pausedResult.getStatus());
        assertNull(pausedResult.getNextFireAt());
    }

    @Test
    void completedAutomationCannotBeEditedOrCancelled() {
        AgentTaskAutomation completed = automation(11L, TaskAutomationConstants.STATUS_COMPLETED);
        when(automationMapper.selectById(11L)).thenReturn(completed);

        assertThrows(BizException.class,
                () -> service.update(null, 11L, new UpdateTaskAutomationDTO()));
        assertThrows(BizException.class, () -> service.cancel(null, 11L));
    }

    @Test
    void listLogsReturnsInputSnapshotAndResultText() {
        AgentTaskAutomation active = automation(13L, TaskAutomationConstants.STATUS_ACTIVE);
        when(automationMapper.selectById(13L)).thenReturn(active);
        AgentTaskAutomationLog log = new AgentTaskAutomationLog();
        log.setId(5L);
        log.setAutomationId(13L);
        log.setSessionId(3L);
        log.setScheduledFireAt(FIRST_FIRE);
        log.setActualFireAt(FIRST_FIRE);
        log.setStatus(TaskAutomationConstants.LOG_SUCCEEDED);
        log.setRunId(99L);
        log.setInputJson("{\"message\":\"daily report\",\"noClarification\":true,"
                + "\"deviceConnectionId\":88}");
        log.setResultText("final reply");
        log.setDurationMs(1200);
        log.setCreatedAt(FIRST_FIRE);
        when(logMapper.selectList(any())).thenReturn(List.of(log));

        List<TaskAutomationLogVO> logs = service.listLogs(13L, 20);

        assertEquals(1, logs.size());
        TaskAutomationLogVO vo = logs.get(0);
        assertEquals("daily report", vo.getInput().getMessage());
        assertEquals(Boolean.TRUE, vo.getInput().getNoClarification());
        assertEquals(88L, vo.getInput().getDeviceConnectionId());
        assertEquals("final reply", vo.getResultText());
        verify(terminalLogWriter).reconcile(active, log);
    }

    @Test
    void updateRecomputesNextFireForActiveAutomation() {
        AgentTaskAutomation active = automation(12L, TaskAutomationConstants.STATUS_ACTIVE);
        when(automationMapper.selectById(12L)).thenReturn(active);
        when(automationMapper.updateById(any(AgentTaskAutomation.class))).thenReturn(1);
        UpdateTaskAutomationDTO dto = new UpdateTaskAutomationDTO();
        dto.setCron("0 30 8 * * *");
        dto.setName("renamed");

        TaskAutomationVO vo = service.update(null, 12L, dto);

        assertEquals("renamed", vo.getName());
        assertEquals("0 30 8 * * *", vo.getCron());
        assertEquals(FIRST_FIRE, vo.getNextFireAt());
        verify(nextFire).validateCron(eq("0 30 8 * * *"), eq("Asia/Shanghai"), eq(60L));
    }

    @Test
    void pageFiltersByCreatorAndSessionInstanceStatusKeyword() {
        Page<AgentTaskAutomation> mpPage = new Page<>(1, 20, 1);
        mpPage.setRecords(List.of(automation(7L, TaskAutomationConstants.STATUS_ACTIVE)));
        when(automationMapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(mpPage);

        PageResult<TaskAutomationVO> result = service.page(
                SESSION_ID, " active ", 5L, "daily", 1, 20);

        assertEquals(1, result.getRecords().size());
        assertEquals(1L, result.getTotal());
        assertEquals(1L, result.getPage());
        assertEquals(20L, result.getPageSize());
        assertEquals(USERNAME, result.getRecords().get(0).getCreatedBy());

        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(automationMapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(20L, pageCaptor.getValue().getSize());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        Collection<Object> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("session_id"));
        assertTrue(sql.contains("instance_id"));
        assertTrue(sql.contains("status"));
        assertTrue(sql.contains("name"));
        assertTrue(sql.contains("prompt"));
        assertTrue(params.contains(USERNAME));
        assertTrue(params.contains(SESSION_ID));
        assertTrue(params.contains(5L));
        assertTrue(params.contains("ACTIVE"));
        assertTrue(params.contains("%daily%"));
    }

    @Test
    void pageClampsPageAndSizeAndSkipsOptionalFilters() {
        Page<AgentTaskAutomation> mpPage = new Page<>(1, 100, 0);
        mpPage.setRecords(List.of());
        when(automationMapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(mpPage);

        PageResult<TaskAutomationVO> result = service.page(null, null, null, null, 0, 500);

        assertEquals(0, result.getRecords().size());
        assertEquals(1L, result.getPage());
        assertEquals(100L, result.getPageSize());

        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(automationMapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(100L, pageCaptor.getValue().getSize());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        Collection<Object> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(sql.contains("created_by"));
        assertFalse(sql.contains("session_id"));
        assertFalse(sql.contains("instance_id"));
        assertFalse(sql.contains("status"));
        assertTrue(params.contains(USERNAME));
    }

    private static SessionVO session() {
        SessionVO session = new SessionVO();
        session.setId(3L);
        session.setAgentInstanceId(5L);
        session.setTenantId(2L);
        session.setCreatedBy(USERNAME);
        session.setSessionType("CONSOLE");
        return session;
    }

    private static AgentTaskAutomation automation(long id, String status) {
        AgentTaskAutomation automation = new AgentTaskAutomation();
        automation.setId(id);
        automation.setTenantId(2L);
        automation.setSessionId(3L);
        automation.setInstanceId(5L);
        automation.setName("daily report");
        automation.setPrompt("daily report");
        automation.setCron("0 0 9 * * *");
        automation.setTimezone("Asia/Shanghai");
        automation.setStatus(status);
        automation.setCreatedBy(USERNAME);
        automation.setFireCount(0);
        automation.setConsecutiveFailures(0);
        return automation;
    }
}
