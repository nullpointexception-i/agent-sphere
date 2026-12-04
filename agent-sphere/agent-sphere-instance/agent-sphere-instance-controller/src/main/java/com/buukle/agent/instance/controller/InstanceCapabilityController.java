package com.buukle.agent.instance.controller;



import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.capability.builtin.dtvo.vo.BuiltinToolVO;
import com.buukle.agent.capability.builtin.spi.CapabilityBuiltinSpi;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.spi.CapabilityCliSpi;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.capability.mcp.spi.McpHubSpi;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;
import com.buukle.agent.capability.skill.spi.CapabilitySkillSpi;
import com.buukle.agent.capability.skill.spi.SkillHubSpi;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.dto.BatchCreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.vo.CapabilityFullVO;
import com.buukle.agent.instance.dtvo.vo.CapabilityVO;
import com.buukle.agent.instance.service.InstanceCapabilityService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@RestController
@RequestMapping(ApiPrefix.V1 + "/instance/instance-capabilities")
@RequiredArgsConstructor
@WithTenant
public class InstanceCapabilityController extends BaseController {
    private final InstanceCapabilityService instanceCapabilityService;
    private final CapabilityMcpSpi capabilityMcpSpi;
    private final McpHubSpi mcpHubSpi;
    private final CapabilitySkillSpi capabilitySkillSpi;
    private final SkillHubSpi skillHubSpi;
    private final CapabilityCliSpi capabilityCliSpi;
    private final CapabilityBuiltinSpi capabilityBuiltinSpi;
    private final LocalToolCatalogSpi localToolCatalogSpi;

    @GetMapping
    public ResponseEntity<?> list(@RequestParam Long instanceId) {
        return ok(instanceCapabilityService.getCapabilitiesByInstance(instanceId));
    }

    @RequirePermission(PermissionCodes.INSTANCE_CAPABILITY_BIND)
    @PostMapping
    public ResponseEntity<?> create(@Valid @RequestBody CreateInstanceCapabilityDTO dto) {
        return created(instanceCapabilityService.createCapability(dto));
    }

    @RequirePermission(PermissionCodes.INSTANCE_CAPABILITY_BIND)
    @PostMapping("/batch")
    public ResponseEntity<?> batchCreate(@Valid @RequestBody BatchCreateInstanceCapabilityDTO dto) {
        return created(instanceCapabilityService.batchCreateCapabilities(dto));
    }

    @RequirePermission(PermissionCodes.INSTANCE_CAPABILITY_UNBIND)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        instanceCapabilityService.deleteCapability(id);
        return ok();
    }

    @GetMapping("/full")
    public ResponseEntity<?> listFull(@RequestParam Long instanceId) {
        List<CapabilityVO> caps = instanceCapabilityService.getCapabilitiesByInstance(instanceId);
        List<Long> mcpIds = new ArrayList<>();
        List<Long> mcpHubIds = new ArrayList<>();
        List<Long> skillIds = new ArrayList<>();
        List<Long> hubIds = new ArrayList<>();
        List<Long> cliIds = new ArrayList<>();
        for (CapabilityVO c : caps) {
            switch (c.getCapabilityType()) {
                case "mcp" -> mcpIds.add(c.getCapabilityId());
                case "mcp_hub" -> mcpHubIds.add(c.getCapabilityId());
                case "skill" -> skillIds.add(c.getCapabilityId());
                case "skill_hub" -> hubIds.add(c.getCapabilityId());
                case "cli" -> cliIds.add(c.getCapabilityId());
            }
        }
        Map<Long, McpVO> mcpById = capabilityMcpSpi.listMcpsByIds(mcpIds).stream()
                .collect(Collectors.toMap(McpVO::getId, Function.identity()));
        Map<Long, String> mcpNames = mcpById.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().getName()));
        Map<Long, McpVO> mcpHubById = mcpHubSpi.listHubMcpsByIds(mcpHubIds).stream()
                .collect(Collectors.toMap(McpVO::getId, Function.identity()));
        Map<Long, String> mcpHubNames = mcpHubById.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().getName()));
        Map<Long, SkillVO> skillById = capabilitySkillSpi.listSkillsByIds(skillIds).stream()
                .collect(Collectors.toMap(SkillVO::getId, Function.identity()));
        Map<Long, String> skillNames = skillById.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().getName()));
        Map<Long, SkillVO> hubById = skillHubSpi.listHubSkillsByIds(hubIds).stream()
                .collect(Collectors.toMap(SkillVO::getId, Function.identity()));
        Map<Long, String> hubNames = hubById.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().getName()));
        Map<Long, CliVO> cliById = capabilityCliSpi.listClisByIds(cliIds).stream()
                .collect(Collectors.toMap(CliVO::getId, Function.identity()));
        Map<Long, String> cliNames = cliById.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().getName()));
        Map<Long, BuiltinToolVO> builtinMap = capabilityBuiltinSpi.listBuiltinTools().stream().collect(Collectors.toMap(BuiltinToolVO::getId, Function.identity()));
        List<CapabilityFullVO> result = new ArrayList<>();
        for (CapabilityVO c : caps) {
            CapabilityFullVO vo = new CapabilityFullVO();
            vo.setId(c.getId());
            vo.setCapabilityType(c.getCapabilityType());
            vo.setCapabilityId(c.getCapabilityId());
            vo.setCapabilityKey(c.getCapabilityKey());
            vo.setStatus(c.getStatus());
            String name = switch (c.getCapabilityType()) {
                case "mcp" -> mcpNames.get(c.getCapabilityId());
                case "mcp_hub" -> mcpHubNames.get(c.getCapabilityId());
                case "skill" -> skillNames.get(c.getCapabilityId());
                case "skill_hub" -> hubNames.get(c.getCapabilityId());
                case "cli" -> cliNames.get(c.getCapabilityId());
                case "local_tool" -> {
                    LocalToolVO local = c.getCapabilityId() != null && c.getCapabilityId() > 0
                            ? localToolCatalogSpi.getTool(c.getCapabilityId())
                            : localToolCatalogSpi.findByOwnerAndName(
                                    com.buukle.agent.common.context.AuthContext.getUsername(),
                                    c.getCapabilityKey(), null);
                    if (local != null) {
                        vo.setDisplayNameCn(local.getDisplayName());
                        vo.setDisplayNameEn(local.getDisplayName());
                        vo.setDescription(local.getDescription());
                        vo.setAccessMode(LocalToolConstants.RISK_READ.equals(local.getRisk())
                                ? "READ" : "WRITE");
                        vo.setSecurityLevel(LocalToolConstants.RISK_CRITICAL.equals(local.getRisk())
                                ? "L2" : "L1");
                        vo.setApprovalScope("SESSION");
                    }
                    yield local != null ? local.getName() : c.getCapabilityKey();
                }
                case "builtin" -> {
                    BuiltinToolVO b = builtinMap.get(c.getCapabilityId());
                    if (b != null) {
                        vo.setDisplayNameCn(b.getDisplayNameCn());
                        vo.setDisplayNameEn(b.getDisplayNameEn());
                    }
                    yield b != null ? b.getName() : null;
                }
                default -> null;
            };
            vo.setName(name);
            switch (c.getCapabilityType()) {
                case "mcp" -> {
                    McpVO m = mcpById.get(c.getCapabilityId());
                    if (m != null) {
                        vo.setCompressEnabled(m.getCompressEnabled());
                        vo.setAccessMode(m.getAccessMode());
                        vo.setSecurityLevel(m.getSecurityLevel());
                        vo.setApprovalScope(m.getApprovalScope());
                    }
                }
                case "mcp_hub" -> {
                    McpVO m = mcpHubById.get(c.getCapabilityId());
                    if (m != null) {
                        vo.setCompressEnabled(m.getCompressEnabled());
                        vo.setAccessMode(m.getAccessMode());
                        vo.setSecurityLevel(m.getSecurityLevel());
                        vo.setApprovalScope(m.getApprovalScope());
                        vo.setDescription(m.getDescription());
                        vo.setStatus(m.getStatus());
                    }
                }
                case "cli" -> {
                    CliVO cli = cliById.get(c.getCapabilityId());
                    if (cli != null) {
                        vo.setCompressEnabled(cli.getCompressEnabled());
                        vo.setAccessMode(cli.getAccessMode());
                        vo.setSecurityLevel(cli.getSecurityLevel());
                        vo.setApprovalScope(cli.getApprovalScope());
                    }
                }
                case "builtin" -> {
                    BuiltinToolVO b = builtinMap.get(c.getCapabilityId());
                    if (b != null) {
                        vo.setCompressEnabled(b.isCompressEnabled());
                        vo.setAccessMode(b.getAccessMode());
                        vo.setSecurityLevel(b.getSecurityLevel());
                        vo.setApprovalScope(b.getApprovalScope());
                    }
                }
                default -> { }
            }
            if ("skill".equals(c.getCapabilityType())) {
                SkillVO skill = skillById.get(c.getCapabilityId());
                if (skill != null) {
                    vo.setDescription(skill.getDescription());
                    vo.setStatus(skill.getStatus());
                }
            }
            if ("skill_hub".equals(c.getCapabilityType())) {
                SkillVO hub = hubById.get(c.getCapabilityId());
                if (hub != null) {
                    vo.setDescription(hub.getDescription());
                    vo.setStatus(hub.getStatus());
                }
            }
            result.add(vo);
        }
        return ok(result);
    }
}
