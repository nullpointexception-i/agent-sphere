package com.buukle.agent.capability.cli.service.converter;

import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import com.buukle.agent.capability.cli.dtvo.dto.CreateCliDTO;
import com.buukle.agent.capability.cli.dtvo.enums.CliCapabilityEnum;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubCliVO;
import com.buukle.agent.common.constant.ToolAccessMode;
import com.buukle.agent.common.constant.ToolApprovalScope;
import com.buukle.agent.common.constant.ToolSecurityLevel;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;

@Component
public class CapabilityCliConverter {
    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public CliVO toVO(CapabilityCli cli) {
        if (cli == null) return null;
        CliVO vo = new CliVO();
        vo.setId(cli.getId());
        vo.setName(cli.getName());
        vo.setCommandTemplate(cli.getCommandTemplate());
        vo.setParamSchema(cli.getParamSchema());
        vo.setWorkingDir(cli.getWorkingDir());
        vo.setStatus(cli.getStatus());
        vo.setCompressEnabled(Boolean.TRUE.equals(cli.getCompressEnabled()));
        vo.setAccessMode(cli.getAccessMode());
        vo.setSecurityLevel(cli.getSecurityLevel());
        vo.setApprovalScope(cli.getApprovalScope());
        vo.setVersion(cli.getVersion());
        vo.setHubCliId(cli.getHubCliId());
        vo.setOriginVersion(cli.getOriginVersion());
        vo.setAutoUpdate(cli.getAutoUpdate());
        vo.setSyncedAt(cli.getSyncedAt() != null ? cli.getSyncedAt().format(DTF) : null);
        vo.setSyncedFromVersion(cli.getSyncedFromVersion());
        vo.setCreatedAt(cli.getCreatedAt() != null ? cli.getCreatedAt().format(DTF) : null);
        vo.setCreatedBy(cli.getCreatedBy());
        vo.setUpdatedBy(cli.getUpdatedBy());
        vo.setUpdatedAt(cli.getUpdatedAt() != null ? cli.getUpdatedAt().format(DTF) : null);
        return vo;
    }

    public CapabilityCli toDO(CreateCliDTO dto) {
        CapabilityCli cli = new CapabilityCli();
        cli.setName(dto.getName());
        cli.setCommandTemplate(dto.getCommandTemplate());
        cli.setParamSchema(dto.getParamSchema());
        cli.setWorkingDir(dto.getWorkingDir());
        cli.setStatus(CliCapabilityEnum.STATUS_ENABLED);
        cli.setCompressEnabled(Boolean.TRUE.equals(dto.getCompressEnabled()));
        cli.setAccessMode(dto.getAccessMode() != null ? dto.getAccessMode() : ToolAccessMode.READ_WRITE.name());
        cli.setSecurityLevel(dto.getSecurityLevel() != null ? dto.getSecurityLevel() : ToolSecurityLevel.L1.name());
        cli.setApprovalScope(dto.getApprovalScope() != null ? dto.getApprovalScope() : ToolApprovalScope.ONCE.name());
        return cli;
    }

    public HubCliVO toHubVO(CapabilityCliHub hub) {        if (hub == null) return null;
        HubCliVO vo = new HubCliVO();
        vo.setId(hub.getId());
        vo.setTenantId(hub.getTenantId());
        vo.setScopeKind(hub.getScopeKind());
        vo.setSourceCliId(hub.getSourceCliId());
        vo.setPublisherUserId(hub.getPublisherUserId());
        vo.setPublisherName(hub.getCreatedBy());
        vo.setName(hub.getName());
        vo.setDescription(hub.getDescription());
        vo.setCommandTemplate(hub.getCommandTemplate());
        vo.setParamSchema(hub.getParamSchema());
        vo.setWorkingDir(hub.getWorkingDir());
        vo.setCompressEnabled(Boolean.TRUE.equals(hub.getCompressEnabled()));
        vo.setAccessMode(hub.getAccessMode());
        vo.setSecurityLevel(hub.getSecurityLevel());
        vo.setApprovalScope(hub.getApprovalScope());
        vo.setVersion(hub.getVersion());
        vo.setSourceVersion(hub.getSourceVersion());
        vo.setInstallCount(hub.getInstallCount());
        vo.setFollowCount(hub.getFollowCount());
        vo.setCreatedAt(hub.getCreatedAt() != null ? hub.getCreatedAt().format(DTF) : null);
        vo.setUpdatedAt(hub.getUpdatedAt() != null ? hub.getUpdatedAt().format(DTF) : null);
        return vo;
    }

    public CliVO toHubCliVO(CapabilityCliHub hub) {
        if (hub == null) return null;
        CliVO vo = new CliVO();
        vo.setId(hub.getId());
        vo.setName(hub.getName());
        vo.setCommandTemplate(hub.getCommandTemplate());
        vo.setParamSchema(hub.getParamSchema());
        vo.setWorkingDir(hub.getWorkingDir());
        vo.setStatus(CliCapabilityEnum.STATUS_ENABLED);
        vo.setCompressEnabled(Boolean.TRUE.equals(hub.getCompressEnabled()));
        vo.setAccessMode(hub.getAccessMode());
        vo.setSecurityLevel(hub.getSecurityLevel());
        vo.setApprovalScope(hub.getApprovalScope());
        vo.setVersion(hub.getVersion());
        vo.setHubCliId(hub.getId());
        vo.setHubVersion(hub.getVersion());
        vo.setOriginVersion(hub.getVersion());
        vo.setAutoUpdate(false);
        vo.setCreatedBy(hub.getCreatedBy());
        vo.setUpdatedBy(hub.getUpdatedBy());
        vo.setCreatedAt(hub.getCreatedAt() != null ? hub.getCreatedAt().format(DTF) : null);
        vo.setUpdatedAt(hub.getUpdatedAt() != null ? hub.getUpdatedAt().format(DTF) : null);
        return vo;
    }
}
