package com.buukle.agent.common.context;

import com.buukle.agent.common.constant.TenantKind;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TenantScopeFactoryTest {

    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 10L;
    private static final String USERNAME = "alice";
    private static final String ENTERPRISE_PATH = "/1/2/";
    private static final String ORGANIZATION_PATH = "/1/2/10/";
    private static final int ENTERPRISE_DEPTH = 1;
    private static final int ORGANIZATION_DEPTH = 2;

    @BeforeEach
    @AfterEach
    void clearScopes() {
        TenantScopeHolder.clear();
        TenantContext.clear();
        TenantUtil.stop();
    }

    @Test
    void tenantOnlyWithMetadataCarriesCompleteTenantTree() {
        TenantScope scope = TenantScope.tenantOnly(
                ORGANIZATION_ID, USERNAME, TenantKind.ORGANIZATION,
                ENTERPRISE_ID, ORGANIZATION_PATH, ORGANIZATION_DEPTH);

        assertEquals(ORGANIZATION_ID, scope.currentTenantId());
        assertEquals(USERNAME, scope.username());
        assertEquals(Set.of(ORGANIZATION_ID), scope.visibleTenantIds());
        assertEquals(Set.of(ORGANIZATION_ID), scope.manageableTenantIds());
        assertEquals(TenantKind.ORGANIZATION, scope.tenantKind());
        assertEquals(ENTERPRISE_ID, scope.rootEnterpriseId());
        assertEquals(ENTERPRISE_ID, scope.enterpriseId());
        assertEquals(ORGANIZATION_PATH, scope.path());
        assertEquals(ORGANIZATION_DEPTH, scope.depth());
        assertFalse(scope.selfOnly());
        assertFalse(scope.subtreeVisible());
        assertTrue(scope.isOrganization());
        assertTrue(scope.visibleTo(ORGANIZATION_ID));
        assertFalse(scope.visibleTo(ENTERPRISE_ID));
    }

    @Test
    void tenantOnlyWithMetadataNormalizesTenantKind() {
        TenantScope scope = TenantScope.tenantOnly(
                ORGANIZATION_ID, USERNAME, " organization ",
                ENTERPRISE_ID, ORGANIZATION_PATH, ORGANIZATION_DEPTH);

        assertEquals(TenantKind.ORGANIZATION, scope.tenantKind());
    }

    @Test
    void tenantOnlyWithMetadataDefaultsRootEnterpriseForEnterpriseTenant() {
        TenantScope scope = TenantScope.tenantOnly(
                ENTERPRISE_ID, USERNAME, TenantKind.ENTERPRISE,
                null, ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        assertEquals(ENTERPRISE_ID, scope.currentTenantId());
        assertEquals(ENTERPRISE_ID, scope.rootEnterpriseId());
        assertTrue(scope.isEnterprise());
    }

    @Test
    void tenantOnlyWithMetadataKeepsOrganizationWithoutRootEnterpriseIncomplete() {
        TenantScope scope = TenantScope.tenantOnly(
                ORGANIZATION_ID, USERNAME, TenantKind.ORGANIZATION,
                null, ORGANIZATION_PATH, ORGANIZATION_DEPTH);

        assertNull(scope.rootEnterpriseId());
        assertTrue(scope.isOrganization());
    }

    @Test
    void tenantOnlyWithMetadataNullTenantReturnsEmptyScope() {
        TenantScope scope = TenantScope.tenantOnly(
                null, USERNAME, TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        assertTrue(scope.isEmptyScope());
        assertTrue(scope.selfOnly());
        assertNull(scope.currentTenantId());
    }

    @Test
    void withTenantMetadataPreservesVisibilityAndFlags() {
        TenantScope original = new TenantScope(
                7L, USERNAME, ORGANIZATION_ID, Set.of(ORGANIZATION_ID, ENTERPRISE_ID),
                true, Set.of(ORGANIZATION_ID), true);

        TenantScope enriched = original.withTenantMetadata(
                TenantKind.ORGANIZATION, ENTERPRISE_ID,
                ORGANIZATION_PATH, ORGANIZATION_DEPTH);

        assertEquals(original.userId(), enriched.userId());
        assertEquals(original.username(), enriched.username());
        assertEquals(original.currentTenantId(), enriched.currentTenantId());
        assertEquals(original.visibleTenantIds(), enriched.visibleTenantIds());
        assertEquals(original.manageableTenantIds(), enriched.manageableTenantIds());
        assertEquals(original.selfOnly(), enriched.selfOnly());
        assertEquals(original.subtreeVisible(), enriched.subtreeVisible());
        assertEquals(TenantKind.ORGANIZATION, enriched.tenantKind());
        assertEquals(ENTERPRISE_ID, enriched.rootEnterpriseId());
        assertEquals(ORGANIZATION_PATH, enriched.path());
        assertEquals(ORGANIZATION_DEPTH, enriched.depth());
    }

    @Test
    void withTenantMetadataKeepsExistingRootWhenNotProvided() {
        TenantScope original = new TenantScope(
                7L, USERNAME, ENTERPRISE_ID, Set.of(ENTERPRISE_ID),
                false, Set.of(ENTERPRISE_ID), false,
                TenantKind.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        TenantScope enriched = original.withTenantMetadata(
                TenantKind.ENTERPRISE, null, ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        assertEquals(ENTERPRISE_ID, enriched.rootEnterpriseId());
    }
}
