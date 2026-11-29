package com.buukle.agent.application.service;

/** Creates a console chat session for an embedded application scene. */
public interface ApplicationChatService {

    Long createSession(Long sceneId);
}
