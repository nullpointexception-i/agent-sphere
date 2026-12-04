package com.buukle.agent.device.service;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolManifest;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;

import java.util.List;

/** Registry of local tools reported by desktop runtimes. */
public interface DeviceToolRegistryService {

    List<LocalToolVO> register(Long connectionId, List<LocalToolManifest> manifests);

    List<LocalToolVO> listByConnection(Long connectionId);

    LocalToolVO get(Long id);

    /** Enabled tool by owner + name, preferring an explicitly selected device. */
    LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredConnectionId);

    /** One enabled tool per name across all devices owned by the user. */
    List<LocalToolVO> listByOwner(String username);
}
