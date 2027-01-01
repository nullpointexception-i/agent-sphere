package com.buukle.agent.application.domain;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class BizApplicationSigning {
    private Long applicationId;
    private String serviceName;
    private String status;
    private String hmacCiphertext;
    private long revision;
    private String updatedBy;
}
