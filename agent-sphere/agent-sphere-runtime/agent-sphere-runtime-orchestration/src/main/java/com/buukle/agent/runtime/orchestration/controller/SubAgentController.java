package com.buukle.agent.runtime.orchestration.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.vo.AgentSubAgentRunVO;
import com.buukle.agent.instance.service.support.SessionAccessGuard;
import com.buukle.agent.instance.spi.AgentSubAgentRunSpi;
import com.buukle.agent.runtime.kernel.runner.sub.SubAgentCoordinator;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Session-scoped inspection and manual stop for background sub-agent runs. */
@WithTenant
@RestController
@RequestMapping(ApiPrefix.V1 + "/instance/sessions")
@RequiredArgsConstructor
public class SubAgentController extends BaseController {

    private final AgentSubAgentRunSpi subAgentRunSpi;
    private final SubAgentCoordinator subAgentCoordinator;
    private final SessionAccessGuard sessionAccessGuard;

    @GetMapping("/{sessionId}/subagents")
    public ResponseEntity<?> list(@PathVariable Long sessionId,
                                  @RequestParam(required = false, defaultValue = "false") boolean running) {
        sessionAccessGuard.requireReadable(sessionId);
        List<AgentSubAgentRunVO> runs = running
                ? subAgentRunSpi.listRunningBySession(sessionId)
                : subAgentRunSpi.listBySession(sessionId);
        return ok(runs);
    }

    @GetMapping("/{sessionId}/subagents/{subAgentRunId}")
    public ResponseEntity<?> get(@PathVariable Long sessionId, @PathVariable Long subAgentRunId) {
        sessionAccessGuard.requireReadable(sessionId);
        AgentSubAgentRunVO run = subAgentRunSpi.getById(subAgentRunId);
        if (run == null || !sessionId.equals(run.getSessionId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Sub-agent run not found");
        }
        return ok(run);
    }

    @GetMapping("/{sessionId}/subagents/{subAgentRunId}/messages")
    public ResponseEntity<?> messages(@PathVariable Long sessionId, @PathVariable Long subAgentRunId) {
        sessionAccessGuard.requireReadable(sessionId);
        AgentSubAgentRunVO run = subAgentRunSpi.getById(subAgentRunId);
        if (run == null || !sessionId.equals(run.getSessionId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Sub-agent run not found");
        }
        return ok(subAgentRunSpi.listMessages(subAgentRunId));
    }

    @PostMapping("/{sessionId}/subagents/{subAgentRunId}/stop")
    public ResponseEntity<?> stop(@PathVariable Long sessionId, @PathVariable Long subAgentRunId) {
        sessionAccessGuard.requireWritable(sessionId);
        boolean cancelled = subAgentCoordinator.cancelRun(sessionId, subAgentRunId);
        return ok(new StopResultVO(subAgentRunId, cancelled));
    }

    @PostMapping("/{sessionId}/subagents/groups/{groupId}/stop")
    public ResponseEntity<?> stopGroup(@PathVariable Long sessionId, @PathVariable String groupId) {
        sessionAccessGuard.requireWritable(sessionId);
        int cancelled = subAgentCoordinator.cancelGroup(sessionId, groupId);
        return ok(new GroupStopResultVO(groupId, cancelled));
    }

    public record StopResultVO(Long subAgentRunId, boolean cancelled) {
    }

    public record GroupStopResultVO(String groupId, int cancelled) {
    }
}
