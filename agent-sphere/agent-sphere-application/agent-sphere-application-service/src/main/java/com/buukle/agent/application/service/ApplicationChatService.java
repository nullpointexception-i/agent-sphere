package com.buukle.agent.application.service;

import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.dtvo.ApplicationSceneSessionVO;
import com.buukle.agent.common.util.PageResult;

/** Creates and lists sessions for an embedded application scene. */
public interface ApplicationChatService {

    Long createSession(Long sceneId);

    /** Current managed instance bound to the scene; null when not provisioned yet. */
    ApplicationInstanceVO sceneInstance(Long sceneId);

    /** Paginated active sessions created by the current user inside the scene. */
    PageResult<ApplicationSceneSessionVO> sessions(Long sceneId, String keyword,
                                                   int page, int pageSize);
}
