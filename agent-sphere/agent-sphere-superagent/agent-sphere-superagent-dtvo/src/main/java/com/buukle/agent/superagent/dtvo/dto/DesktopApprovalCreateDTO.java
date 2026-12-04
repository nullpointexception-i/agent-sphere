package com.buukle.agent.superagent.dtvo.dto;

import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Persist a desktop-local approval in the unified approval table. */
@Data
public class DesktopApprovalCreateDTO implements Serializable {

    @NotNull
    private Long runId;

    private List<ApprovalToolCallDTO> toolCalls;

    /** ONCE / RUN / SESSION / ALWAYS. */
    private String scope;

    private Integer expiresInSec;
}
