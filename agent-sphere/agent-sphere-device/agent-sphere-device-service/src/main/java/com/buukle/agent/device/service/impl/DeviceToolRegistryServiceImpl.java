package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolManifest;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.domain.AgentDeviceTool;
import com.buukle.agent.device.dtvo.DevicePresence;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceToolMapper;
import com.buukle.agent.device.service.DeviceToolRegistryService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class DeviceToolRegistryServiceImpl implements DeviceToolRegistryService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern NAME = Pattern.compile("^[a-z][a-z0-9_]{1,63}$");
    private static final Set<String> RISKS = Set.of(
            LocalToolConstants.RISK_READ,
            LocalToolConstants.RISK_WRITE,
            LocalToolConstants.RISK_CRITICAL);
    private static final int DEFAULT_MAX_TIMEOUT_SECONDS = 60;
    private static final int MAX_TIMEOUT_SECONDS = 300;

    private final AgentDeviceToolMapper toolMapper;
    private final AgentDeviceConnectionMapper connectionMapper;

    @Override
    @Transactional
    public List<LocalToolVO> register(Long connectionId, List<LocalToolManifest> manifests) {
        if (connectionId == null) {
            throw new IllegalArgumentException("connectionId is required");
        }
        List<LocalToolManifest> safe = manifests == null ? List.of() : manifests;
        AgentDeviceConnection connection = connectionMapper.selectById(connectionId);
        if (connection == null) {
            throw new IllegalArgumentException("device connection not found: " + connectionId);
        }
        Set<String> seen = new HashSet<>();
        List<LocalToolVO> result = new ArrayList<>();
        for (LocalToolManifest manifest : safe) {
            validate(manifest, seen);
            AgentDeviceTool row = toolMapper.selectOne(Wrappers.<AgentDeviceTool>lambdaQuery()
                    .eq(AgentDeviceTool::getConnectionId, connectionId)
                    .eq(AgentDeviceTool::getName, manifest.getName())
                    .last("LIMIT 1"));
            if (row == null) {
                row = new AgentDeviceTool();
                row.setConnectionId(connectionId);
                row.setName(manifest.getName());
            }
            row.setDeviceId(connection.getDeviceId());
            row.setDisplayName(defaultIfBlank(manifest.getDisplayName(), manifest.getName()));
            row.setDescription(manifest.getDescription());
            row.setVersion(defaultIfBlank(manifest.getVersion(), "1.0.0"));
            row.setRisk(defaultIfBlank(manifest.getRisk(), LocalToolConstants.RISK_WRITE));
            row.setEnabled(manifest.getEnabled() == null || manifest.getEnabled());
            row.setAsync(Boolean.TRUE.equals(manifest.getAsync()));
            row.setPlatforms(json(manifest.getPlatforms()));
            row.setInputSchema(json(manifest.getInputSchema()));
            row.setOutputSchema(json(manifest.getOutputSchema()));
            row.setRequirements(json(manifest.getRequirements()));
            row.setMaxTimeoutSec(normalizeTimeout(manifest.getMaxTimeoutSec(), Boolean.TRUE.equals(manifest.getAsync())));
            row.setStatus(LocalToolConstants.STATUS_ACTIVE);
            if (row.getId() == null) {
                toolMapper.insert(row);
            } else {
                toolMapper.updateById(row);
            }
            result.add(toVO(row));
        }

        // A runtime that stops reporting a tool has removed it.
        List<AgentDeviceTool> existing = toolMapper.selectList(Wrappers.<AgentDeviceTool>lambdaQuery()
                .eq(AgentDeviceTool::getConnectionId, connectionId));
        for (AgentDeviceTool row : existing) {
            if (!seen.contains(row.getName()) && Boolean.TRUE.equals(row.getEnabled())) {
                row.setEnabled(false);
                toolMapper.updateById(row);
            }
        }
        return result;
    }

    @Override
    public List<LocalToolVO> listByConnection(Long connectionId) {
        return toolMapper.selectList(Wrappers.<AgentDeviceTool>lambdaQuery()
                        .eq(AgentDeviceTool::getConnectionId, connectionId)
                        .orderByAsc(AgentDeviceTool::getName))
                .stream().map(this::toVO).toList();
    }

    @Override
    public LocalToolVO get(Long id) {
        AgentDeviceTool row = toolMapper.selectById(id);
        return row == null ? null : toVO(row);
    }

    @Override
    public LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredConnectionId) {
        List<Long> connectionIds = ownerConnectionIds(username);
        if (connectionIds.isEmpty() || toolName == null || toolName.isBlank()) {
            return null;
        }
        if (preferredConnectionId != null) {
            AgentDeviceConnection preferredConnection =
                    connectionMapper.selectById(preferredConnectionId);
            if (preferredConnection != null) {
                if (!DevicePresence.online(preferredConnection.getStatus(),
                        preferredConnection.getLastSeenAt(), LocalDateTime.now())) {
                    log.debug("Preferred device connection is offline: {}", preferredConnectionId);
                    return null;
                }
                AgentDeviceTool preferred = enabledTool(preferredConnectionId, toolName);
                return preferred == null ? null : toVO(preferred);
            }
            // The preferred record no longer exists; legacy session fallback is allowed.
        }
        AgentDeviceTool row = toolMapper.selectOne(Wrappers.<AgentDeviceTool>lambdaQuery()
                .in(AgentDeviceTool::getConnectionId, connectionIds)
                .eq(AgentDeviceTool::getName, toolName)
                .eq(AgentDeviceTool::getEnabled, true)
                .orderByDesc(AgentDeviceTool::getId)
                .last("LIMIT 1"));
        return row == null ? null : toVO(row);
    }

    @Override
    public List<LocalToolVO> listByOwner(String username) {
        List<Long> connectionIds = ownerConnectionIds(username);
        if (connectionIds.isEmpty()) {
            return List.of();
        }
        List<AgentDeviceTool> rows = toolMapper.selectList(Wrappers.<AgentDeviceTool>lambdaQuery()
                .in(AgentDeviceTool::getConnectionId, connectionIds)
                .eq(AgentDeviceTool::getEnabled, true)
                .orderByDesc(AgentDeviceTool::getId));
        List<LocalToolVO> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (AgentDeviceTool row : rows) {
            if (seen.add(row.getName())) {
                result.add(toVO(row));
            }
        }
        return result;
    }

    private AgentDeviceTool enabledTool(Long connectionId, String toolName) {
        return toolMapper.selectOne(Wrappers.<AgentDeviceTool>lambdaQuery()
                .eq(AgentDeviceTool::getConnectionId, connectionId)
                .eq(AgentDeviceTool::getName, toolName)
                .eq(AgentDeviceTool::getEnabled, true)
                .last("LIMIT 1"));
    }

    private List<Long> ownerConnectionIds(String username) {
        if (username == null || username.isBlank()) {
            return List.of();
        }
        return connectionMapper.selectList(Wrappers.<AgentDeviceConnection>lambdaQuery()
                        .eq(AgentDeviceConnection::getCreatedBy, username)
                        .eq(AgentDeviceConnection::getStatus, LocalToolConstants.STATUS_ACTIVE)
                        .ge(AgentDeviceConnection::getLastSeenAt,
                                LocalDateTime.now().minusSeconds(DevicePresence.ONLINE_TTL_SECONDS))
                        .orderByDesc(AgentDeviceConnection::getLastSeenAt))
                .stream().map(AgentDeviceConnection::getId).toList();
    }

    private void validate(LocalToolManifest manifest, Set<String> seen) {
        if (manifest == null || manifest.getName() == null
                || !NAME.matcher(manifest.getName()).matches()) {
            throw new IllegalArgumentException("local tool name must match " + NAME.pattern());
        }
        if (!seen.add(manifest.getName())) {
            throw new IllegalArgumentException("duplicate local tool: " + manifest.getName());
        }
        String risk = defaultIfBlank(manifest.getRisk(), LocalToolConstants.RISK_WRITE);
        if (!RISKS.contains(risk)) {
            throw new IllegalArgumentException("invalid local tool risk: " + risk);
        }
    }

    private static int normalizeTimeout(Integer value, boolean async) {
        int timeout = value == null ? DEFAULT_MAX_TIMEOUT_SECONDS : value;
        int max = async ? LocalToolConstants.MAX_BACKGROUND_TIMEOUT_SECONDS : MAX_TIMEOUT_SECONDS;
        return Math.max(1, Math.min(max, timeout));
    }

    private static String defaultIfBlank(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private static String json(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof JsonNode node) {
            return node.isNull() ? null : node.toString();
        }
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            return null;
        }
    }

    private LocalToolVO toVO(AgentDeviceTool row) {
        LocalToolVO vo = new LocalToolVO();
        vo.setId(row.getId());
        vo.setConnectionId(row.getConnectionId());
        vo.setName(row.getName());
        vo.setDisplayName(row.getDisplayName());
        vo.setDescription(row.getDescription());
        vo.setVersion(row.getVersion());
        vo.setRisk(row.getRisk());
        vo.setEnabled(Boolean.TRUE.equals(row.getEnabled()));
        vo.setAsync(Boolean.TRUE.equals(row.getAsync()));
        vo.setInputSchema(row.getInputSchema());
        vo.setOutputSchema(row.getOutputSchema());
        vo.setRequirements(row.getRequirements());
        vo.setMaxTimeoutSec(row.getMaxTimeoutSec());
        return vo;
    }
}
