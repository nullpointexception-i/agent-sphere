package com.buukle.agent.common.localtool;

import java.util.List;

/** Resolves local tools registered by desktop runtimes. */
public interface LocalToolCatalogSpi {

    LocalToolVO getTool(Long toolId);

    List<LocalToolVO> listToolsByRuntime(Long runtimeId);
}
