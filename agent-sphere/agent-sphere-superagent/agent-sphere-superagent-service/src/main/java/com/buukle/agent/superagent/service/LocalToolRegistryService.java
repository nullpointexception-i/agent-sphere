package com.buukle.agent.superagent.service;

import com.buukle.agent.common.localtool.LocalToolManifest;
import com.buukle.agent.common.localtool.LocalToolVO;

import java.util.List;

/** Registry of local tools reported by desktop runtimes. */
public interface LocalToolRegistryService {

    List<LocalToolVO> register(Long runtimeId, List<LocalToolManifest> manifests);

    List<LocalToolVO> listByRuntime(Long runtimeId);

    LocalToolVO get(Long id);
}
