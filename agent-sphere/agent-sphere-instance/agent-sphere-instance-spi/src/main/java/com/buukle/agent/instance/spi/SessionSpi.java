package com.buukle.agent.instance.spi;

import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;

import java.util.Collection;
import java.util.List;

public interface SessionSpi {
    /** Display titles for a batch of session ids (single query, no per-row lookups). */
    KeyedList<Long, String> sessionTitles(Collection<Long> ids);

    SessionVO createSession(CreateSessionDTO dto);

    SessionVO getSession(Long id);

    /** Cross-user read of a tenant-owned session (project assistant canonical/fork). */
    SessionVO getSessionShared(Long id);

    List<SessionVO> listSessions(int offset, int limit, String keyword);

    /**
     * @param scope USER (default) or TENANT (tenant-level GROUP_ROUTER conversations)
     * @param role  USER / ROUTER / WORKER when scope is USER; ignored for TENANT
     */
    List<SessionVO> listSessions(int offset, int limit, String keyword, String scope, String role);

    /** Rebinds one session to another agent instance (group router follows the tenant's current instance). */
    void updateAgentInstance(Long sessionId, Long instanceId);

    /** The agent's own ROUTER session for a thread, or null. */
    SessionVO findRouterSession(Long threadId, Long superAgentId);

    /** Latest ROUTER session per thread for one super agent (newest first). */
    List<SessionVO> findRouterSessions(Collection<Long> threadIds, Long superAgentId);

    /** The tenant's GROUP_ROUTER session bound to a thread, or null. */
    SessionVO findGroupRouterSession(Long threadId, Long tenantId);

    /** All sessions bound to an agent thread (router, group router, forks, project sessions). */
    List<Long> listSessionIdsByThread(Long threadId);

    /** The user's project-assistant session in a project thread, or null. */
    SessionVO findProjectRouterSession(Long threadId, String createdBy);

    /** The user's fork of the project canonical session, or null. */
    SessionVO findProjectForkSession(Long threadId, String createdBy, Long parentSessionId);

    /** The project's canonical assistant session (parent_session_id is null), or null. */
    SessionVO findProjectCanonicalSession(Long threadId);

    void closeSession(Long id);

    void batchCloseSessions(List<Long> ids);

    SessionVO updateSession(Long id, String title);

    SessionVO updateRunMode(Long id, String runMode);

    /** Updates the session-level active-run input mode override; null/blank clears it (inherit). */
    SessionVO updateActiveInputMode(Long id, String activeInputMode);

    /** Rebinds the session's local-tool device; null clears it (auto-resolve at run time). */
    SessionVO updateDeviceConnection(Long id, Long deviceConnectionId);

    /** Latest active training session for this agent and creator, or null. */
    SessionVO findActiveTrainingSession(Long superAgentId, String createdBy);

    /** Latest active training session for this application scene and creator, or null. */
    SessionVO findActiveSceneTrainingSession(Long sceneId, String createdBy);

    /** Paginated active sessions owned by the current user inside one application scene. */
    PageResult<SessionVO> pageSceneSessions(Long sceneId, String createdBy, String keyword,
                                            int page, int pageSize);

    void updateSummary(Long sessionId, String summary, String summaryUpdatedAt, Long modelRouteId);

    void updateSummaryManually(Long sessionId, String summary);

    void touchSession(Long sessionId);

    void bindWorkItem(Long sessionId, Long workItemId);

    /**
     * Check whether the **current surface** (console / widget; see {@code SessionSurfaceHolder}) may
     * continue the conversation of this session.
     *
     * <p>When the instance-level switches ({@code allow_console_session} / {@code allow_widget_session})
     * have turned off the corresponding surface, {@code SESSION_SURFACE_DISABLED} is thrown. Requests
     * without a surface (server-internal calls) are always allowed.
     */
    void assertSurfaceAllowed(Long sessionId);
}
