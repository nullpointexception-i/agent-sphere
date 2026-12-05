package com.buukle.agent.runtime.orchestration.pipeline;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.common.constant.ToolSecurityLevel;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ContextPreparerLocalToolSecurityLevelTest {

    @Test
    void criticalToolRequiresApprovalByDefault() {
        assertEquals(ToolSecurityLevel.L2.name(),
                ContextPreparer.localToolSecurityLevel(LocalToolConstants.RISK_CRITICAL, false));
    }

    @Test
    void criticalToolSkipsApprovalWhenDeviceAuthorized() {
        assertEquals(ToolSecurityLevel.L1.name(),
                ContextPreparer.localToolSecurityLevel(LocalToolConstants.RISK_CRITICAL, true));
    }

    @Test
    void readableToolNeverRequiresApproval() {
        assertEquals(ToolSecurityLevel.L1.name(),
                ContextPreparer.localToolSecurityLevel(LocalToolConstants.RISK_READ, false));
    }
}
