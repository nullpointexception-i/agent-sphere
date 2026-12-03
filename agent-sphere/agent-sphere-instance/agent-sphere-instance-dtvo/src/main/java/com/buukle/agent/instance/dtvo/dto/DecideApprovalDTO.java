package com.buukle.agent.instance.dtvo.dto;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Approve or deny a desktop-local approval from the web console. */
@Data
public class DecideApprovalDTO implements Serializable {
    private List<ApprovalDecisionDTO> decisions;
    /** APPROVED / DENIED / CANCELLED. */
    private String status;
}
