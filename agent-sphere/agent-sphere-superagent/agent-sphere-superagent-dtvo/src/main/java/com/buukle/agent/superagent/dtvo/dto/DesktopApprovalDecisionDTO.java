package com.buukle.agent.superagent.dtvo.dto;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Device-side decision for a desktop-local approval. */
@Data
public class DesktopApprovalDecisionDTO implements Serializable {

    private List<ApprovalDecisionDTO> decisions;

    /** APPROVED / DENIED / EXPIRED / CANCELLED. */
    private String status;
}
