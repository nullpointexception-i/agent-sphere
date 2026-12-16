package com.buukle.agent.instance.service;

import com.buukle.agent.instance.spi.ActiveInputModeSpi;
import com.buukle.agent.instance.dtvo.vo.ActiveInputModeVO;
import com.buukle.agent.instance.dtvo.vo.UserPreferenceVO;

/** Configuration service for active-run input mode layers. */
public interface ActiveInputModeService extends ActiveInputModeSpi {
    ActiveInputModeVO resolve(Long sessionId, Long instanceId, Long userId);

    UserPreferenceVO getUserPreference(Long userId);

    void updateUserPreference(Long userId, String mode);
}
