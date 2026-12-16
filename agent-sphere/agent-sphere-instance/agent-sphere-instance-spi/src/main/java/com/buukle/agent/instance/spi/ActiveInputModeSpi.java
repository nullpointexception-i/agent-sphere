package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.vo.ActiveInputModeVO;

/** Resolves the effective active-run input mode with layer precedence. */
public interface ActiveInputModeSpi {
    /**
     * Precedence: session override > instance override > user global preference > default APPEND.
     *
     * @param instanceId may be null; resolved from session when absent
     * @param userId     current authenticated user id; may be null for internal calls
     */
    ActiveInputModeVO resolve(Long sessionId, Long instanceId, Long userId);
}
