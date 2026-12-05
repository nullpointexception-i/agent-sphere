package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.device.domain.AgentDevice;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.service.DeviceToolRegistryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DeviceToolCatalogServiceImpl implements LocalToolCatalogSpi {

    private final DeviceToolRegistryService registryService;
    private final AgentDeviceConnectionMapper connectionMapper;
    private final AgentDeviceMapper deviceMapper;

    @Override
    public LocalToolVO getTool(Long toolId) {
        return registryService.get(toolId);
    }

    @Override
    public List<LocalToolVO> listToolsByConnection(Long connectionId) {
        return registryService.listByConnection(connectionId);
    }

    @Override
    public LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredConnectionId) {
        return registryService.findByOwnerAndName(username, toolName, preferredConnectionId);
    }

    @Override
    public List<LocalToolVO> listByOwner(String username) {
        return registryService.listByOwner(username);
    }

    @Override
    public boolean isDeviceToolAuthorized(Long connectionId) {
        if (connectionId == null) {
            return false;
        }
        AgentDeviceConnection connection = connectionMapper.selectById(connectionId);
        if (connection == null || connection.getDeviceId() == null) {
            return false;
        }
        AgentDevice device = deviceMapper.selectById(connection.getDeviceId());
        return device != null
                && DeviceToolAuthorization.ALLOW_ALL
                == DeviceToolAuthorization.from(device.getToolAuthorization());
    }
}
