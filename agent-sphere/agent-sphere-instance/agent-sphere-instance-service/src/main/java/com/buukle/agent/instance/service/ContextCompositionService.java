package com.buukle.agent.instance.service;

import com.buukle.agent.instance.dtvo.vo.ContextCompositionVO;

/** Builds the current context window breakdown for a session from its latest main Agent LLM request. */
public interface ContextCompositionService {

    ContextCompositionVO compose(Long sessionId);
}
