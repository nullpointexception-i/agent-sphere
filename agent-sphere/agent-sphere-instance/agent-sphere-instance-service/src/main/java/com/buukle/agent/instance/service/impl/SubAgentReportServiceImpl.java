package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.instance.domain.AgentSubAgentReport;
import com.buukle.agent.instance.dtvo.dto.SubAgentReportDTO;
import com.buukle.agent.instance.dtvo.vo.SubAgentReportVO;
import com.buukle.agent.instance.repository.AgentSubAgentReportMapper;
import com.buukle.agent.instance.spi.SubAgentReportSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubAgentReportServiceImpl implements SubAgentReportSpi {

    private static final String DELIVERY_PENDING = "PENDING";
    private static final String DELIVERY_DISPATCHED = "DISPATCHED";
    private static final String DELIVERY_DELIVERED = "DELIVERED";
    private static final String DEFAULT_KIND = "subagent";
    private static final int LAST_ERROR_MAX = 2000;

    private final AgentSubAgentReportMapper mapper;

    private static SubAgentReportVO toVO(AgentSubAgentReport r) {
        SubAgentReportVO vo = new SubAgentReportVO();
        vo.setId(r.getId());
        vo.setReportId(r.getReportId());
        vo.setParentSessionId(r.getParentSessionId());
        vo.setParentRunId(r.getParentRunId());
        vo.setParentSubAgentRunId(r.getParentSubAgentRunId());
        vo.setSubAgentRunId(r.getSubAgentRunId());
        vo.setGroupId(r.getGroupId());
        vo.setKind(r.getKind());
        vo.setStatus(r.getStatus());
        vo.setPayloadJson(r.getPayloadJson());
        vo.setDeliveryStatus(r.getDeliveryStatus());
        vo.setAttempts(r.getAttempts());
        vo.setLastError(r.getLastError());
        return vo;
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() > max ? value.substring(0, max) : value;
    }

    @Override
    @Transactional
    public void enqueue(SubAgentReportDTO report) {
        if (report == null || report.getParentSessionId() == null || report.getPayloadJson() == null) {
            throw new IllegalArgumentException("sub-agent report requires parentSessionId and payloadJson");
        }
        AgentSubAgentReport row = new AgentSubAgentReport();
        row.setReportId(report.getReportId() != null && !report.getReportId().isBlank()
                ? report.getReportId() : UUID.randomUUID().toString());
        row.setParentSessionId(report.getParentSessionId());
        row.setParentRunId(report.getParentRunId());
        row.setParentSubAgentRunId(report.getParentSubAgentRunId());
        row.setSubAgentRunId(report.getSubAgentRunId());
        row.setGroupId(report.getGroupId());
        row.setKind(report.getKind() != null && !report.getKind().isBlank() ? report.getKind() : DEFAULT_KIND);
        row.setStatus(report.getStatus());
        row.setPayloadJson(report.getPayloadJson());
        row.setDeliveryStatus(DELIVERY_PENDING);
        row.setAttempts(0);
        mapper.insert(row);
        log.info("Sub-agent report enqueued: reportId={} kind={} parentSessionId={} subAgentRunId={} groupId={} status={}",
                row.getReportId(), row.getKind(), row.getParentSessionId(), row.getSubAgentRunId(),
                row.getGroupId(), row.getStatus());
    }

    @Override
    public List<SubAgentReportVO> listPending(int limit) {
        int safeLimit = Math.max(1, limit);
        return mapper.selectList(new LambdaQueryWrapper<AgentSubAgentReport>()
                        .eq(AgentSubAgentReport::getDeliveryStatus, DELIVERY_PENDING)
                        .orderByAsc(AgentSubAgentReport::getId)
                        .last("LIMIT " + safeLimit))
                .stream().map(SubAgentReportServiceImpl::toVO).toList();
    }

    @Override
    public SubAgentReportVO claim(String reportId) {
        if (reportId == null || reportId.isBlank()) {
            return null;
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = mapper.update(null, new LambdaUpdateWrapper<AgentSubAgentReport>()
                .eq(AgentSubAgentReport::getReportId, reportId)
                .eq(AgentSubAgentReport::getDeliveryStatus, DELIVERY_PENDING)
                .set(AgentSubAgentReport::getDeliveryStatus, DELIVERY_DISPATCHED)
                .set(AgentSubAgentReport::getUpdatedAt, now));
        if (updated == 0) {
            return null;
        }
        AgentSubAgentReport row = mapper.selectOne(new LambdaQueryWrapper<AgentSubAgentReport>()
                .eq(AgentSubAgentReport::getReportId, reportId));
        return row != null ? toVO(row) : null;
    }

    @Override
    public void markDelivered(String reportId) {
        LocalDateTime now = LocalDateTime.now();
        mapper.update(null, new LambdaUpdateWrapper<AgentSubAgentReport>()
                .eq(AgentSubAgentReport::getReportId, reportId)
                .set(AgentSubAgentReport::getDeliveryStatus, DELIVERY_DELIVERED)
                .set(AgentSubAgentReport::getDeliveredAt, now)
                .set(AgentSubAgentReport::getLastError, null)
                .set(AgentSubAgentReport::getUpdatedAt, now));
    }

    @Override
    public void requeue(String reportId, String error) {
        LocalDateTime now = LocalDateTime.now();
        mapper.update(null, new LambdaUpdateWrapper<AgentSubAgentReport>()
                .eq(AgentSubAgentReport::getReportId, reportId)
                .set(AgentSubAgentReport::getDeliveryStatus, DELIVERY_PENDING)
                .set(AgentSubAgentReport::getLastError, truncate(error, LAST_ERROR_MAX))
                .set(AgentSubAgentReport::getUpdatedAt, now));
    }

    @Override
    public int requeueStale(int staleSeconds) {
        LocalDateTime cutoff = LocalDateTime.now().minusSeconds(Math.max(1, staleSeconds));
        return mapper.update(null, new LambdaUpdateWrapper<AgentSubAgentReport>()
                .eq(AgentSubAgentReport::getDeliveryStatus, DELIVERY_DISPATCHED)
                .lt(AgentSubAgentReport::getUpdatedAt, cutoff)
                .set(AgentSubAgentReport::getDeliveryStatus, DELIVERY_PENDING)
                .set(AgentSubAgentReport::getUpdatedAt, LocalDateTime.now()));
    }
}
