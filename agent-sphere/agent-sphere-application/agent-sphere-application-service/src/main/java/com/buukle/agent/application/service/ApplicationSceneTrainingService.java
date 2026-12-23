package com.buukle.agent.application.service;

import com.buukle.agent.application.dtvo.ApplicationTrainingChatVO;
import com.buukle.agent.application.dtvo.ApplicationTrainingMessageDTO;
import com.buukle.agent.application.dtvo.ApplicationTrainingSessionVO;

/** Owner/admin-only training for an application scene instance. */
public interface ApplicationSceneTrainingService {

    ApplicationTrainingSessionVO ensureSession(Long sceneId);

    ApplicationTrainingChatVO send(Long sceneId, Long sessionId, ApplicationTrainingMessageDTO dto);

    void reset(Long sceneId, Long sessionId);
}
