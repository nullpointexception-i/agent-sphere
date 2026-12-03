package com.buukle.agent.superagent.dtvo.dto;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

@Data
public class ResolveApprovalDTO implements Serializable {

    @NotEmpty
    @Valid
    private List<ApprovalDecisionDTO> decisions;
}
