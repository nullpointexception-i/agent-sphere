package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import com.buukle.agent.common.constant.ToolApprovalScope;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.ToolApprovalGrantSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ToolApprovalServiceResolveTest {

    @Mock
    private ToolApprovalSpi approvalSpi;
    @Mock
    private ToolApprovalGrantSpi grantSpi;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @Test
    void ignoresDecisionsForAlreadyAllowedCalls() {
        when(approvalSpi.getByApprovalId("a-1")).thenReturn(approval("SESSION"));
        when(approvalSpi.resolve(anyString(), anyList(), anyString(), anyString())).thenReturn(true);
        ToolApprovalService service = new ToolApprovalService(approvalSpi, grantSpi, eventPublisher);

        boolean resolved = service.resolve(1L, 2L, "a-1", List.of(
                new ApprovalDecisionDTO("todo", "ALLOW_SESSION"),
                new ApprovalDecisionDTO("shell", "ALLOW_SESSION")), "admin");

        assertTrue(resolved);
        verify(grantSpi).grant(1L, 2L, "local:shell", "Shell", "L2", "SESSION", "admin");
        verify(grantSpi, never()).grant(anyLong(), anyLong(), eq("builtin:todowrite"),
                anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void rejectsDecisionAboveTheCallScope() {
        when(approvalSpi.getByApprovalId("a-1")).thenReturn(approval("ONCE"));
        ToolApprovalService service = new ToolApprovalService(approvalSpi, grantSpi, eventPublisher);

        boolean resolved = service.resolve(1L, 2L, "a-1", List.of(
                new ApprovalDecisionDTO("todo", "ALLOW_ONCE"),
                new ApprovalDecisionDTO("shell", "ALLOW_SESSION")), "admin");

        assertFalse(resolved);
        verify(approvalSpi, never()).resolve(anyString(), anyList(), anyString(), anyString());
    }

    private static ToolApprovalVO approval(String shellScope) {
        ToolApprovalVO approval = new ToolApprovalVO();
        approval.setApprovalId("a-1");
        approval.setSessionId(1L);
        approval.setRunId(2L);
        approval.setStatus(ToolApprovalState.PENDING);
        approval.setToolCalls(List.of(
                new ApprovalToolCallDTO("todo", "builtin:todowrite", "builtin_3",
                        "Todo", null, "L1", null, "{}",
                        ToolApprovalScope.SESSION, false),
                new ApprovalToolCallDTO("shell", "local:shell", "local_shell",
                        "Shell", null, "L2", null, "{}",
                        ToolApprovalScope.from(shellScope), true)));
        return approval;
    }
}
