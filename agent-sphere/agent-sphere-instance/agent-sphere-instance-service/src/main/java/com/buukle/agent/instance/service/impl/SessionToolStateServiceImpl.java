package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.buukle.agent.instance.domain.AgentSessionToolLoad;
import com.buukle.agent.instance.dtvo.vo.LoadedToolRecordVO;
import com.buukle.agent.instance.repository.AgentSessionToolLoadMapper;
import com.buukle.agent.instance.spi.SessionToolStateSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class SessionToolStateServiceImpl implements SessionToolStateSpi {

    private final AgentSessionToolLoadMapper mapper;

    @Override
    public List<LoadedToolRecordVO> listActive(Long sessionId, Long tenantId, LocalDateTime now) {
        if (sessionId == null) return List.of();
        LocalDateTime cutoff = now == null ? LocalDateTime.now() : now;
        LambdaQueryWrapper<AgentSessionToolLoad> q = new LambdaQueryWrapper<AgentSessionToolLoad>()
                .eq(AgentSessionToolLoad::getSessionId, sessionId)
                .eq(tenantId != null, AgentSessionToolLoad::getTenantId, tenantId)
                .and(w -> w.isNull(AgentSessionToolLoad::getExpiresAt)
                        .or().gt(AgentSessionToolLoad::getExpiresAt, cutoff))
                .orderByDesc(AgentSessionToolLoad::getLoadedAt);
        return mapper.selectList(q).stream().map(this::toVO).toList();
    }

    @Override
    public void load(Long sessionId, Long tenantId, Long runId, List<LoadedToolRecordVO> records) {
        if (sessionId == null || records == null || records.isEmpty()) return;
        LocalDateTime now = LocalDateTime.now();
        for (LoadedToolRecordVO rec : records) {
            if (rec == null || rec.getToolId() == null || rec.getToolId().isBlank()) continue;
            Long tenant = rec.getTenantId() != null ? rec.getTenantId() : tenantId;
            mapper.upsert(sessionId,
                    tenant == null ? 0L : tenant,
                    rec.getToolId(),
                    rec.getToolName(),
                    rec.getGroupId(),
                    rec.getLoadedByRunId() != null ? rec.getLoadedByRunId() : runId,
                    rec.getLoadedAt() == null ? now : rec.getLoadedAt(),
                    rec.getExpiresAt());
        }
    }

    @Override
    public void unload(Long sessionId, Long tenantId, List<String> toolIds) {
        if (sessionId == null || toolIds == null || toolIds.isEmpty()) return;
        mapper.delete(new LambdaQueryWrapper<AgentSessionToolLoad>()
                .eq(AgentSessionToolLoad::getSessionId, sessionId)
                .eq(tenantId != null, AgentSessionToolLoad::getTenantId, tenantId)
                .in(AgentSessionToolLoad::getToolId, toolIds));
    }

    @Override
    public void deleteBySession(Long sessionId, Long tenantId) {
        if (sessionId == null) return;
        mapper.delete(new LambdaQueryWrapper<AgentSessionToolLoad>()
                .eq(AgentSessionToolLoad::getSessionId, sessionId)
                .eq(tenantId != null, AgentSessionToolLoad::getTenantId, tenantId));
    }

    @Override
    public int cleanupExpired(LocalDateTime now, int limit) {
        LocalDateTime cutoff = now == null ? LocalDateTime.now() : now;
        return mapper.delete(new LambdaQueryWrapper<AgentSessionToolLoad>()
                .isNotNull(AgentSessionToolLoad::getExpiresAt)
                .lt(AgentSessionToolLoad::getExpiresAt, cutoff));
    }

    private LoadedToolRecordVO toVO(AgentSessionToolLoad row) {
        return LoadedToolRecordVO.builder()
                .sessionId(row.getSessionId())
                .tenantId(row.getTenantId())
                .toolId(row.getToolId())
                .toolName(row.getToolName())
                .groupId(row.getGroupId())
                .loadedByRunId(row.getLoadedByRunId())
                .loadedAt(row.getLoadedAt())
                .expiresAt(row.getExpiresAt())
                .build();
    }
}
