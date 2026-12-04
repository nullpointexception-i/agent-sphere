package com.buukle.agent.superagent.service;

import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.dtvo.vo.DeviceTaskPayloadVO;
import com.buukle.agent.device.spi.DeviceConnectionRef;
import com.buukle.agent.device.spi.DeviceRuntimePort;
import com.buukle.agent.device.spi.DeviceTaskBusinessTypes;
import com.buukle.agent.device.spi.DeviceTaskCommand;
import com.buukle.agent.device.spi.DeviceTaskPort;
import com.buukle.agent.superagent.domain.AgentEventDelivery;
import com.buukle.agent.superagent.domain.AgentSuperAgent;
import com.buukle.agent.superagent.dtvo.enums.AgentEventDeliveryStatus;
import com.buukle.agent.superagent.dtvo.enums.AgentType;
import com.buukle.agent.superagent.repository.AgentEventDeliveryMapper;
import com.buukle.agent.superagent.repository.AgentEventMapper;
import com.buukle.agent.superagent.repository.AgentSuperAgentMapper;
import com.buukle.agent.superagent.service.impl.DeviceTaskPayloadBuilder;
import com.buukle.agent.superagent.service.impl.LocalAgentDispatcher;
import com.buukle.agent.superagent.spi.LocalAgentDispatchCommand;
import com.buukle.agent.superagent.spi.LocalAgentDispatchResult;
import com.buukle.agent.superagent.spi.LocalProjectMentionCommand;
import com.buukle.agent.superagent.spi.LocalProjectMentionDispatchResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LocalAgentDispatcherTest {

    private static final Long AGENT_ID = 1L;
    private static final Long CONNECTION_ID = 3L;
    private static final Long DEVICE_ID = 9L;
    private static final Long THREAD_ID = 5L;

    @Mock AgentSuperAgentMapper superAgentMapper;
    @Mock AgentEventMapper eventMapper;
    @Mock AgentEventDeliveryMapper deliveryMapper;
    @Mock DeviceTaskPayloadBuilder payloadBuilder;
    @Mock DeviceRuntimePort deviceRuntimePort;
    @Mock DeviceTaskPort deviceTaskPort;

    private LocalAgentDispatcher dispatcher;

    @BeforeEach
    void setUp() {
        dispatcher = new LocalAgentDispatcher(superAgentMapper, eventMapper, deliveryMapper,
                payloadBuilder, deviceRuntimePort, deviceTaskPort);
        ReflectionTestUtils.setField(dispatcher, "taskTimeoutSeconds", 600L);
        ReflectionTestUtils.setField(dispatcher, "offlineTtlSeconds", 300L);
    }

    @Test
    void dispatchQueuesTaskThroughDevicePort() {
        AgentSuperAgent agent = localAgent();
        when(superAgentMapper.selectById(AGENT_ID)).thenReturn(agent);
        when(deviceRuntimePort.findById(CONNECTION_ID)).thenReturn(Optional.of(connection()));
        when(deviceRuntimePort.isOnline(CONNECTION_ID)).thenReturn(true);

        AgentEventDelivery delivery = new AgentEventDelivery();
        delivery.setId(10L);
        delivery.setSuperAgentId(AGENT_ID);
        delivery.setStatus(AgentEventDeliveryStatus.PENDING);
        when(deliveryMapper.selectBatchIds(List.of(10L))).thenReturn(List.of(delivery));
        when(payloadBuilder.build(any(), anyLong(), any(), anyLong()))
                .thenReturn(new DeviceTaskPayloadVO());
        when(deviceTaskPort.enqueue(any())).thenReturn(77L);

        LocalAgentDispatchResult result = dispatcher.dispatch(
                new LocalAgentDispatchCommand(AGENT_ID, THREAD_ID, List.of(10L)));

        assertTrue(result.accepted());
        assertEquals(77L, result.taskId());
        ArgumentCaptor<DeviceTaskCommand> captor = ArgumentCaptor.forClass(DeviceTaskCommand.class);
        verify(deviceTaskPort).enqueue(captor.capture());
        assertEquals(CONNECTION_ID, captor.getValue().connectionId());
        assertEquals(DEVICE_ID, captor.getValue().deviceId());
        assertEquals(AgentEventDeliveryStatus.RUNNING, delivery.getStatus());
        assertEquals(77L, delivery.getTargetTaskId());
    }

    @Test
    void projectMentionReusesActiveTask() {
        when(superAgentMapper.selectById(AGENT_ID)).thenReturn(localAgent());
        when(deviceRuntimePort.findById(CONNECTION_ID)).thenReturn(Optional.of(connection()));
        when(deviceRuntimePort.isOnline(CONNECTION_ID)).thenReturn(true);
        when(deviceTaskPort.findActiveByBusiness(DeviceTaskBusinessTypes.PROJECT_MENTION, 99L))
                .thenReturn(Optional.of(55L));

        LocalProjectMentionDispatchResult result = dispatcher.dispatch(
                new LocalProjectMentionCommand(1L, AGENT_ID, 7L, "Alice", 1L, 2L, 3L,
                        99L, THREAD_ID, "Thread", "question"));

        assertTrue(result.accepted());
        assertEquals(55L, result.taskId());
        verify(deviceTaskPort, org.mockito.Mockito.never()).enqueue(any());
    }

    private static AgentSuperAgent localAgent() {
        AgentSuperAgent agent = new AgentSuperAgent();
        agent.setId(AGENT_ID);
        agent.setTenantId(1L);
        agent.setAgentType(AgentType.LOCAL);
        agent.setDeviceConnectionId(CONNECTION_ID);
        agent.setName("local-avatar");
        agent.setCreatedBy("owner");
        return agent;
    }

    private static DeviceConnectionRef connection() {
        return new DeviceConnectionRef(CONNECTION_ID, DEVICE_ID, 7L,
                "OPENCODE", DeviceConnectionStatus.ACTIVE);
    }
}
