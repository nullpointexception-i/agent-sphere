package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.vo.SessionContextVO;

/** Persistence for the single session-wide model context (summary + tail). */
public interface SessionContextSpi {
    SessionContextVO get(Long sessionId);

    /** Creates an empty context row if absent and returns the current row. */
    SessionContextVO createIfAbsent(Long sessionId);

    /** CAS update; returns true when the row was updated from the expected version. */
    boolean update(Long sessionId, String summary, String tailJson, int anchorIndex,
                   Long anchorRunId, long expectedVersion);
}
