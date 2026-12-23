package com.buukle.agent.instance.spi;

/**
 * Training chat bound to an application scene's managed instance.
 *
 * <p>Implemented in orchestration because it drives the runtime chat service. The application
 * service owns scene visibility, scene-instance resolution, and training authorization.
 */
public interface SceneTrainingPort {

    SceneTrainingSessionInfo ensureSceneSession(SceneTrainingSessionCommand command);

    SceneTrainingChatResult send(Long sessionId, SceneTrainingMessageCommand command);

    void reset(Long sessionId);
}
