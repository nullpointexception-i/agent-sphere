package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.chrome.CapabilityBuiltinToolChrome;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.dto.ChromeExecuteContext;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo.ChromeResultVO;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo.ChromeRunningResultVO;
import com.buukle.agent.common.chrome.ChromeCallbackDTO;
import com.buukle.agent.common.chrome.ChromeCommandDTO;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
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
        BackgroundJobVO settled = new BackgroundJobVO();
        settled.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        settled.setResultJson("{\"success\":true,\"data\":{\"url\":\"https://example.com/\"}}");
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Terminal(settled));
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
    void validCommand_startsSyncJobWaitsAndReturnsChromeResult() {
        Object result = tool.execute(exec("click", "#submit"));
        ChromeResultVO vo = assertInstanceOf(ChromeResultVO.class, result);
        assertTrue(vo.isSuccess());

        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertEquals("CHROME", start.getValue().getChannel());
        assertEquals("call-1", start.getValue().getCallId());
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_SYNC, start.getValue().getDeliveryMode());
        verify(publisher).publishEvent(any(ChromeCommandDTO.class));
        verify(backgroundJobSpi).awaitSyncOutcome(eq(start.getValue().getJobId()), anyLong());
    }

    @Test
    void detachedJobReturnsRunningReceiptWithoutCancel() {
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Detached(null));

        Object result = tool.execute(exec("click", "#submit"));

        ChromeRunningResultVO running = assertInstanceOf(ChromeRunningResultVO.class, result);
        assertEquals(BackgroundJobConstants.STATUS_RUNNING, running.getStatus());
        assertEquals(BackgroundJobConstants.DETACHED_RECEIPT_MESSAGE, running.getMessage());
        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertEquals(start.getValue().getJobId(), running.getJobId());
        verify(backgroundJobSpi, never()).cancel(anyString(), anyString());
    }

    @Test
    void syncWaitTimeoutReturnsTimeoutErrorWithoutCancel() {
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.TimedOut(null));

        Object result = tool.execute(exec("click", "#submit"));

        ChromeResultVO vo = assertInstanceOf(ChromeResultVO.class, result);
        assertFalse(vo.isSuccess());
        assertEquals("timeout", vo.getErrorCategory());
        verify(backgroundJobSpi, never()).cancel(anyString(), anyString());
    }

    @Test
    void syncSettledFailureAndCancelledMapToErrorCategories() {
        BackgroundJobVO failed = new BackgroundJobVO();
        failed.setStatus(BackgroundJobStatus.FAILED.name());
        failed.setErrorMessage("boom");
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Terminal(failed));
        ChromeResultVO failure = assertInstanceOf(ChromeResultVO.class, tool.execute(exec("click", "#submit")));
        assertFalse(failure.isSuccess());
        assertEquals("boom", failure.getErrorMessage());
        assertEquals("unknown", failure.getErrorCategory());

        BackgroundJobVO cancelled = new BackgroundJobVO();
        cancelled.setStatus(BackgroundJobStatus.CANCELLED.name());
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Terminal(cancelled));
        ChromeResultVO stopped = assertInstanceOf(ChromeResultVO.class, tool.execute(exec("click", "#submit")));
        assertFalse(stopped.isSuccess());
        assertEquals("cancelled", stopped.getErrorCategory());

        BackgroundJobVO timedOut = new BackgroundJobVO();
        timedOut.setStatus(BackgroundJobStatus.TIMED_OUT.name());
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Terminal(timedOut));
        ChromeResultVO timeout = assertInstanceOf(ChromeResultVO.class, tool.execute(exec("click", "#submit")));
        assertFalse(timeout.isSuccess());
        assertEquals("timeout", timeout.getErrorCategory());
    }

    @Test
    void syncSettledSuccessWithoutResultReturnsOk() {
        BackgroundJobVO succeeded = new BackgroundJobVO();
        succeeded.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Terminal(succeeded));
        ChromeResultVO ok = assertInstanceOf(ChromeResultVO.class, tool.execute(exec("click", "#submit")));
        assertTrue(ok.isSuccess());
    }

    @Test
    void dispatchFailureReturnsFailedResult() {
        org.mockito.Mockito.doThrow(new IllegalStateException("dispatch down"))
                .when(backgroundJobSpi).start(any());
        ChromeResultVO vo = assertInstanceOf(ChromeResultVO.class, tool.execute(exec("click", "#submit")));
        assertFalse(vo.isSuccess());
        assertTrue(vo.getErrorMessage().contains("dispatch down"));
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
