package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.device.service.DeviceToolRegistryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DeviceToolCatalogServiceImpl implements LocalToolCatalogSpi {

    private final DeviceToolRegistryService registryService;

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
}
