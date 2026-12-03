package com.buukle.agent.runtime.orchestration.dtvo.dto;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

@Data
public class ResolveToolApprovalDTO implements Serializable {
    private List<ApprovalDecisionDTO> decisions;
}
