package com.buukle.agent.superagent.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.common.localtool.LocalToolConstants;
import com.buukle.agent.common.localtool.LocalToolManifest;
import com.buukle.agent.common.localtool.LocalToolVO;
import com.buukle.agent.superagent.domain.AgentLocalRuntime;
import com.buukle.agent.superagent.domain.AgentLocalTool;
import com.buukle.agent.superagent.repository.AgentLocalRuntimeMapper;
import com.buukle.agent.superagent.repository.AgentLocalToolMapper;
import com.buukle.agent.superagent.service.LocalToolRegistryService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class LocalToolRegistryServiceImpl implements LocalToolRegistryService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern NAME = Pattern.compile("^[a-z][a-z0-9_]{1,63}$");
    private static final Set<String> RISKS = Set.of(
            LocalToolConstants.RISK_READ,
            LocalToolConstants.RISK_WRITE,
            LocalToolConstants.RISK_CRITICAL);
    private static final int DEFAULT_MAX_TIMEOUT_SECONDS = 60;
    private static final int MAX_TIMEOUT_SECONDS = 300;

    private final AgentLocalToolMapper toolMapper;
    private final AgentLocalRuntimeMapper runtimeMapper;

    @Override
    @Transactional
    public List<LocalToolVO> register(Long runtimeId, List<LocalToolManifest> manifests) {
        if (runtimeId == null) {
            throw new IllegalArgumentException("runtimeId is required");
        }
        List<LocalToolManifest> safe = manifests == null ? List.of() : manifests;
        Set<String> seen = new HashSet<>();
        List<LocalToolVO> result = new ArrayList<>();
        for (LocalToolManifest manifest : safe) {
            validate(manifest, seen);
            AgentLocalTool row = toolMapper.selectOne(Wrappers.<AgentLocalTool>lambdaQuery()
                    .eq(AgentLocalTool::getRuntimeId, runtimeId)
                    .eq(AgentLocalTool::getName, manifest.getName())
                    .last("LIMIT 1"));
            if (row == null) {
                row = new AgentLocalTool();
                row.setRuntimeId(runtimeId);
                row.setName(manifest.getName());
            }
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
            row.setMaxTimeoutSec(normalizeTimeout(manifest.getMaxTimeoutSec()));
            row.setStatus(LocalToolConstants.STATUS_ACTIVE);
            if (row.getId() == null) {
                toolMapper.insert(row);
            } else {
                toolMapper.updateById(row);
            }
            result.add(toVO(row));
        }

        // A runtime that stops reporting a tool has removed it.
        List<AgentLocalTool> existing = toolMapper.selectList(Wrappers.<AgentLocalTool>lambdaQuery()
                .eq(AgentLocalTool::getRuntimeId, runtimeId));
        for (AgentLocalTool row : existing) {
            if (!seen.contains(row.getName()) && Boolean.TRUE.equals(row.getEnabled())) {
                row.setEnabled(false);
                toolMapper.updateById(row);
            }
        }
        return result;
    }

    @Override
    public List<LocalToolVO> listByRuntime(Long runtimeId) {
        return toolMapper.selectList(Wrappers.<AgentLocalTool>lambdaQuery()
                        .eq(AgentLocalTool::getRuntimeId, runtimeId)
                        .orderByAsc(AgentLocalTool::getName))
                .stream().map(this::toVO).toList();
    }

    @Override
    public LocalToolVO get(Long id) {
        AgentLocalTool row = toolMapper.selectById(id);
        return row == null ? null : toVO(row);
    }

    @Override
    public LocalToolVO findByOwnerAndName(String username, String toolName, Long preferredRuntimeId) {
        List<Long> runtimeIds = ownerRuntimeIds(username);
        if (runtimeIds.isEmpty() || toolName == null || toolName.isBlank()) {
            return null;
        }
        if (preferredRuntimeId != null && runtimeIds.contains(preferredRuntimeId)) {
            AgentLocalTool preferred = enabledTool(preferredRuntimeId, toolName);
            return preferred == null ? null : toVO(preferred);
        }
        AgentLocalTool row = toolMapper.selectOne(Wrappers.<AgentLocalTool>lambdaQuery()
                .in(AgentLocalTool::getRuntimeId, runtimeIds)
                .eq(AgentLocalTool::getName, toolName)
                .eq(AgentLocalTool::getEnabled, true)
                .orderByDesc(AgentLocalTool::getId)
                .last("LIMIT 1"));
        return row == null ? null : toVO(row);
    }

    @Override
    public List<LocalToolVO> listByOwner(String username) {
        List<Long> runtimeIds = ownerRuntimeIds(username);
        if (runtimeIds.isEmpty()) {
            return List.of();
        }
        List<AgentLocalTool> rows = toolMapper.selectList(Wrappers.<AgentLocalTool>lambdaQuery()
                .in(AgentLocalTool::getRuntimeId, runtimeIds)
                .eq(AgentLocalTool::getEnabled, true)
                .orderByDesc(AgentLocalTool::getId));
        List<LocalToolVO> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (AgentLocalTool row : rows) {
            if (seen.add(row.getName())) {
                result.add(toVO(row));
            }
        }
        return result;
    }

    private AgentLocalTool enabledTool(Long runtimeId, String toolName) {
        return toolMapper.selectOne(Wrappers.<AgentLocalTool>lambdaQuery()
                .eq(AgentLocalTool::getRuntimeId, runtimeId)
                .eq(AgentLocalTool::getName, toolName)
                .eq(AgentLocalTool::getEnabled, true)
                .last("LIMIT 1"));
    }

    private List<Long> ownerRuntimeIds(String username) {
        if (username == null || username.isBlank()) {
            return List.of();
        }
        return runtimeMapper.selectList(Wrappers.<AgentLocalRuntime>lambdaQuery()
                        .eq(AgentLocalRuntime::getCreatedBy, username)
                        .eq(AgentLocalRuntime::getStatus, LocalToolConstants.STATUS_ACTIVE)
                        .orderByDesc(AgentLocalRuntime::getLastSeenAt))
                .stream().map(AgentLocalRuntime::getId).toList();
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

    private static int normalizeTimeout(Integer value) {
        int timeout = value == null ? DEFAULT_MAX_TIMEOUT_SECONDS : value;
        return Math.max(1, Math.min(MAX_TIMEOUT_SECONDS, timeout));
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

    private LocalToolVO toVO(AgentLocalTool row) {
        LocalToolVO vo = new LocalToolVO();
        vo.setId(row.getId());
        vo.setRuntimeId(row.getRuntimeId());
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
