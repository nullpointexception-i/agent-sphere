package com.buukle.agent.device.spi;

/** Read access to the desktop-side session reference of one agent thread. */
public interface DeviceSessionPort {

    /**
     * Returns the desktop session reference recorded by a previous task for
     * {@code (superAgentId, threadId)}, or {@code null} when none exists yet.
     */
    String findSessionRef(Long superAgentId, Long threadId);
}
