package com.buukle.agent.application.service;

import com.buukle.agent.application.dtvo.ApplicationInstanceEnsureItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceReferenceVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceVO;

import java.util.Collection;
import java.util.List;

/** Application-layer binding between chat scenes and agent instances. */
public interface ApplicationInstanceService {

    /** Read-only current binding; null when the scene has not been provisioned yet. */
    ApplicationInstanceVO current(Long applicationId, Long sceneId);

    /** Returns the current binding or creates one when missing. */
    ApplicationInstanceVO resolve(Long applicationId, Long sceneId);

    /** Rebinds a scene to an existing instance after scope validation. */
    ApplicationInstanceVO bind(Long applicationId, Long sceneId, Long instanceId);

    /** Instances referenced by application scenes. */
    List<ApplicationInstanceReferenceVO> references(Collection<Long> instanceIds);

    /** Ensures every active CHAT scene has a binding; dryRun only reports. */
    List<ApplicationInstanceEnsureItemVO> ensureAll(boolean dryRun);
}
