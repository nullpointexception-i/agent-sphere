package com.buukle.agent.superagent.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Device-side decision for a desktop-local approval. */
@Data
public class DesktopApprovalDecisionDTO implements Serializable {

    private String decisionsJson;

    /** APPROVED / DENIED / EXPIRED / CANCELLED. */
    private String status;
}
