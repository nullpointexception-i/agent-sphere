package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.instance.domain.AgentSessionContext;
import com.buukle.agent.instance.dtvo.vo.SessionContextVO;
import com.buukle.agent.instance.repository.AgentSessionContextMapper;
import com.buukle.agent.instance.spi.SessionContextSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Slf4j
@Service
@RequiredArgsConstructor
public class AgentSessionContextServiceImpl implements SessionContextSpi {

    private final AgentSessionContextMapper mapper;

    private static SessionContextVO toVO(AgentSessionContext r) {
        SessionContextVO vo = new SessionContextVO();
        vo.setSessionId(r.getSessionId());
        vo.setSummary(r.getSummary());
        vo.setTailJson(r.getTailJson());
        vo.setAnchorIndex(r.getAnchorIndex() == null ? 0 : r.getAnchorIndex());
        vo.setAnchorRunId(r.getAnchorRunId());
        vo.setVersion(r.getVersion() == null ? 0L : r.getVersion());
        return vo;
    }

    @Override
    public SessionContextVO get(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        AgentSessionContext row = mapper.selectById(sessionId);
        return row == null ? null : toVO(row);
    }

    @Override
    public SessionContextVO createIfAbsent(Long sessionId) {
        SessionContextVO existing = get(sessionId);
        if (existing != null) {
            return existing;
        }
        AgentSessionContext row = new AgentSessionContext();
        row.setSessionId(sessionId);
        row.setAnchorIndex(0);
        row.setVersion(0L);
        try {
            mapper.insert(row);
        } catch (DuplicateKeyException e) {
            log.debug("Session context already created concurrently for session {}", sessionId);
        }
        return get(sessionId);
    }

    @Override
    public boolean update(Long sessionId, String summary, String tailJson, int anchorIndex,
                          Long anchorRunId, long expectedVersion) {
        if (sessionId == null) {
            return false;
        }
        int updated = mapper.update(null, new LambdaUpdateWrapper<AgentSessionContext>()
                .eq(AgentSessionContext::getSessionId, sessionId)
                .eq(AgentSessionContext::getVersion, expectedVersion)
                .set(AgentSessionContext::getSummary, summary)
                .set(AgentSessionContext::getTailJson, tailJson)
                .set(AgentSessionContext::getAnchorIndex, anchorIndex)
                .set(AgentSessionContext::getAnchorRunId, anchorRunId)
                .set(AgentSessionContext::getVersion, expectedVersion + 1)
                .set(AgentSessionContext::getUpdatedAt, LocalDateTime.now()));
        return updated > 0;
    }
}
