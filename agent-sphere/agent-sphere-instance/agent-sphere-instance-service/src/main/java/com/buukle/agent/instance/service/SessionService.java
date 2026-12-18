package com.buukle.agent.instance.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.buukle.agent.instance.domain.AgentSession;
import com.buukle.agent.instance.spi.SessionSpi;

public interface SessionService extends IService<AgentSession>, SessionSpi {
    /** Reads the session's model-context rolling summary. */
    String getContextSummary(Long sessionId);

    /** Updates only the model-context rolling summary through SessionContextService CAS. */
    boolean updateContextSummary(Long sessionId, String summary);
}
