package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.vo.LoadedToolRecordVO;

import java.time.LocalDateTime;
import java.util.List;

/** Session-level persistence for dynamically loaded tools. */
public interface SessionToolStateSpi {
    List<LoadedToolRecordVO> listActive(Long sessionId, Long tenantId, LocalDateTime now);

    void load(Long sessionId, Long tenantId, Long runId, List<LoadedToolRecordVO> records);

    void unload(Long sessionId, Long tenantId, List<String> toolIds);

    void deleteBySession(Long sessionId, Long tenantId);

    int cleanupExpired(LocalDateTime now, int limit);
}
