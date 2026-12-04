package com.buukle.agent.superagent.service;

import com.buukle.agent.channel.spi.AgentStreamPort;
import com.buukle.agent.device.domain.AgentDeviceTask;
import com.buukle.agent.device.dtvo.dto.DeviceTaskCompleteDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskFailDTO;
import com.buukle.agent.device.dtvo.enums.DeviceTaskStatus;
import com.buukle.agent.device.dtvo.vo.DeviceTaskAckVO;
import com.buukle.agent.device.repository.AgentDeviceSessionMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskDeliveryMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskMapper;
import com.buukle.agent.device.service.impl.DeviceTaskServiceImpl;
import com.buukle.agent.device.spi.DeviceTaskCompletedEvent;
import com.buukle.agent.device.spi.DeviceTaskFailedEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeviceTaskServiceImplTest {

    private static final Long CONNECTION_ID = 3L;
    private static final Long TASK_ID = 11L;

    @Mock AgentDeviceTaskMapper taskMapper;
    @Mock AgentDeviceTaskDeliveryMapper deliveryMapper;
    @Mock AgentDeviceSessionMapper sessionMapper;
    @Mock ObjectProvider<AgentStreamPort> streamPortProvider;
    @Mock ApplicationEventPublisher eventPublisher;

    private DeviceTaskServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new DeviceTaskServiceImpl(taskMapper, deliveryMapper, sessionMapper,
                streamPortProvider, eventPublisher);
        ReflectionTestUtils.setField(service, "taskTimeoutSeconds", 600L);
    }

    @Test
    void ackClaimsPendingTask() {
        AgentDeviceTask task = task(DeviceTaskStatus.PENDING);
        when(taskMapper.selectOne(any())).thenReturn(task);
        when(taskMapper.claim(any(), any(), any(), any())).thenReturn(1);

        DeviceTaskAckVO ack = service.ack(CONNECTION_ID, TASK_ID);

        assertNotNull(ack.getLeaseToken());
        assertEquals(TASK_ID, ack.getTask().getTaskId());
    }

    @Test
    void completePublishesCompletedEvent() {
        AgentDeviceTask task = task(DeviceTaskStatus.RUNNING);
        when(taskMapper.selectOne(any())).thenReturn(task);
        when(taskMapper.complete(any(), any(), any(), any(), any())).thenReturn(1);

        DeviceTaskCompleteDTO dto = new DeviceTaskCompleteDTO();
        dto.setLeaseToken("lease");
        dto.setText("done");
        service.complete(CONNECTION_ID, TASK_ID, dto);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(captor.capture());
        DeviceTaskCompletedEvent event = (DeviceTaskCompletedEvent) captor.getValue();
        assertEquals(TASK_ID, event.taskId());
        assertEquals("done", event.text());
    }

    @Test
    void failPublishesFailedEvent() {
        AgentDeviceTask task = task(DeviceTaskStatus.RUNNING);
        when(taskMapper.selectOne(any())).thenReturn(task);

        DeviceTaskFailDTO dto = new DeviceTaskFailDTO();
        dto.setErrorCode("DEVICE_ERROR");
        dto.setErrorMessage("boom");
        service.fail(CONNECTION_ID, TASK_ID, dto);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(captor.capture());
        DeviceTaskFailedEvent event = (DeviceTaskFailedEvent) captor.getValue();
        assertEquals("DEVICE_ERROR", event.errorCode());
    }

    private static AgentDeviceTask task(String status) {
        AgentDeviceTask task = new AgentDeviceTask();
        task.setId(TASK_ID);
        task.setConnectionId(CONNECTION_ID);
        task.setStatus(status);
        task.setLeaseToken("lease");
        return task;
    }
}
