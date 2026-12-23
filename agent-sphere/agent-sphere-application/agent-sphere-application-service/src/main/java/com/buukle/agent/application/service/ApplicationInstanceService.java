package com.buukle.agent.application.service;

import com.buukle.agent.application.dtvo.ApplicationInstanceEnsureItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceCandidateVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceReferenceVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceRepairItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceTemplateDTO;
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

    /** Instances eligible for the scene's rebind selector. */
    List<ApplicationInstanceCandidateVO> candidates(Long applicationId, Long sceneId);

    /** Instances referenced by application scenes. */
    List<ApplicationInstanceReferenceVO> references(Collection<Long> instanceIds);

    /** Ensures every active CHAT scene has a binding; dryRun only reports. */
    List<ApplicationInstanceEnsureItemVO> ensureAll(boolean dryRun);

    /**
     * Saves the instance template of one scene (prompt / capability specs / instance config) and
     * immediately applies it to the bound instance, provisioning the binding when missing.
     */
    ApplicationInstanceVO saveTemplate(Long applicationId, Long sceneId, ApplicationInstanceTemplateDTO dto);

    /** Re-applies the stored template to one scene instance (prompt, config, capabilities). */
    ApplicationInstanceRepairItemVO repair(Long applicationId, Long sceneId);

    /** Re-applies every stored template; dryRun only reports what would change. */
    List<ApplicationInstanceRepairItemVO> repairAll(boolean dryRun);

    /** Archives the scene-owned instance and removes its binding when a scene is deleted. */
    void archiveScene(Long applicationId, Long sceneId);

    /** Archives all scene-owned instances and removes bindings when an application is deleted. */
    void archiveApplication(Long applicationId);
}
