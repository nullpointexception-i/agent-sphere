package com.buukle.agent.superagent.controller;

import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.localtool.LocalToolCancelDTO;
import com.buukle.agent.common.localtool.LocalToolCatalogSpi;
import com.buukle.agent.common.localtool.LocalToolConstants;
import com.buukle.agent.common.localtool.LocalToolVO;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.superagent.domain.AgentLocalToolRun;
import com.buukle.agent.superagent.dtvo.vo.LocalToolRunVO;
import com.buukle.agent.superagent.service.LocalRuntimeStreamService;
import com.buukle.agent.superagent.service.LocalToolRunService;
import com.buukle.agent.superagent.service.event.LocalRuntimeStreamEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Console view of local tool execution records; videos stay on the desktop. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/local-tool-runs")
@WithTenant
@RequiredArgsConstructor
public class LocalToolRunController extends BaseController {

    private final LocalToolRunService runService;
    private final LocalToolCatalogSpi catalogSpi;
    private final LocalRuntimeStreamService streamService;

    @RequirePermission(PermissionCodes.SUPER_AGENT_READ)
    @GetMapping
    public ResponseEntity<?> list(@RequestParam(required = false) Long sessionId,
                                  @RequestParam(required = false) Long runtimeId) {
        List<AgentLocalToolRun> rows = runService.list(sessionId, runtimeId);
        Map<Long, String> names = new HashMap<>();
        List<LocalToolRunVO> runs = rows.stream()
                .map(run -> toVO(run, toolName(run.getToolId(), names)))
                .toList();
        return ok(runs);
    }

    @RequirePermission(PermissionCodes.SUPER_AGENT_UPDATE)
    @PostMapping("/{id}/cancel")
    public ResponseEntity<?> cancel(@PathVariable Long id) {
        AgentLocalToolRun run = runService.get(id);
        if (run == null) {
            return ResponseEntity.notFound().build();
        }
        if (run.getRuntimeId() != null) {
            LocalToolCancelDTO payload = new LocalToolCancelDTO();
            payload.setRunId(id);
            streamService.publish(run.getRuntimeId(), new LocalRuntimeStreamEvent(
                    LocalToolConstants.EVENT_CANCEL, null, null, payload));
        }
        runService.cancel(id);
        return ok("cancelled");
    }

    private String toolName(Long toolId, Map<Long, String> cache) {
        if (toolId == null) {
            return null;
        }
        if (cache.containsKey(toolId)) {
            return cache.get(toolId);
        }
        LocalToolVO tool = catalogSpi.getTool(toolId);
        String name = tool == null ? null : tool.getName();
        cache.put(toolId, name);
        return name;
    }

    private static LocalToolRunVO toVO(AgentLocalToolRun run, String toolName) {
        LocalToolRunVO vo = new LocalToolRunVO();
        vo.setId(run.getId());
        vo.setRuntimeId(run.getRuntimeId());
        vo.setToolId(run.getToolId());
        vo.setToolName(toolName);
        vo.setSessionId(run.getSessionId());
        vo.setRunId(run.getRunId());
        vo.setCallId(run.getCallId());
        vo.setStatus(run.getStatus());
        vo.setSummary(run.getSummary());
        vo.setErrorCode(run.getErrorCode());
        vo.setErrorMessage(run.getErrorMessage());
        vo.setJobId(run.getJobId());
        vo.setProgress(run.getProgress());
        vo.setStartedAt(run.getStartedAt());
        vo.setFinishedAt(run.getFinishedAt());
        vo.setCreatedAt(run.getCreatedAt());
        return vo;
    }
}
