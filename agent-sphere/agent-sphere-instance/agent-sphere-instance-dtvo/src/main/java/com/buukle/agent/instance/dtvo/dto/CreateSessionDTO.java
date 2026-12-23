package com.buukle.agent.instance.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

@Data
public class CreateSessionDTO implements Serializable {
    @NotNull(message = "agentInstanceId can't be null")
    private Long agentInstanceId;
    @NotBlank(message = "title can't be blank")
    @Size(min = 1, max = 255)
    private String title;
    private Long overrideModelRouteId;
    /** CONSOLE / WIDGET / TASK / GROUP_ROUTER / PROJECT_ROUTER / ROUTER / WORKER / TRAINING / WATCHDOG; empty defaults to CONSOLE. */
    private String sessionType;
    private Long superAgentId;
    private Long threadId;
    /** Application scene that owns this session; null for ordinary assistant sessions. */
    private Long sceneId;
    private String createdBy;
    /** Desktop device used for local tools; null means auto-resolve. */
    private Long deviceConnectionId;
    /** Session-scoped metadata (project assistant stores projectId/requesterUserId here). */
    private String contextData;
    /** Parent Router session when this is a soft fork. */
    private Long parentSessionId;
    private String forkKind;
    private String forkState;
}
