package com.buukle.agent.superagent.service;

import com.buukle.agent.common.localtool.LocalToolManifest;
import com.buukle.agent.common.localtool.LocalToolVO;

import java.util.List;

/** Registry of local tools reported by desktop runtimes. */
public interface LocalToolRegistryService {

    List<LocalToolVO> register(Long runtimeId, List<LocalToolManifest> manifests);

    List<LocalToolVO> listByRuntime(Long runtimeId);

    LocalToolVO get(Long id);

    /** Enabled tool by owner + name, preferring an explicitly selected device. */
    LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredRuntimeId);

    /** One enabled tool per name across all devices owned by the user. */
    List<LocalToolVO> listByOwner(String username);
}
