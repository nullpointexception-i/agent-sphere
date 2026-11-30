package com.buukle.agent.superagent.dtvo.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.io.Serializable;

/** Persist a desktop-local approval in the unified approval table. */
@Data
public class DesktopApprovalCreateDTO implements Serializable {

    @NotNull
    private Long runId;

    private String toolCallsJson;

    /** ONCE / RUN / SESSION / ALWAYS. */
    private String scope;

    private Integer expiresInSec;
}
