package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.event.InputMessageEventType;
import com.buukle.agent.instance.domain.AgentInputMessage;
import com.buukle.agent.instance.dtvo.dto.AdmitInputMessageDTO;
import com.buukle.agent.instance.dtvo.enums.InputMessageStatus;
import com.buukle.agent.instance.dtvo.enums.InputMessageWithdrawResult;
import com.buukle.agent.instance.dtvo.vo.SessionInputMessageVO;
import com.buukle.agent.instance.repository.AgentInputMessageMapper;
import com.buukle.agent.instance.service.impl.AgentInputMessageServiceImpl;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AgentInputMessageServiceImplTest {

    private static final long SESSION_ID = 7L;
    private static final long RUN_ID = 3L;

    @Mock
    AgentInputMessageMapper messageMapper;
    @Mock
    AgentTimelineSpi timelineSpi;
    @Mock
    RedissonClient redissonClient;
    @Mock
    RLock lock;
    @Mock
    ApplicationEventPublisher eventPublisher;

    AgentInputMessageServiceImpl service;

    @org.junit.jupiter.api.BeforeAll
    static void initMybatisLambdaCache() {
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), "fixture"),
                AgentInputMessage.class);
    }

    @BeforeEach
    void setUp() {
        lenient().when(redissonClient.getLock(anyString())).thenReturn(lock);
        lenient().when(lock.isHeldByCurrentThread()).thenReturn(true);
        service = new AgentInputMessageServiceImpl(messageMapper, timelineSpi, redissonClient, eventPublisher);
    }

    @Test
    void admitPersistsPendingInputAndCreatesPendingTimelineRow() {
        when(messageMapper.selectOne(any())).thenReturn(null);
        when(messageMapper.insert(any(AgentInputMessage.class))).thenAnswer(inv -> {
            AgentInputMessage row = inv.getArgument(0);
            row.setId(1L);
            return 1;
        });
        when(messageMapper.update(any(), any())).thenReturn(1);
        when(timelineSpi.recordInputMessage(eq(SESSION_ID), eq(RUN_ID), eq("APPEND"), eq("PENDING"), eq(1L)))
                .thenReturn(50L);

        AdmitInputMessageDTO dto = new AdmitInputMessageDTO();
        dto.setSessionId(SESSION_ID);
        dto.setAnchorRunId(RUN_ID);
        dto.setSource("USER");
        dto.setMode("APPEND");
        dto.setText("follow up");

        SessionInputMessageVO vo = service.admit(dto);

        assertEquals(InputMessageStatus.PENDING.name(), vo.getStatus());
        assertEquals(50L, vo.getTimelineSeq());
        verify(timelineSpi).recordInputMessage(SESSION_ID, RUN_ID, "APPEND", "PENDING", 1L);
        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        RuntimeEventVO event = (RuntimeEventVO) eventCaptor.getValue();
        assertEquals(InputMessageEventType.INPUT_MESSAGE_UPDATED, event.getEventType());
        assertNotNull(event.getData().getMessageId());
        verify(lock).unlock();
    }

    @Test
    void withdrawMovesPendingToWithdrawnAndCancelsTimeline() {
        AgentInputMessage row = new AgentInputMessage();
        row.setId(1L);
        row.setSessionId(SESSION_ID);
        row.setMessageId("msg-1");
        row.setMode("APPEND");
        row.setStatus(InputMessageStatus.PENDING.name());
        row.setTimelineSeq(50L);
        when(messageMapper.selectOne(any())).thenReturn(row);
        when(messageMapper.update(any(), any())).thenReturn(1);

        InputMessageWithdrawResult result = service.withdraw(SESSION_ID, "msg-1");

        assertEquals(InputMessageWithdrawResult.WITHDRAWN, result);
        verify(timelineSpi).updateInputMessage(eq(SESSION_ID), eq(50L), eq("CANCELLED"),
                eq("WITHDRAWN"), any(), any());
        verify(eventPublisher).publishEvent(any(RuntimeEventVO.class));
    }

    @Test
    void withdrawConsumedReturnsAlreadyConsumed() {
        AgentInputMessage row = new AgentInputMessage();
        row.setId(1L);
        row.setSessionId(SESSION_ID);
        row.setMessageId("msg-1");
        row.setStatus(InputMessageStatus.CONSUMED.name());
        when(messageMapper.selectOne(any())).thenReturn(row);

        InputMessageWithdrawResult result = service.withdraw(SESSION_ID, "msg-1");

        assertEquals(InputMessageWithdrawResult.ALREADY_CONSUMED, result);
    }

    @Test
    void markConsumedMovesDispatchingToConsumedAndUpdatesTimeline() {
        AgentInputMessage row = new AgentInputMessage();
        row.setId(1L);
        row.setSessionId(SESSION_ID);
        row.setMessageId("msg-1");
        row.setMode("APPEND");
        row.setStatus(InputMessageStatus.DISPATCHING.name());
        row.setTimelineSeq(50L);
        when(messageMapper.selectOne(any())).thenReturn(row);
        when(messageMapper.update(any(), any())).thenReturn(1);

        service.markConsumed("msg-1", 9L, 4L);

        verify(timelineSpi).updateInputMessage(eq(SESSION_ID), eq(50L), eq("COMPLETED"),
                any(), any(), eq(9L));
        verify(eventPublisher).publishEvent(any(RuntimeEventVO.class));
    }
}
