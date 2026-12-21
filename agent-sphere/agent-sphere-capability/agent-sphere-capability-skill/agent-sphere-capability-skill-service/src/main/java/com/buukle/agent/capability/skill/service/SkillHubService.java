package com.buukle.agent.capability.skill.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.buukle.agent.capability.skill.dtvo.vo.HubPublishStateVO;
import com.buukle.agent.capability.skill.dtvo.vo.HubSkillVO;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;

import java.util.List;

/**
 * Two-level Skill Hub: publish from a local skill into the platform or enterprise library,
 * browse visible hub entries, follow without copying, or install a private copy.
 */
public interface SkillHubService {

    /**
     * Publish (or re-publish) one local skill into the platform or enterprise hub.
     *
     * <p>Each call bumps the hub version by one, even when the content is identical or when the
     * author restored older content.
     */
    HubSkillVO publish(Long skillId, String publishScope);

    /** Entry point without explicit scope: resolves the publish target from the current tenant context. */
    default HubSkillVO publish(Long skillId) {
        return publish(skillId, null);
    }

    /**
     * Withdraw the hub entry published from a local skill. Installed copies keep their snapshot
     * but stop auto-updating from the withdrawn source.
     */
    void withdraw(Long skillId);

    /** Publish state of one local skill (used for the "my skills" badges). */
    HubPublishStateVO publishState(Long skillId);

    /** Hub entries visible to the current tenant (platform + its enterprise root). */
    IPage<HubSkillVO> pageHubSkills(int page, int size, String keyword);

    /** Hub entries filtered by explicit hub scope (PLATFORM / ENTERPRISE). */
    default IPage<HubSkillVO> pageHubSkills(int page, int size, String keyword, String scopeKind) {
        return pageHubSkills(page, size, keyword);
    }

    /** One hub entry with its definition, when it is visible to the current tenant. */
    HubSkillVO getHub(Long hubId);

    /** Hub entries the current user follows. */
    List<HubSkillVO> listFollowed();

    /** Subscribe to a hub entry without creating a local copy. */
    void follow(Long hubId);

    /** Remove the subscription; installed copies and instance bindings are unaffected. */
    void unfollow(Long hubId);

    /** Install a hub entry as a local copy; {@code autoUpdate} keeps it aligned with the hub. */
    SkillVO install(Long hubId, Boolean autoUpdate);

    /** Administrator takedown of a hub entry (platform or enterprise governance). */
    void takedown(Long hubId);
}
