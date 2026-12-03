package com.buukle.agent.superagent.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** One tool-approval decision carried by a router approval card. */
@Data
public class ApprovalDecisionDTO implements Serializable {

    private String callId;
    private String decision;
}
