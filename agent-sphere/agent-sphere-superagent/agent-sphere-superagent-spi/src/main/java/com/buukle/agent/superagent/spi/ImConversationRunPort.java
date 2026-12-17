package com.buukle.agent.superagent.spi;

/**
 * Active-run lookup and cancellation for one IM conversation thread.
 *
 * <p>IM chats fan out to per-avatar Router sessions, router forks and local device tasks, so the
 * conversation UI cannot address a single runtime session. This port resolves and stops every
 * active execution owned by the thread.
 */
public interface ImConversationRunPort {

    ImConversationRunSnapshot activeRun(Long threadId);

    void stopActiveRuns(Long threadId);
}
