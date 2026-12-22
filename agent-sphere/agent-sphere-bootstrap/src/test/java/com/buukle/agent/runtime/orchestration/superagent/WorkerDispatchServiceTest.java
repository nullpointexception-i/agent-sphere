package com.buukle.agent.runtime.orchestration.superagent;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.SessionSurface;
import com.buukle.agent.common.context.SessionSurfaceHolder;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.superagent.spi.DispatchResult;
import com.buukle.agent.superagent.spi.WorkerBindingPort;
import com.buukle.agent.superagent.spi.WorkerDispatchCommand;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkerDispatchServiceTest {

    private static final Long WORK_ITEM_ID = 31L;
    private static final Long AGENT_ID = 7L;
    private static final Long THREAD_ID = 11L;
    private static final Long WORKER_INSTANCE_ID = 41L;
    private static final Long SESSION_ID = 51L;
    private static final Long RUN_ID = 61L;
    private static final Long TENANT_ID = 2L;
    private static final Long OWNER_ID = 9L;
    private static final String OWNER_USERNAME = "elvin";

    @Mock
    private InstanceSpi instanceSpi;
    @Mock
    private SessionSpi sessionSpi;
    @Mock
    private UserSpi userSpi;
    @Mock
    private ChatRuntimeService chatRuntimeService;
    @Mock
    private ObjectProvider<WorkerBindingPort> bindingPortProvider;
    @Mock
    private WorkerBindingPort bindingPort;

    private WorkerDispatchService service;

    @BeforeEach
    void setUp() {
        service = new WorkerDispatchService(instanceSpi, sessionSpi, userSpi,
                chatRuntimeService, bindingPortProvider);
        AuthContext.setUsername("caller");
        AuthContext.setUserId(100L);
        AuthContext.setSuperAdmin(false);
        TenantContext.set(9L);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
        SessionSurfaceHolder.clear();
    }

    @Test
    void dispatch_establishesOwnerContextBeforePersonalInstanceLookup() {
        when(instanceSpi.getInstance(WORKER_INSTANCE_ID)).thenAnswer(invocation -> {
            assertEquals(OWNER_USERNAME, AuthContext.getUsername());
            assertEquals(OWNER_ID, AuthContext.getUserId());
            assertEquals(TENANT_ID, TenantContext.get());
            assertEquals(TENANT_ID, TenantScopeHolder.currentTenantId());
            assertEquals(SessionSurface.INTERNAL, SessionSurfaceHolder.current());
            return new InstanceVO();
        });
        SessionVO session = new SessionVO();
        session.setId(SESSION_ID);
        when(sessionSpi.createSession(any(CreateSessionDTO.class))).thenReturn(session);
        ChatMessageResponseVO response = new ChatMessageResponseVO();
        response.setRunId(RUN_ID);
        when(chatRuntimeService.chat(eq(SESSION_ID), any())).thenReturn(response);
        when(bindingPortProvider.getIfAvailable()).thenReturn(bindingPort);

        DispatchResult result = service.dispatch(command(OWNER_USERNAME));

        assertTrue(result.accepted());
        assertEquals(SESSION_ID, result.workerSessionId());
        assertEquals(RUN_ID, result.runId());
        ArgumentCaptor<CreateSessionDTO> sessionCaptor =
                ArgumentCaptor.forClass(CreateSessionDTO.class);
        verify(sessionSpi).createSession(sessionCaptor.capture());
        assertEquals(OWNER_USERNAME, sessionCaptor.getValue().getCreatedBy());
        assertEquals(SessionType.WORKER, sessionCaptor.getValue().getSessionType());
        assertEquals(WORKER_INSTANCE_ID, sessionCaptor.getValue().getAgentInstanceId());
        verify(bindingPort).bind(WORK_ITEM_ID, SESSION_ID);
        verify(sessionSpi).bindWorkItem(SESSION_ID, WORK_ITEM_ID);
        assertEquals("caller", AuthContext.getUsername());
        assertEquals(9L, TenantContext.get());
    }

    @Test
    void dispatch_resolvesOwnerUsernameFromIdentityWhenCommandOmitsIt() {
        UserIdentityVO identity = new UserIdentityVO();
        identity.setUsername(OWNER_USERNAME);
        when(userSpi.identity(OWNER_ID)).thenReturn(identity);
        when(instanceSpi.getInstance(WORKER_INSTANCE_ID)).thenReturn(new InstanceVO());
        SessionVO session = new SessionVO();
        session.setId(SESSION_ID);
        when(sessionSpi.createSession(any(CreateSessionDTO.class))).thenReturn(session);
        when(chatRuntimeService.chat(eq(SESSION_ID), any()))
                .thenReturn(new ChatMessageResponseVO());

        DispatchResult result = service.dispatch(command(null));

        assertTrue(result.accepted());
        ArgumentCaptor<CreateSessionDTO> sessionCaptor =
                ArgumentCaptor.forClass(CreateSessionDTO.class);
        verify(sessionSpi).createSession(sessionCaptor.capture());
        assertEquals(OWNER_USERNAME, sessionCaptor.getValue().getCreatedBy());
        assertEquals("caller", AuthContext.getUsername());
    }

    @Test
    void dispatch_rejectsWhenOwnerCannotBeResolvedWithoutCreatingSession() {
        DispatchResult result = service.dispatch(command(null));

        assertFalse(result.accepted());
        assertEquals("worker owner username is missing", result.message());
        verify(instanceSpi, never()).getInstance(any());
        verify(sessionSpi, never()).createSession(any());
    }

    private static WorkerDispatchCommand command(String ownerUsername) {
        return new WorkerDispatchCommand(
                WORK_ITEM_ID,
                AGENT_ID,
                THREAD_ID,
                WORKER_INSTANCE_ID,
                "open example.com and capture a screenshot",
                "WRITE",
                100,
                OWNER_ID,
                TENANT_ID,
                ownerUsername);
    }
}
