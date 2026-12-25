package com.buukle.agent.instance.spi;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface InstanceSpi {
    /** Display names for a batch of instance ids (single query, no per-row lookups). */
    KeyedList<Long, String> instanceNames(Collection<Long> ids);

    InstanceVO createInstance(CreateInstanceDTO dto);

    /** Internal provisioning hook: create an instance owned by another user (no controller exposure). */
    InstanceVO createManagedInstance(CreateInstanceDTO dto, String ownerUsername);

    /** Internal provisioning hook: create a scene-owned instance hidden from generic instance lists. */
    InstanceVO createSceneInstance(CreateInstanceDTO dto, String ownerUsername,
                                   Long applicationId, Long sceneId);

    /** Internal lifecycle hook: soft-delete an instance managed by the given scene. */
    void archiveSceneInstance(Long id, Long applicationId, Long sceneId);

    /** Repair ownership fields of an existing scene binding (idempotent). */
    void repairSceneInstanceOwnership(Long id, Long applicationId, Long sceneId);

    InstanceVO getInstance(Long id);

    /**
     * Internal cross-user read within the caller's tenant scope. Used by runtime/application
     * paths after caller/app membership has been validated (project assistant, scene instances).
     */
    InstanceVO getInstanceShared(Long id);

    InstanceVO updateInstance(Long id, CreateInstanceDTO dto);

    /** Targeted update: refresh a managed instance's system prompt without touching other columns. */
    void updateSystemPrompt(Long id, String systemPrompt);

    /** Targeted update: replace the instance-level sampling/request config without touching other columns. */
    void updateInstanceConfig(Long id, String config);

    void deleteInstance(Long id);

    void batchDeleteInstances(List<Long> ids);

    List<InstanceVO> listInstances(String keyword, LocalDateTime startTime, LocalDateTime endTime);

    IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime, LocalDateTime endTime);

    /**
     * Page instances filtered by role. {@code null}/blank means CHAT; {@code ALL} returns
     * every non system-managed instance.
     */
    IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime,
                                    LocalDateTime endTime, String instanceRole);

    /**
     * @param scope BUSINESS (default, excludes system resources) or SYSTEM
     *              (only tenant-owned instances; role defaults to ALL).
     */
    IPage<InstanceVO> pageInstances(int page, int size, String keyword, LocalDateTime startTime,
                                    LocalDateTime endTime, String instanceRole, String scope);

    /** The tenant's current GROUP_ROUTER instance, or null. */
    InstanceVO findCurrentGroupRouter(Long tenantId);
    /** A tenant-scoped instance by role (CHAT / GROUP_ROUTER / PROJECT_ROUTER ...), or null. */
    InstanceVO findByRole(String role);

    /**
     * Chat instances eligible as an application-scene binding candidate.
     *
     * @param ownerScope TENANT or USER
     * @param ownerUsername for USER scope, the application owner; ignored for TENANT
     */
    List<InstanceVO> listChatInstances(String ownerScope, String ownerUsername);

    /** Idempotently provision the tenant-level PROJECT_ROUTER; null when no model route exists. */
    InstanceVO ensureProjectRouter(Long tenantId);

    List<InstanceVO> listLatestNInstances(int n);

    InstanceVO setModelRoute(Long id, Long modelRouteId);
}
