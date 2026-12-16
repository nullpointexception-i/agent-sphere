package com.buukle.agent.runtime.orchestration.controller;

import com.buukle.agent.common.chrome.BrowserExecutorSource;
import com.buukle.agent.common.chrome.ChromeCallbackDTO;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.infrastructure.eventbus.RedisEventBus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.orchestration.service.SseRuntimeService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Desktop connection-token authenticated embedded browser stream and callback endpoints. */
@Slf4j
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me/browser")
@RequiredArgsConstructor
public class DeviceBrowserController extends BaseController {

    private final SseRuntimeService sseRuntimeService;
    private final RedisEventBus eventBus;
    private final BackgroundJobSpi backgroundJobSpi;
    private final SessionSpi sessionSpi;

    @GetMapping("/stream")
    public SseEmitter stream(HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");
        return sseRuntimeService.streamDesktopBrowser(
                request.getHeader(SseRuntimeController.HEADER_DEVICE_ID),
                decodeHeader(request.getHeader(SseRuntimeController.HEADER_DEVICE_NAME)),
                request.getHeader(SseRuntimeController.HEADER_EXTENSION_VERSION));
    }

    @PostMapping("/callback")
    public ResponseEntity<?> callback(@RequestBody ChromeCallbackDTO body) {
        if (body == null || body.getCommandId() == null || body.getCommandId().isBlank()) {
            return ok("ignored");
        }
        BackgroundJobVO job = backgroundJobSpi.get(body.getCommandId());
        if (job == null) {
            return ok("ignored");
        }
        SessionVO session = job.getSessionId() == null ? null : sessionSpi.getSession(job.getSessionId());
        if (session == null || (!AuthContext.isSuperAdmin()
                && !AuthContext.getUsername().equals(session.getCreatedBy()))) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        // The job is the source of truth for run/tool-call attribution; ignore client-supplied ids.
        if (job.getRunId() != null) {
            body.setRunId(job.getRunId());
        }
        if (job.getCallId() != null) {
            body.setCallId(job.getCallId());
        }
        body.setSource(BrowserExecutorSource.DESKTOP_EMBEDDED);
        if (body.getDeviceName() == null || body.getDeviceName().isBlank()) {
            body.setDeviceName(session != null ? session.getCreatedBy() + " · Desktop Browser" : "Desktop Browser");
        }
        eventBus.publish(DistributedRuntimeConstants.TOPIC_CHROME_CALLBACK, body);
        if (!body.isSuccess()) {
            log.warn("Desktop browser operation failed: commandId={} error={}", body.getCommandId(), body.getError());
        }
        return ok("ok");
    }

    private static String decodeHeader(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return java.net.URLDecoder.decode(value, java.nio.charset.StandardCharsets.UTF_8);
        } catch (Exception e) {
            return value;
        }
    }
}
