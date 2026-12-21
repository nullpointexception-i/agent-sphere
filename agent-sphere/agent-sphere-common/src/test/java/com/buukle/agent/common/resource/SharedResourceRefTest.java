package com.buukle.agent.common.resource;

import com.buukle.agent.common.constant.ResourceScope;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SharedResourceRefTest {

    private static final Long RESOURCE_ID = 42L;
    private static final Long TENANT_ID = 2L;
    private static final Long ENTERPRISE_ID = 2L;
    private static final String USERNAME = "alice";

    @Test
    void classifiesPersonalAndEnterpriseScopes() {
        SharedResourceRef personal = new SharedResourceRef(
                SharedResourceType.MODEL_ROUTE, RESOURCE_ID, ResourceScope.USER,
                TENANT_ID, ENTERPRISE_ID, USERNAME);
        SharedResourceRef enterprise = new SharedResourceRef(
                SharedResourceType.MODEL_ROUTE, RESOURCE_ID, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ID, USERNAME);

        assertTrue(personal.isPersonal());
        assertFalse(personal.isEnterpriseShared());
        assertFalse(enterprise.isPersonal());
        assertTrue(enterprise.isEnterpriseShared());
    }

    @Test
    void validatesRequiredResourceIdentity() {
        assertThrows(IllegalArgumentException.class, () -> new SharedResourceRef(
                null, RESOURCE_ID, ResourceScope.USER, TENANT_ID, ENTERPRISE_ID, USERNAME));
        assertThrows(IllegalArgumentException.class, () -> new SharedResourceRef(
                SharedResourceType.INSTANCE, null, ResourceScope.USER,
                TENANT_ID, ENTERPRISE_ID, USERNAME));
    }

    @Test
    void identifiesCapabilityResourceTypes() {
        assertTrue(SharedResourceType.CAPABILITY_MCP.isCapability());
        assertTrue(SharedResourceType.CAPABILITY_SKILL.isCapability());
        assertTrue(SharedResourceType.CAPABILITY_CLI.isCapability());
        assertFalse(SharedResourceType.INSTANCE.isCapability());
        assertFalse(SharedResourceType.MODEL_ROUTE.isCapability());
        assertFalse(SharedResourceType.MODEL_PROVIDER.isCapability());
    }
}
