package com.buukle.agent.instance.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.domain.AgentSession;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;

import java.util.List;

public interface SessionService extends IService<AgentSession>, SessionSpi {
    /** Lists sessions; non-null threadId filters to sessions bound to that agent thread. */
    List<SessionVO> listSessions(int offset, int limit, String keyword, String scope, String role, Long threadId);

    /** Paginated read-only sessions bound to one agent instance. */
    PageResult<SessionVO> pageSessionsByInstance(Long instanceId, String keyword, int page, int pageSize);

    /** Reads the session's model-context rolling summary. */
    String getContextSummary(Long sessionId);

    /** Updates only the model-context rolling summary through SessionContextService CAS. */
    boolean updateContextSummary(Long sessionId, String summary);
}
