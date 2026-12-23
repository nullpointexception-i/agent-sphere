package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

@Data
public class InstanceVO implements Serializable {
    private Long id;
    private String name;
    private String description;
    private String systemPrompt;
    /** True when systemPrompt is the built-in Group Router default echoed for display/editing. */
    private Boolean systemPromptDefaulted;
    /** Built-in Group Router default prompt (GROUP_ROUTER only); used by the "restore default" action. */
    private String defaultSystemPrompt;
    private Long modelRouteId;
    private String customInstructions;
    private String image;
    private String status;
    private String businessType;
    /** Owning tenant. Task creation inherits it so runtime tenant scoping can still see the instance. */
    private Long tenantId;

    /** Whether the console site may start/continue sessions (V89). */
    private Boolean allowConsoleSession;

    /** Whether the embedded widget may start/continue sessions (V89). */
    private Boolean allowWidgetSession;
    /** Maximum loop count for a single run (NULL = not configured, use the system default). */
    private Integer maxLoopCount;
    private String completionProtocol;
    /** CHAT / GROUP_ROUTER / ROUTER / WORKER / WATCHDOG。 */
    private String instanceRole;
    /** ASSISTANT (ordinary) or SCENE (application scene owned, hidden from generic lists). */
    private String usageKind;
    /** Owning application id for scene-owned instances. */
    private Long managedApplicationId;
    /** Owning scene id for scene-owned instances. */
    private Long managedSceneId;
    /** USER: private to the owner; ENTERPRISE: enterprise shared; PLATFORM: platform shared exception. */
    private String ownerScope;
    /** Sampling/request parameter JSON configuration (NULL = not configured). */
    private String config;
    /** Instance-level active-run input mode override: APPEND / INTERRUPT; null inherits user preference/default. */
    private String activeInputMode;
    private String createdAt;
    private String createdBy;
    private String updatedBy;
    private String updatedAt;
}
