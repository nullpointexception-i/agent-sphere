package com.buukle.agent.runtime.kernel;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.runtime.kernel.runner.SessionRunner;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

/** Exit policy of the session coordinator: only a real wake may restart the loop. */
@ExtendWith(MockitoExtension.class)
class SessionRunCoordinatorTest {

    private static final Long SESSION_ID = 1830L;

    @Mock
    SessionInputManager inputManager;
    @Mock
    SessionRunner sessionRunner;
    @Mock
    RedissonClient redissonClient;

    SessionRunCoordinator coordinator;

    @BeforeEach
    void setUp() {
        coordinator = new SessionRunCoordinator(inputManager, sessionRunner, redissonClient,
                new AgentRuntimeProperties(), org.mockito.Mockito.mock(org.springframework.context.ApplicationEventPublisher.class));
    }

    @Test
    void restartsWhenAWakeIsPending() {
        when(sessionRunner.isSessionCancelled(SESSION_ID)).thenReturn(false);
        when(sessionRunner.hasPendingRun(SESSION_ID)).thenReturn(true);

        assertTrue(coordinator.shouldResumeAfterExit(SESSION_ID));
    }

    @Test
    void doesNotRestartForQueuedInputWithoutAWake() {
        // Background-result notifications are queued while a run is parked on wait; there is no
        // pending-run pointer, so restarting would create a run without a KernelContext.
        when(sessionRunner.isSessionCancelled(SESSION_ID)).thenReturn(false);
        when(sessionRunner.hasPendingRun(SESSION_ID)).thenReturn(false);

        assertFalse(coordinator.shouldResumeAfterExit(SESSION_ID));
    }

    @Test
    void doesNotRestartACancelledSession() {
        when(sessionRunner.isSessionCancelled(SESSION_ID)).thenReturn(true);

        assertFalse(coordinator.shouldResumeAfterExit(SESSION_ID));
    }
}
