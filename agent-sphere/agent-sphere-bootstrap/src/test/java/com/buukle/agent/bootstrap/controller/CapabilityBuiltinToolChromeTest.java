package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.chrome.CapabilityBuiltinToolChrome;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.dto.ChromeExecuteContext;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo.ChromeResultVO;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo.ChromeRunningResultVO;
import com.buukle.agent.common.chrome.ChromeCallbackDTO;
import com.buukle.agent.common.chrome.ChromeCommandDTO;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CapabilityBuiltinToolChromeTest {

    private CapabilityBuiltinToolChrome tool;
    private ApplicationEventPublisher publisher;
    private BackgroundJobSpi backgroundJobSpi;

    @BeforeEach
    void setUp() {
        tool = new CapabilityBuiltinToolChrome();
        publisher = mock(ApplicationEventPublisher.class);
        backgroundJobSpi = mock(BackgroundJobSpi.class);
        ReflectionTestUtils.setField(tool, "eventPublisher", publisher);
        ReflectionTestUtils.setField(tool, "backgroundJobSpi", backgroundJobSpi);
        when(backgroundJobSpi.start(any())).thenAnswer(inv -> {
            BackgroundJobStartCommand cmd = inv.getArgument(0);
            BackgroundJobVO vo = new BackgroundJobVO();
            vo.setJobId(cmd.getJobId());
            vo.setStatus("RUNNING");
            return vo;
        });
    }

    private ChromeExecuteContext exec(String action, String selector) {
        ChromeExecuteContext cec = new ChromeExecuteContext();
        cec.setSessionId(1L);
        cec.setRunId(2L);
        cec.setCallId("call-1");
        cec.setAction(action);
        cec.setSelector(selector);
        return cec;
    }

    private ChromeExecuteContext execJs(String code) {
        ChromeExecuteContext cec = exec("executeJS", null);
        cec.setCode(code);
        return cec;
    }

    @Test
    void executeJs_navigationWrites_blockedWithoutDispatch() {
        String[] codes = {
                "location.href='https://host.example/x'",
                "history.back()",
                "window.open('https://host.example/x')",
                "document.forms[0].submit()",
        };
        for (String code : codes) {
            ChromeResultVO vo = (ChromeResultVO) tool.execute(execJs(code));
            assertFalse(vo.isSuccess());
            assertEquals("js_navigation_blocked", vo.getErrorCategory());
        }
        verify(publisher, never()).publishEvent(any(ChromeCommandDTO.class));
        verify(backgroundJobSpi, never()).start(any());
    }

    @Test
    void validCommand_startsBackgroundJobAndPublishesCommand() {
        Object result = tool.execute(exec("click", "#submit"));
        assertTrue(result instanceof ChromeRunningResultVO);
        ChromeRunningResultVO running = (ChromeRunningResultVO) result;
        assertEquals("running", running.getStatus());

        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertEquals(running.getJobId(), start.getValue().getJobId());
        assertEquals("CHROME", start.getValue().getChannel());
        assertEquals(running.getJobId(), start.getValue().getJobId());
        assertEquals("call-1", start.getValue().getCallId());
        verify(publisher).publishEvent(any(ChromeCommandDTO.class));
    }

    @Test
    void frameIdGreaterThanZero_rejectedWithoutPublish() {
        ChromeExecuteContext cec = exec("click", ".item");
        cec.setFrameId(2);
        ChromeResultVO vo = (ChromeResultVO) tool.execute(cec);
        assertFalse(vo.isSuccess());
        assertTrue(vo.getErrorMessage().contains("frameId"));
        verify(publisher, never()).publishEvent(any(ChromeCommandDTO.class));
        verify(backgroundJobSpi, never()).start(any());
    }

    @Test
    void renderCallbackResult_returnsChromeResultJson() {
        ChromeCallbackDTO ok = ChromeCallbackDTO.ok("cmd", "done");
        ok.setMethod("debugger");
        String json = tool.renderCallbackResult(ok, null);
        assertTrue(json.contains("\"success\":true"));
        assertTrue(json.contains("\"done\""));
    }
}
