package com.buukle.agent.sso.exception;

import com.buukle.agent.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum SsoErrorCode implements ErrorCode {
    PROVIDER_NOT_FOUND("S0001", "Identity provider not found", "Check the identity provider code"),
    PROVIDER_NOT_ENABLED("S0002", "Identity provider is disabled", "Ask an administrator to enable it"),
    AUTHORIZE_INVALID("S0003", "Invalid authorization request", "Start the login flow again"),
    STATE_MISMATCH("S0004", "Authorization state mismatch", "Start the login flow again"),
    TOKEN_EXCHANGE_FAILED("S0005", "Token exchange failed", "Retry later"),
    ID_TOKEN_INVALID("S0006", "ID token validation failed", "Log in again"),
    OTC_INVALID("S0007", "Login credential has expired", "Log in again"),
    PROVISION_FAILED("S0008", "User provisioning failed", "Retry later"),
    PROVIDER_CODE_EXISTS("S0009", "Identity provider code already exists", "Choose a different identity provider code"),
    CONNECTION_FAILED("S0010", "Connection test failed", "Check the identity provider configuration"),
    DEFAULT_ROLE_SCOPE_INVALID("S0011", "Default role does not belong to the provider tenant",
            "Choose a role from this identity provider's tenant"),
    TENANT_SCOPE_INVALID("S0012", "Identity provider tenant must be an active enterprise",
            "Choose an active enterprise"),
    DEFAULT_ORG_SCOPE_INVALID("S0013", "Default organization does not belong to the provider enterprise",
            "Choose an organization in the enterprise"),
    ENTERPRISE_SCOPE_REQUIRED("S0014", "Enterprise context is required for this identity provider",
            "Switch to an enterprise context"),
    ENTERPRISE_SCOPE_DENIED("S0015", "Identity provider is outside your enterprise scope",
            "Choose an identity provider in your enterprise");

    private final String code;
    private final String message;
    private final String userTip;

    @Override
    public String namespace() {
        return "sso";
    }
}