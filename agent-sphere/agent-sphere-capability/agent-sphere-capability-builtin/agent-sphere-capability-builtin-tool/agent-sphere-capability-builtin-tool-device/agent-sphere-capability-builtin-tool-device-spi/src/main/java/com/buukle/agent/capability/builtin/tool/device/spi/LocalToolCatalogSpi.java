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

    /**
     * Whether the device behind this connection allows local tools without
     * per-call approval.
     *
     * <p>When true the runtime treats the device's local tools as pre-approved
     * and skips the server-side L2 approval drawer. Implementations without a
     * device policy keep the default (approval required).
     */
    default boolean isDeviceToolAuthorized(Long connectionId) {
        return false;
    }
}
