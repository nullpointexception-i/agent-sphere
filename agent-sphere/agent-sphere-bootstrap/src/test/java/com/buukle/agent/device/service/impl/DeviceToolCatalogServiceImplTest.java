package com.buukle.agent.device.service.impl;

import com.buukle.agent.device.domain.AgentDevice;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.service.DeviceToolRegistryService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeviceToolCatalogServiceImplTest {

    private static final Long CONNECTION_ID = 7L;
    private static final Long DEVICE_ID = 3L;

    @Mock DeviceToolRegistryService registryService;
    @Mock AgentDeviceConnectionMapper connectionMapper;
    @Mock AgentDeviceMapper deviceMapper;

    private DeviceToolCatalogServiceImpl service() {
        return new DeviceToolCatalogServiceImpl(registryService, connectionMapper, deviceMapper);
    }

    @Test
    void missingConnectionIsNotAuthorized() {
        assertFalse(service().isDeviceToolAuthorized(null));
        assertFalse(service().isDeviceToolAuthorized(CONNECTION_ID));
    }

    @Test
    void allowAllDeviceIsAuthorized() {
        AgentDeviceConnection connection = new AgentDeviceConnection();
        connection.setDeviceId(DEVICE_ID);
        AgentDevice device = new AgentDevice();
        device.setToolAuthorization(DeviceToolAuthorization.ALLOW_ALL.name());
        when(connectionMapper.selectById(CONNECTION_ID)).thenReturn(connection);
        when(deviceMapper.selectById(DEVICE_ID)).thenReturn(device);

        assertTrue(service().isDeviceToolAuthorized(CONNECTION_ID));
    }

    @Test
    void promptDeviceIsNotAuthorized() {
        AgentDeviceConnection connection = new AgentDeviceConnection();
        connection.setDeviceId(DEVICE_ID);
        AgentDevice device = new AgentDevice();
        device.setToolAuthorization(DeviceToolAuthorization.PROMPT.name());
        when(connectionMapper.selectById(CONNECTION_ID)).thenReturn(connection);
        when(deviceMapper.selectById(DEVICE_ID)).thenReturn(device);

        assertFalse(service().isDeviceToolAuthorized(CONNECTION_ID));
    }

    @Test
    void unknownDeviceIsNotAuthorized() {
        AgentDeviceConnection connection = new AgentDeviceConnection();
        connection.setDeviceId(DEVICE_ID);
        when(connectionMapper.selectById(CONNECTION_ID)).thenReturn(connection);
        when(deviceMapper.selectById(DEVICE_ID)).thenReturn(null);

        assertFalse(service().isDeviceToolAuthorized(CONNECTION_ID));
    }
}
