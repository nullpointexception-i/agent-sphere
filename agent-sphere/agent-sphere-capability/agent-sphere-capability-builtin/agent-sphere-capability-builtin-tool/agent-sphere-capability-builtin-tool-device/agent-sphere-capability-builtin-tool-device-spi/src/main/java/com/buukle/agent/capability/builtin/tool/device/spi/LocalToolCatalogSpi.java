package com.buukle.agent.capability.builtin.tool.device.spi;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;

import java.util.List;

/** Resolves local tools registered by desktop runtimes. */
public interface LocalToolCatalogSpi {

    LocalToolVO getTool(Long toolId);

    List<LocalToolVO> listToolsByConnection(Long connectionId);

    /** Latest enabled tool with this name registered by the owner's devices. */
    LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredConnectionId);

    /** One enabled tool per name across the owner's devices. */
    List<LocalToolVO> listByOwner(String username);
}
