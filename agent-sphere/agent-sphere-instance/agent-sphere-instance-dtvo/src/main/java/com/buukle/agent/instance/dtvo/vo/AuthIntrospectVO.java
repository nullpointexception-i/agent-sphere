package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Identity claims returned to trusted internal services by the introspection endpoint. */
@Data
public class AuthIntrospectVO implements Serializable {

    private boolean active;
    private Long userId;
    private String username;
    private Long tenantId;
    private String tenantCode;
    private String tenantStatus;
    private List<String> roles;
    private String expiresAt;
}
