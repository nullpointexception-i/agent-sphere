package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ToolApprovalSource;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.notification.ApprovalChangedPort;
import com.buukle.agent.instance.domain.AgentToolApproval;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.repository.AgentToolApprovalMapper;
import com.buukle.agent.instance.spi.ApprovalNotificationPort;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ToolApprovalServiceImplTest {

    @Mock
    private AgentToolApprovalMapper mapper;
    @Mock
    private ObjectProvider<ApprovalNotificationPort> notificationPorts;
    @Mock
    private ObjectProvider<ApprovalChangedPort> changedPorts;
    @Mock
    private ApprovalChangedPort changedPort;
    @Mock
    private UserSpi userSpi;
    @Mock
    private SessionSpi sessionSpi;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @BeforeAll
    static void initTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(configuration, ""), AgentToolApproval.class);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
    }

    @Test
    void createPendingPublishesApprovalChange() {
        when(changedPorts.getIfAvailable()).thenReturn(changedPort);
        ToolApprovalServiceImpl service = service();
        AuthContext.setUserId(7L);

        service.createPending("a-1", 11L, 22L, List.of());

        verify(changedPort).publishApprovalChanged(7L, "a-1", "PENDING",
                ToolApprovalSource.CLOUD.name(), 11L, null, null);
    }

    @Test
    void resolveDesktopNotifiesActorAndOwner() {
        AuthContext.setUserId(7L);
        AgentToolApproval approved = new AgentToolApproval();
        approved.setApprovalId("dev-1");
        approved.setConnectionId(3L);
        approved.setStatus(ToolApprovalState.APPROVED);
        approved.setSource(ToolApprovalSource.DESKTOP.name());
        approved.setCreatedBy("alice");
        when(mapper.selectOne(any())).thenReturn(approved);
        when(mapper.update(any(AgentToolApproval.class), any())).thenReturn(1);
        when(changedPorts.getIfAvailable()).thenReturn(changedPort);
        when(userSpi.findUserIdByUsername("alice")).thenReturn(9L);
        ToolApprovalServiceImpl service = service();

        service.resolveDesktop("dev-1", 3L,
                List.of(new com.buukle.agent.common.approval.ApprovalDecisionDTO("call-1", "ALLOW_ONCE")),
                "APPROVED", "admin");

        verify(changedPort).publishApprovalChanged(7L, "dev-1", "APPROVED",
                ToolApprovalSource.DESKTOP.name(), null, null, null);
        verify(changedPort).publishApprovalChanged(9L, "dev-1", "APPROVED",
                ToolApprovalSource.DESKTOP.name(), null, null, null);
    }

    @Test
    void resolveWritesDecisionsThroughEntityAndReturnsTrue() {
        AgentToolApproval approved = new AgentToolApproval();
        approved.setApprovalId("a-1");
        approved.setStatus(ToolApprovalState.APPROVED);
        approved.setSource(ToolApprovalSource.CLOUD.name());
        when(mapper.update(any(AgentToolApproval.class), any())).thenReturn(1);
        when(mapper.selectOne(any())).thenReturn(approved);
        ToolApprovalServiceImpl service = service();

        boolean resolved = service.resolve("a-1",
                List.of(new ApprovalDecisionDTO("call-1", "ALLOW_ONCE")),
                ToolApprovalState.APPROVED, "admin");

        assertTrue(resolved);
        ArgumentCaptor<AgentToolApproval> patch = ArgumentCaptor.forClass(AgentToolApproval.class);
        verify(mapper).update(patch.capture(), any());
        assertEquals("call-1", patch.getValue().getDecisions().get(0).callId());
    }

    @Test
    void resolveReturnsFalseWhenRowIsNoLongerPending() {
        when(mapper.update(any(AgentToolApproval.class), any())).thenReturn(0);
        ToolApprovalServiceImpl service = service();

        assertFalse(service.resolve("a-1", List.of(), ToolApprovalState.APPROVED, "admin"));
    }

    private ToolApprovalServiceImpl service() {
        return new ToolApprovalServiceImpl(mapper, notificationPorts, changedPorts, userSpi,
                sessionSpi, eventPublisher);
    }
}

