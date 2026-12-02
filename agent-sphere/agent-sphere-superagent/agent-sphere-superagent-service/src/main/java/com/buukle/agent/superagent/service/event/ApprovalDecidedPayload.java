package com.buukle.agent.superagent.service.event;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Payload of the {@code approval_decided} notification sent to the owning device. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ApprovalDecidedPayload implements Serializable {

    private String approvalId;
    private String status;
}
