package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.SubAgentReportDTO;
import com.buukle.agent.instance.dtvo.vo.SubAgentReportVO;

import java.util.List;

/** Durable outbox for sub-agent completion reports delivered to the parent session. */
public interface SubAgentReportSpi {

    void enqueue(SubAgentReportDTO report);

    List<SubAgentReportVO> listPending(int limit);

    /** CAS PENDING -> DISPATCHED; returns null when another replica already claimed the report. */
    SubAgentReportVO claim(String reportId);

    void markDelivered(String reportId);

    void requeue(String reportId, String error);

    /** Requeue DISPATCHED rows stuck longer than staleSeconds; returns the number recovered. */
    int requeueStale(int staleSeconds);
}
