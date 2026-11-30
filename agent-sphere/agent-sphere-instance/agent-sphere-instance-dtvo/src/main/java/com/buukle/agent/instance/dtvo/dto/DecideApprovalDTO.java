package com.buukle.agent.instance.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Approve or deny a desktop-local approval from the web console. */
@Data
public class DecideApprovalDTO implements Serializable {
    private String decisionsJson;
    /** APPROVED / DENIED / CANCELLED. */
    private String status;
}
