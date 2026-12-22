package com.buukle.agent.superagent.service;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.superagent.dtvo.dto.ResolveApprovalDTO;
import com.buukle.agent.superagent.dtvo.vo.PendingApprovalVO;
import com.buukle.agent.superagent.repository.PendingApprovalRow;
import com.buukle.agent.superagent.repository.SuperAgentApprovalMapper;
import com.buukle.agent.superagent.service.impl.SuperAgentApprovalServiceImpl;
import com.buukle.agent.superagent.spi.RouterInputResumePort;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SuperAgentApprovalServiceImplTest {

    private static final Long USER_ID = 1L;
    private static final String USERNAME = "alice";

    @Mock
    SuperAgentApprovalMapper approvalMapper;
    @Mock
    ObjectProvider<RouterInputResumePort> resumePortProvider;
    @Mock
    RouterInputResumePort resumePort;
    @Mock
    ToolApprovalSpi toolApprovalSpi;

    SuperAgentApprovalServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new SuperAgentApprovalServiceImpl(
                approvalMapper, resumePortProvider, toolApprovalSpi);
        AuthContext.setUserId(USER_ID);
        AuthContext.setUsername(USERNAME);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
    }

    @Test
    void listPending_filtersBySessionAgentAndWorkItem() {
        PendingApprovalRow matching = row("ap1", "PENDING", USER_ID);
        matching.setSuperAgentId(7L);
        matching.setWorkItemId(9L);
        PendingApprovalRow otherSession = row("ap2", "PENDING", USER_ID);
        otherSession.setSessionId(12L);
        otherSession.setSuperAgentId(7L);
        otherSession.setWorkItemId(9L);
        PendingApprovalRow otherWorkItem = row("ap3", "PENDING", USER_ID);
        otherWorkItem.setSuperAgentId(7L);
        otherWorkItem.setWorkItemId(10L);
        when(approvalMapper.listPendingForOwner(USER_ID, USERNAME))
                .thenReturn(List.of(matching, otherSession, otherWorkItem));

        List<PendingApprovalVO> result = service.listPending(11L, 7L, 9L);

        assertEquals(1, result.size());
        assertEquals("ap1", result.get(0).getApprovalId());
    }

    @Test
    void listPending_mapsOwnerRows() {
        PendingApprovalRow row = row("ap1", "PENDING", USER_ID);
        row.setSessionType("WORKER");
        row.setAgentName("Finance");
        when(approvalMapper.listPendingForOwner(USER_ID, USERNAME)).thenReturn(List.of(row));

        List<PendingApprovalVO> result = service.listPending();

        assertEquals(1, result.size());
        assertEquals("ap1", result.get(0).getApprovalId());
        assertEquals("WORKER", result.get(0).getSessionType());
        assertEquals("Finance", result.get(0).getAgentName());
    }

    @Test
    void resolve_rejectsAnotherOwnersApproval() {
        when(approvalMapper.findByApprovalId("ap1")).thenReturn(row("ap1", "PENDING", 2L));

        BizException error = assertThrows(BizException.class,
                () -> service.resolve("ap1", dto()));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(resumePort, never()).resolveApproval(
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyLong(),
                anyString(), anyList(), anyString());
    }

    @Test
    void resolve_passesRealApproverAndDecisions() {
        when(approvalMapper.findByApprovalId("ap1")).thenReturn(row("ap1", "PENDING", USER_ID));
        when(resumePortProvider.getIfAvailable()).thenReturn(resumePort);

        service.resolve("ap1", dto());

        verify(resumePort).resolveApproval(
                eq(11L), eq(22L), eq("ap1"),
                org.mockito.ArgumentMatchers.argThat(list -> list != null
                        && !list.isEmpty()
                        && "c1".equals(list.get(0).callId())),
                eq(USERNAME));
    }

    @Test
    void resolve_desktopApprovalUsesDesktopDecisionPath() {
        PendingApprovalRow row = row("ap1", "PENDING", USER_ID);
        row.setSource("DESKTOP");
        row.setConnectionId(33L);
        when(approvalMapper.findByApprovalId("ap1")).thenReturn(row);
        when(toolApprovalSpi.resolveDesktop(
                eq("ap1"), eq(33L), anyList(), eq("APPROVED"), eq(USERNAME)))
                .thenReturn(new ToolApprovalVO());

        service.resolve("ap1", dto());

        verify(toolApprovalSpi).resolveDesktop(
                eq("ap1"), eq(33L), anyList(), eq("APPROVED"), eq(USERNAME));
        verify(resumePort, never()).resolveApproval(
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyLong(),
                anyString(), anyList(), anyString());
    }

    @Test
    void resolve_isIdempotentWhenAlreadyClosed() {
        when(approvalMapper.findByApprovalId("ap1")).thenReturn(row("ap1", "APPROVED", USER_ID));

        service.resolve("ap1", dto());

        verify(resumePort, never()).resolveApproval(
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyLong(),
                anyString(), anyList(), anyString());
    }

    private static PendingApprovalRow row(String approvalId, String status, Long ownerUserId) {
        PendingApprovalRow row = new PendingApprovalRow();
        row.setApprovalId(approvalId);
        row.setSessionId(11L);
        row.setRunId(22L);
        row.setStatus(status);
        row.setOwnerUserId(ownerUserId);
        row.setCreatedAt(LocalDateTime.now());
        return row;
    }

    private static ResolveApprovalDTO dto() {
        ResolveApprovalDTO dto = new ResolveApprovalDTO();
        dto.setDecisions(List.of(
                new com.buukle.agent.common.approval.ApprovalDecisionDTO("c1", "ALLOW_ONCE")));
        return dto;
    }
}
