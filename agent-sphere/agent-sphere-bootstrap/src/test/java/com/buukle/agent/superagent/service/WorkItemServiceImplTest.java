package com.buukle.agent.superagent.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.superagent.domain.AgentSuperAgent;
import com.buukle.agent.superagent.domain.AgentWorkItem;
import com.buukle.agent.superagent.dtvo.vo.WorkItemVO;
import com.buukle.agent.superagent.repository.AgentSuperAgentMapper;
import com.buukle.agent.superagent.repository.AgentWorkItemMapper;
import com.buukle.agent.superagent.service.impl.WorkItemServiceImpl;
import com.buukle.agent.superagent.spi.WorkerControlPort;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;

import java.util.Collections;
import java.util.HashSet;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkItemServiceImplTest {

    @Mock
    AgentWorkItemMapper workItemMapper;
    @Mock
    AgentSuperAgentMapper superAgentMapper;
    @Mock
    AgentTimelineSpi agentTimelineSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    ObjectProvider<WorkerControlPort> workerControlPortProvider;
    @Mock
    WorkerControlPort workerControlPort;
    @Mock
    ApplicationEventPublisher eventPublisher;

    WorkItemServiceImpl service;

    @BeforeAll
    static void initMpTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentWorkItem.class);
    }

    @BeforeEach
    void setUp() {
        service = new WorkItemServiceImpl(workItemMapper, superAgentMapper, agentTimelineSpi, sessionSpi,
                workerControlPortProvider, eventPublisher);
        AuthContext.setUserId(1L);
        AuthContext.setUsername("alice");
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
    }

    @Test
    void retry_requeuesFailedItem_andIncrementsAttempt() {
        AgentWorkItem item = item("FAILED", 1);
        when(workItemMapper.selectById(7L)).thenReturn(item);
        when(superAgentMapper.selectById(3L)).thenReturn(agent());

        service.retry(3L, 7L);

        ArgumentCaptor<AgentWorkItem> captor = ArgumentCaptor.forClass(AgentWorkItem.class);
        verify(workItemMapper).updateById(captor.capture());
        assertEquals("QUEUED", captor.getValue().getStatus());
        assertEquals(2, captor.getValue().getAttempt());
        assertEquals(null, captor.getValue().getWorkerSessionId());
    }

    @Test
    void cancel_stopsWorker_andMarksCancelled() {
        AgentWorkItem item = item("RUNNING", 1);
        item.setWorkerSessionId(9L);
        when(workItemMapper.selectById(7L)).thenReturn(item);
        when(superAgentMapper.selectById(3L)).thenReturn(agent());
        when(workerControlPortProvider.getIfAvailable()).thenReturn(workerControlPort);

        service.cancel(3L, 7L);

        verify(workerControlPort).cancel(9L);
        ArgumentCaptor<AgentWorkItem> captor = ArgumentCaptor.forClass(AgentWorkItem.class);
        verify(workItemMapper).updateById(captor.capture());
        assertEquals("CANCELLED", captor.getValue().getStatus());
    }

    @Test
    void page_returnsRecordsAndResolvesRouterSessionId() {
        when(superAgentMapper.selectById(3L)).thenReturn(agent());
        AgentWorkItem item = item("RUNNING", 1);
        item.setThreadId(11L);
        Page<AgentWorkItem> page = new Page<>(2, 5);
        page.setRecords(List.of(item));
        page.setTotal(12);
        when(workItemMapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(page);
        when(sessionSpi.findRouterSessions(Collections.singleton(11L), 3L))
                .thenReturn(List.of(router(55L, 11L)));

        PageResult<WorkItemVO> result = service.page(3L, "running", 2, 5);

        assertEquals(12L, result.getTotal());
        assertEquals(2L, result.getPage());
        assertEquals(5L, result.getPageSize());
        assertEquals(1, result.getRecords().size());
        assertEquals(55L, result.getRecords().get(0).getRouterSessionId());
        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        verify(workItemMapper).selectPage(pageCaptor.capture(), any(Wrapper.class));
        assertEquals(2L, pageCaptor.getValue().getCurrent());
        assertEquals(5L, pageCaptor.getValue().getSize());
        assertFalse(AuthContext.isSuperAdmin());
    }

    @Test
    void page_normalizesPageAndClampsSize() {
        when(superAgentMapper.selectById(3L)).thenReturn(agent());
        when(workItemMapper.selectPage(any(Page.class), any(Wrapper.class)))
                .thenAnswer(invocation -> new Page<>(1, 100));

        PageResult<WorkItemVO> result = service.page(3L, null, 0, 500);

        assertEquals(1L, result.getPage());
        assertEquals(100L, result.getPageSize());
        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        verify(workItemMapper).selectPage(pageCaptor.capture(), any(Wrapper.class));
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(100L, pageCaptor.getValue().getSize());
    }

    @Test
    void page_clampsNonPositiveSizeToOne() {
        when(superAgentMapper.selectById(3L)).thenReturn(agent());
        when(workItemMapper.selectPage(any(Page.class), any(Wrapper.class)))
                .thenAnswer(invocation -> new Page<>(1, 1));

        PageResult<WorkItemVO> result = service.page(3L, null, 1, 0);

        assertEquals(1L, result.getPageSize());
        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        verify(workItemMapper).selectPage(pageCaptor.capture(), any(Wrapper.class));
        assertEquals(1L, pageCaptor.getValue().getSize());
    }

    @Test
    void page_rejectsSuperAgentNotOwnedByCaller() {
        AgentSuperAgent otherOwner = agent();
        otherOwner.setOwnerUserId(2L);
        when(superAgentMapper.selectById(3L)).thenReturn(otherOwner);

        assertThrows(BizException.class, () -> service.page(3L, null, 1, 10));

        verify(workItemMapper, never()).selectPage(any(Page.class), any(Wrapper.class));
    }

    @Test
    void list_resolvesRouterSessionOncePerThread() {
        when(superAgentMapper.selectById(3L)).thenReturn(agent());
        AgentWorkItem first = item("RUNNING", 1);
        first.setThreadId(11L);
        AgentWorkItem second = item("QUEUED", 1);
        second.setId(8L);
        second.setThreadId(11L);
        when(workItemMapper.selectList(any(Wrapper.class))).thenReturn(List.of(first, second));
        when(sessionSpi.findRouterSessions(Collections.singleton(11L), 3L))
                .thenReturn(List.of(router(55L, 11L)));

        List<WorkItemVO> result = service.list(3L, null);

        assertEquals(2, result.size());
        assertTrue(result.stream()
                .allMatch(vo -> Long.valueOf(55L).equals(vo.getRouterSessionId())));
        verify(sessionSpi, times(1)).findRouterSessions(Collections.singleton(11L), 3L);
    }

    @Test
    void list_resolvesMultipleThreadsInOneBatchLookup() {
        when(superAgentMapper.selectById(3L)).thenReturn(agent());
        AgentWorkItem first = item("RUNNING", 1);
        first.setThreadId(11L);
        AgentWorkItem second = item("QUEUED", 1);
        second.setId(8L);
        second.setThreadId(12L);
        when(workItemMapper.selectList(any(Wrapper.class))).thenReturn(List.of(first, second));
        when(sessionSpi.findRouterSessions(
                new HashSet<>(List.of(11L, 12L)), 3L))
                .thenReturn(List.of(router(56L, 12L), router(55L, 11L)));

        List<WorkItemVO> result = service.list(3L, null);

        assertEquals(55L, result.get(0).getRouterSessionId());
        assertEquals(56L, result.get(1).getRouterSessionId());
        verify(sessionSpi, times(1)).findRouterSessions(
                new HashSet<>(List.of(11L, 12L)), 3L);
    }

    private static SessionVO router(Long id, Long threadId) {
        SessionVO session = new SessionVO();
        session.setId(id);
        session.setThreadId(threadId);
        return session;
    }

    private static AgentWorkItem item(String status, int attempt) {
        AgentWorkItem item = new AgentWorkItem();
        item.setId(7L);
        item.setSuperAgentId(3L);
        item.setStatus(status);
        item.setAttempt(attempt);
        return item;
    }

    private static AgentSuperAgent agent() {
        AgentSuperAgent agent = new AgentSuperAgent();
        agent.setId(3L);
        agent.setOwnerUserId(1L);
        return agent;
    }
}
