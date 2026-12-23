package com.buukle.agent.device.controller;

import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCancelDTO;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.dtvo.vo.DeviceToolRunVO;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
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
@RequestMapping(ApiPrefix.V1 + "/device-tool-runs")
@WithTenant
@RequiredArgsConstructor
public class DeviceToolRunController extends BaseController {

    private static final String DEFAULT_PAGE = "1";
    private static final String DEFAULT_PAGE_SIZE = "20";

    private final DeviceToolRunService runService;
    private final LocalToolCatalogSpi catalogSpi;
    private final DeviceConnectionStreamService streamService;

    @RequirePermission(PermissionCodes.SUPER_AGENT_READ)
    @GetMapping
    public ResponseEntity<?> list(@RequestParam(required = false) Long sessionId,
                                  @RequestParam(required = false) Long connectionId) {
        return ok(toVOs(runService.list(sessionId, connectionId)));
    }

    @RequirePermission(PermissionCodes.SUPER_AGENT_READ)
    @GetMapping("/page")
    public ResponseEntity<PageResult<DeviceToolRunVO>> page(
            @RequestParam(required = false) Long sessionId,
            @RequestParam(required = false) Long connectionId,
            @RequestParam(defaultValue = DEFAULT_PAGE) int page,
            @RequestParam(defaultValue = DEFAULT_PAGE_SIZE) int size) {
        PageResult<AgentDeviceToolRun> result = runService.page(sessionId, connectionId, page, size);
        List<AgentDeviceToolRun> rows = result == null || result.getRecords() == null
                ? List.of() : result.getRecords();
        long total = result == null ? 0L : result.getTotal();
        long currentPage = result == null ? page : result.getPage();
        long pageSize = result == null ? size : result.getPageSize();
        return ok(PageResult.of(toVOs(rows), total, currentPage, pageSize));
    }

    @RequirePermission(PermissionCodes.SUPER_AGENT_UPDATE)
    @PostMapping("/{id}/cancel")
    public ResponseEntity<?> cancel(@PathVariable Long id) {
        AgentDeviceToolRun run = runService.get(id);
        if (run == null) {
            return ResponseEntity.notFound().build();
        }
        if (run.getConnectionId() != null) {
            LocalToolCancelDTO payload = new LocalToolCancelDTO();
            payload.setRunId(id);
            streamService.publish(run.getConnectionId(), new DeviceConnectionStreamEvent(
                    LocalToolConstants.EVENT_CANCEL, null, null, payload));
        }
        runService.cancel(id);
        return ok("cancelled");
    }

    private List<DeviceToolRunVO> toVOs(List<AgentDeviceToolRun> rows) {
        if (rows == null || rows.isEmpty()) {
            return List.of();
        }
        Map<Long, String> names = new HashMap<>();
        return rows.stream()
                .map(run -> toVO(run, toolName(run.getToolId(), names)))
                .toList();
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

    private static DeviceToolRunVO toVO(AgentDeviceToolRun run, String toolName) {
        DeviceToolRunVO vo = new DeviceToolRunVO();
        vo.setId(run.getId());
        vo.setConnectionId(run.getConnectionId());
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
