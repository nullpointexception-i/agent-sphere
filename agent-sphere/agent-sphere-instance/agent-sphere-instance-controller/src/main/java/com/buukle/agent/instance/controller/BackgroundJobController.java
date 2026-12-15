package com.buukle.agent.instance.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.service.support.SessionAccessGuard;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@WithTenant
@RestController
@RequestMapping(ApiPrefix.V1 + "/instance/sessions")
@RequiredArgsConstructor
public class BackgroundJobController extends BaseController {

    private final BackgroundJobSpi backgroundJobSpi;
    private final SessionAccessGuard sessionAccessGuard;

    @GetMapping("/{sessionId}/background-jobs")
    public ResponseEntity<?> list(@PathVariable Long sessionId) {
        sessionAccessGuard.requireReadable(sessionId);
        backgroundJobSpi.reconcileSession(sessionId);
        List<BackgroundJobVO> jobs = backgroundJobSpi.listRunningBySession(sessionId);
        return ok(jobs);
    }

    @GetMapping("/{sessionId}/background-jobs/{jobId}")
    public ResponseEntity<?> get(@PathVariable Long sessionId, @PathVariable String jobId) {
        sessionAccessGuard.requireReadable(sessionId);
        BackgroundJobVO job = backgroundJobSpi.getBySessionAndJobId(sessionId, jobId);
        if (job == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Background job not found");
        }
        return ok(job);
    }

    @PostMapping("/{sessionId}/background-jobs/{jobId}/stop")
    public ResponseEntity<?> stop(@PathVariable Long sessionId, @PathVariable String jobId) {
        sessionAccessGuard.requireWritable(sessionId);
        BackgroundJobVO current = backgroundJobSpi.getBySessionAndJobId(sessionId, jobId);
        if (current == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Background job not found");
        }
        return ok(backgroundJobSpi.cancel(jobId, AuthContext.getUsername()));
    }
}
