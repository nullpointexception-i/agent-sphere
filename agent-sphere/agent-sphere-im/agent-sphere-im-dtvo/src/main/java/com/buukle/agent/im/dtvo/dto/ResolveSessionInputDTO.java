package com.buukle.agent.im.dtvo.dto;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Per-call decisions for a Router tool-approval card. */
@Data
public class ResolveSessionInputDTO implements Serializable {
    @NotEmpty(message = "decisions is required")
    @Valid
    private List<ApprovalDecisionDTO> decisions;
}
