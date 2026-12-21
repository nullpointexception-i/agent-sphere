package com.buukle.agent.capability.skill.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.buukle.agent.capability.skill.domain.CapabilitySkill;
import com.buukle.agent.capability.skill.dtvo.enums.SkillSyncOutcome;
import com.buukle.agent.capability.skill.spi.CapabilitySkillSpi;

public interface CapabilitySkillService extends IService<CapabilitySkill>, CapabilitySkillSpi {

    /**
     * Sync one installed copy from its hub snapshot and return the <b>specific outcome</b>
     * (including the skip reason).
     *
     * <p>The hub snapshot itself is never modified. On success the copy records the new
     * {@code origin_version}, {@code synced_at} and {@code synced_from_version}; the conditional
     * UPDATE on {@code origin_version} is the optimistic lock against concurrent syncs.
     *
     * @param copy installed copy (hub_skill_id non-null, auto_update=true)
     */
    SkillSyncOutcome syncWithOutcome(CapabilitySkill copy);

    /**
     * Sync one installed copy from its origin version (use this when only success/failure matters).
     *
     * @deprecated Too coarse: a skip cannot be attributed to a cause. Use {@link #syncWithOutcome}.
     */
    @Deprecated
    boolean syncFromOrigin(CapabilitySkill copy);

    /**
     * Stops auto-update on all installed copies that follow a withdrawn or taken-down hub entry
     * without touching their snapshotted content. Runs across tenants because copies live in the
     * installer's tenant, not in the hub owner's tenant.
     */
    void stopAutoUpdateForHub(Long hubSkillId, Long sourceSkillId, String operator);
}
