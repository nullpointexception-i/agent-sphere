package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.common.localtool.LocalToolCatalogSpi;
import com.buukle.agent.common.localtool.LocalToolVO;
import com.buukle.agent.superagent.service.LocalToolRegistryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class LocalToolCatalogServiceImpl implements LocalToolCatalogSpi {

    private final LocalToolRegistryService registryService;

    @Override
    public LocalToolVO getTool(Long toolId) {
        return registryService.get(toolId);
    }

    @Override
    public List<LocalToolVO> listToolsByRuntime(Long runtimeId) {
        return registryService.listByRuntime(runtimeId);
    }

    @Override
    public LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredRuntimeId) {
        return registryService.findByOwnerAndName(username, toolName, preferredRuntimeId);
    }

    @Override
    public List<LocalToolVO> listByOwner(String username) {
        return registryService.listByOwner(username);
    }
}
