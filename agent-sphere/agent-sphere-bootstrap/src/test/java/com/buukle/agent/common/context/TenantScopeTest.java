package com.buukle.agent.common.context;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TenantScopeTest {

    @BeforeEach
    @AfterEach
    void clearScopes() {
        OrgScopeHolder.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void emptyScopeIsEmptyAndSelfOnly() {
        TenantScope scope = TenantScope.empty(7L, "alice");
        assertTrue(scope.isEmptyScope());
        assertTrue(scope.selfOnly());
        assertEquals(Set.of(), scope.visibleTenantIds());
        assertEquals(Set.of(), scope.manageableTenantIds());
    }

    @Test
    void tenantOnlyScopeIsLimitedToOneTenant() {
        TenantScope scope = TenantScope.tenantOnly(2L, "alice");
        assertEquals(2L, scope.currentTenantId());
        assertTrue(scope.visibleTo(2L));
        assertFalse(scope.visibleTo(3L));
        assertFalse(scope.selfOnly());
    }

    @Test
    void tenantScopeCarriesTenantTreeMetadataAndPreservesItOnSelfOnlyOverride() {
        TenantScope scope = new TenantScope(
                7L, "alice", 15L, Set.of(15L, 16L), true, Set.of(15L, 16L), true,
                "ORGANIZATION", 2L, "/1/2/15/", 2);
        assertTrue(scope.isOrganization());
        assertEquals(2L, scope.enterpriseId());
        assertEquals("/1/2/15/", scope.path());
        assertEquals(2, scope.depth());

        TenantScope widened = scope.withSelfOnly(false);
        assertFalse(widened.selfOnly());
        assertEquals("ORGANIZATION", widened.tenantKind());
        assertEquals(2L, widened.enterpriseId());
        assertEquals("/1/2/15/", widened.path());
        assertEquals(2, widened.depth());
    }

    @Test
    void inheritedOwnerOrderPrefersNearestOrganizationThroughMultiLevelPath() {
        TenantScopeHolder.start(new TenantScope(
                7L, "alice", 15L, Set.of(15L), true, Set.of(15L), true,
                "ORGANIZATION", 2L, "/1/2/10/15/", 3));
        org.junit.jupiter.api.Assertions.assertEquals(
                java.util.List.of(15L, 10L, 2L, 1L),
                ResourceScopeContext.inheritedOwnerOrder());
    }

    @Test
    void orgScopeDerivesFromTenantScopeAndKeepsInheritedOwners() {
        TenantScope scope = new TenantScope(
                7L, "alice", 15L, Set.of(15L, 16L), false, Set.of(15L), true,
                "ORGANIZATION", 2L, "/1/2/15/", 2);
        OrgScope orgScope = OrgScope.from(scope, List.of(15L, 2L, 1L));
        assertEquals(2L, orgScope.enterpriseId());
        assertEquals(15L, orgScope.currentOrgId());
        assertEquals("/1/2/15/", orgScope.orgPath());
        assertEquals(Set.of(15L, 16L), orgScope.visibleOrgIds());
        assertEquals(Set.of(15L), orgScope.manageableOrgIds());
        assertEquals(Set.of(15L, 2L, 1L), orgScope.inheritedOwnerIds());
        assertTrue(orgScope.organization());
    }

    @Test
    void normalScopeExposesVisibleAndManageableSets() {
        TenantScope scope = new TenantScope(
                7L, "alice", 2L, Set.of(2L, 3L), false, Set.of(2L));
        assertTrue(scope.visibleTo(3L));
        assertTrue(scope.canManage(2L));
        assertFalse(scope.canManage(3L));
        assertFalse(scope.isEmptyScope());
    }
}
