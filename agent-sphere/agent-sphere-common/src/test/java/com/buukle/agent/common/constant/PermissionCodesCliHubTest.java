package com.buukle.agent.common.constant;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PermissionCodesCliHubTest {

    @Test
    void cliHubPermissionsUseStablePersistedCodes() {
        assertEquals("capability:cli:publish", PermissionCodes.CAPABILITY_CLI_PUBLISH);
        assertEquals("capability:cli:install", PermissionCodes.CAPABILITY_CLI_INSTALL);
    }
}
