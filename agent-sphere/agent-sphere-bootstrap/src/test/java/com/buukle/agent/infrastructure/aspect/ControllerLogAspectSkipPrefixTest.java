package com.buukle.agent.infrastructure.aspect;

import com.buukle.agent.bootstrap.support.TestMaps;
import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.reflect.MethodSignature;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

/**
 * File-level retention guard for the open completions endpoint: requests matching a skip prefix
 * must pass through without ANY controller log line (params, result, or the ERROR line), while
 * other endpoints keep the existing full/truncated logging.
 */
class ControllerLogAspectSkipPrefixTest {

    private static final String SKIP_PREFIX = "/api/v1/api/completions";
    private static final String PARAM_MARKER = "SENTINEL-PARAM";
    private static final String RESULT_MARKER = "SENTINEL-RESULT";

    static class FixtureController {
        @PostMapping("/x")
        public Object execute(Object req) {
            return null;
        }
    }

    private ControllerLogAspect aspect;
    private Logger logger;
    private ListAppender<ILoggingEvent> appender;
    private ProceedingJoinPoint pjp;
    private Object result;

    @BeforeEach
    void setUp() throws Throwable {
        aspect = new ControllerLogAspect();
        ReflectionTestUtils.setField(aspect, "maxParamLength", 200);
        ReflectionTestUtils.setField(aspect, "maxResultLength", 300);
        ReflectionTestUtils.setField(aspect, "fullPrefixes", "/api/v1/api");
        ReflectionTestUtils.setField(aspect, "slowMs", 2000L);
        ReflectionTestUtils.setField(aspect, "skipPrefixes", SKIP_PREFIX);

        logger = (Logger) LoggerFactory.getLogger(ControllerLogAspect.class);
        logger.setLevel(Level.DEBUG);
        appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        result = TestMaps.map("content", RESULT_MARKER);
        MethodSignature sig = mock(MethodSignature.class);
        given(sig.getDeclaringType()).willReturn(FixtureController.class);
        given(sig.getName()).willReturn("execute");
        given(sig.getMethod()).willReturn(FixtureController.class.getMethod("execute", Object.class));
        given(sig.getParameterNames()).willReturn(new String[]{"req"});
        pjp = mock(ProceedingJoinPoint.class);
        given(pjp.getSignature()).willReturn(sig);
        given(pjp.getArgs()).willReturn(new Object[]{TestMaps.map("input", PARAM_MARKER)});
        given(pjp.proceed()).willReturn(result);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(appender);
        RequestContextHolder.resetRequestAttributes();
    }

    private void requestUri(String uri) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI(uri);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    private String loggedText() {
        StringBuilder sb = new StringBuilder();
        for (ILoggingEvent e : appender.list) {
            sb.append(e.getFormattedMessage()).append('\n');
        }
        return sb.toString();
    }

    @Test
    void skipPrefix_proceedsWithoutAnyLogLine() throws Throwable {
        requestUri(SKIP_PREFIX);

        Object returned = aspect.logController(pjp);

        assertSame(result, returned);
        verify(pjp).proceed();
        assertTrue(appender.list.isEmpty(), "skip-prefix endpoint must not log anything:\n" + loggedText());
    }

    @Test
    void skipPrefix_exceptionPath_logsNothing() throws Throwable {
        requestUri(SKIP_PREFIX);
        given(pjp.proceed()).willThrow(new RuntimeException("boom " + PARAM_MARKER));

        assertThrows(RuntimeException.class, () -> aspect.logController(pjp));

        assertTrue(appender.list.isEmpty(), "skip-prefix ERROR line must not be logged:\n" + loggedText());
    }

    @Test
    void otherEndpoint_keepsFullLogging() throws Throwable {
        requestUri("/api/v1/api/other");

        aspect.logController(pjp);

        String logs = loggedText();
        assertTrue(logs.contains(PARAM_MARKER), "non-skip endpoint must keep param logging:\n" + logs);
        assertTrue(logs.contains(RESULT_MARKER), "non-skip endpoint must keep result logging:\n" + logs);
    }
}