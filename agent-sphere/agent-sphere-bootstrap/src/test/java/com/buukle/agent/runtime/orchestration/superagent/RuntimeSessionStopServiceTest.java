package com.buukle.agent.runtime.orchestration.superagent;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RuntimeSessionStopServiceTest {

    @Mock
    SessionSpi sessionSpi;
    @Mock
    ChatRuntimeService chatRuntimeService;
    @Mock
    com.buukle.agent.instance.spi.UserSpi userSpi;

    @AfterEach
    void tearDown() {
        AuthContext.clear();
    }

    @Test
    void stopSessionRunsStopUnderInternalSystemContext() {
        SessionVO session = new SessionVO();
        session.setId(5L);
        session.setTenantId(9L);
        session.setCreatedBy("victor");
        when(sessionSpi.getSessionShared(5L)).thenReturn(session);
        doAnswer(invocation -> {
            assertTrue(AuthContext.isSuperAdmin());
            assertTrue(AuthContext.getUsername() != null);
            return null;
        }).when(chatRuntimeService).stopSession(5L);

        new RuntimeSessionStopService(sessionSpi, chatRuntimeService, userSpi).stopSession(5L);

        verify(chatRuntimeService).stopSession(5L);
        assertFalse(AuthContext.isSuperAdmin());
    }

    @Test
    void stopSessionIgnoresNullAndMissingSession() {
        RuntimeSessionStopService service = new RuntimeSessionStopService(sessionSpi, chatRuntimeService, userSpi);

        service.stopSession(null);
        when(sessionSpi.getSessionShared(6L)).thenReturn(null);
        service.stopSession(6L);

        verify(chatRuntimeService, never()).stopSession(6L);
    }
}
