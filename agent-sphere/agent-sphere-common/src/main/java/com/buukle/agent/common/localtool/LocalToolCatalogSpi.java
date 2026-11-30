package com.buukle.agent.common.localtool;

import java.util.List;

/** Resolves local tools registered by desktop runtimes. */
public interface LocalToolCatalogSpi {

    LocalToolVO getTool(Long toolId);

    List<LocalToolVO> listToolsByRuntime(Long runtimeId);

    /** Latest enabled tool with this name registered by the owner's devices. */
    LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredRuntimeId);

    /** One enabled tool per name across the owner's devices. */
    List<LocalToolVO> listByOwner(String username);
}
