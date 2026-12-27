package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.capability.skill.domain.CapabilitySkill;
import com.buukle.agent.capability.skill.domain.CapabilitySkillFollow;
import com.buukle.agent.capability.skill.domain.CapabilitySkillHub;
import com.buukle.agent.capability.skill.dtvo.vo.HubPublishStateVO;
import com.buukle.agent.capability.skill.dtvo.vo.HubSkillVO;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;
import com.buukle.agent.capability.skill.exception.CapabilitySkillErrorCode;
import com.buukle.agent.capability.skill.repository.SkillFollowMapper;
import com.buukle.agent.capability.skill.repository.SkillHubMapper;
import com.buukle.agent.capability.skill.service.CapabilitySkillService;
import com.buukle.agent.capability.skill.service.converter.CapabilitySkillConverter;
import com.buukle.agent.capability.skill.service.impl.SkillHubServiceImpl;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Two-level Skill Hub: visibility, personal ownership, publish/install/withdraw/governance. */
@ExtendWith(MockitoExtension.class)
class SkillHubV2ServiceTest {

    private static final String USERNAME = "alice";
    private static final long USER_ID = 7L;

    @Mock
    CapabilitySkillService skillService;
    @Mock
    SkillHubMapper hubMapper;
    @Mock
    SkillFollowMapper followMapper;
    @Mock
    TenantScopeSpi tenantScopeSpi;

    SkillHubServiceImpl service;

    @BeforeEach
    void setUp() {
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilitySkill.class);
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilitySkillHub.class);
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilitySkillFollow.class);
        service = new SkillHubServiceImpl(skillService, hubMapper, followMapper,
                tenantScopeSpi, new CapabilitySkillConverter());
        AuthContext.setUsername(USERNAME);
        AuthContext.setUserId(USER_ID);
        TenantContext.set(2L);
        org.mockito.Mockito.lenient().when(tenantScopeSpi.ancestorTenantIds(2L)).thenReturn(List.of(2L, 1L));
        org.mockito.Mockito.lenient().when(tenantScopeSpi.ancestorTenantIds(10L)).thenReturn(List.of(10L, 2L, 1L));
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    private CapabilitySkill skill(Long id, String name, String createdBy, int version) {
        return skill(id, name, createdBy, version, 2L);
    }

    private CapabilitySkill skill(Long id, String name, String createdBy, int version, Long tenantId) {
        CapabilitySkill s = new CapabilitySkill();
        s.setId(id);
        s.setTenantId(tenantId);
        s.setName(name);
        s.setDescription("d");
        s.setDefinition("{}");
        s.setStatus("ENABLED");
        s.setCreatedBy(createdBy);
        s.setVersion(version);
        return s;
    }

    private CapabilitySkillHub hub(Long id, int version, int sourceVersion) {
        CapabilitySkillHub h = new CapabilitySkillHub();
        h.setId(id);
        h.setTenantId(2L);
        h.setScopeKind(ResourceScope.ENTERPRISE);
        h.setSourceSkillId(10L);
        h.setName("shared");
        h.setDescription("d");
        h.setDefinition("{}");
        h.setVersion(version);
        h.setSourceVersion(sourceVersion);
        h.setInstallCount(0);
        h.setFollowCount(0);
        h.setCreatedBy("bob");
        h.setPublisherUserId(99L);
        return h;
    }

    private void givenEmptyEnrichment() {
        org.mockito.Mockito.lenient().when(followMapper.selectList(any())).thenReturn(List.of());
        org.mockito.Mockito.lenient().when(skillService.list(any(Wrapper.class))).thenReturn(List.of());
        org.mockito.Mockito.lenient().when(skillService.listByIds(any())).thenReturn(List.of());
    }

    private void startEnterpriseScope(Long tenantId, boolean withAdminPermission) {
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, tenantId, Set.of(tenantId),
                true, Set.of(tenantId), false, TenantKind.ENTERPRISE, tenantId, "/1/" + tenantId + "/", 1));
        TenantContext.set(tenantId);
        if (withAdminPermission) {
            AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        }
    }

    private void startOrganizationScope(Long tenantId, Long enterpriseRootId, boolean withAdminPermission) {
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, tenantId, Set.of(tenantId),
                true, Set.of(tenantId), false, TenantKind.ORGANIZATION, enterpriseRootId,
                "/1/" + enterpriseRootId + "/" + tenantId + "/", 2));
        TenantContext.set(tenantId);
        if (withAdminPermission) {
            AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        }
    }

    private void startPlatformScope() {
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, TenantKind.PLATFORM_TENANT_ID,
                Set.of(TenantKind.PLATFORM_TENANT_ID), true, Set.of(TenantKind.PLATFORM_TENANT_ID),
                false, TenantKind.PLATFORM, null, "/" + TenantKind.PLATFORM_TENANT_ID + "/", 0));
        TenantContext.set(TenantKind.PLATFORM_TENANT_ID);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
    }

    @Test
    void publish_firstTime_createsEnterpriseHubVersionOne() {
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 3));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilitySkillHub.class))).willReturn(1);
        givenEmptyEnrichment();

        HubSkillVO vo = service.publish(10L);

        ArgumentCaptor<CapabilitySkillHub> captor = ArgumentCaptor.forClass(CapabilitySkillHub.class);
        verify(hubMapper).insert(captor.capture());
        CapabilitySkillHub saved = captor.getValue();
        assertEquals(1, saved.getVersion());
        assertEquals(3, saved.getSourceVersion());
        assertEquals(2L, saved.getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, saved.getScopeKind());
        assertEquals(10L, saved.getSourceSkillId());
        assertEquals(USER_ID, saved.getPublisherUserId());
        assertEquals(1, vo.getVersion());
    }

    @Test
    void publish_again_alwaysIncrementsVersion() {
        CapabilitySkillHub existing = hub(5L, 1, 3);
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 3));
        given(hubMapper.selectOne(any())).willReturn(existing);
        given(hubMapper.updateById(any(CapabilitySkillHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L);

        ArgumentCaptor<CapabilitySkillHub> captor = ArgumentCaptor.forClass(CapabilitySkillHub.class);
        verify(hubMapper).updateById(captor.capture());
        assertEquals(2, captor.getValue().getVersion());
        verify(hubMapper, never()).insert(any(CapabilitySkillHub.class));
    }

    @Test
    void publish_otherUsersSkill_forbiddenEvenForAdmin() {
        AuthContext.setSuperAdmin(true);
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", "bob", 3));

        org.junit.jupiter.api.Assertions.assertThrows(BizException.class, () -> service.publish(10L));
        verify(hubMapper, never()).insert(any(CapabilitySkillHub.class));
    }

    @Test
    void publish_platformScope_ordinaryUser_forbidden() {
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 3));

        BizException error = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.PLATFORM));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilitySkillHub.class));
    }

    @Test
    void publish_platformScope_platformAdmin_createsPlatformHub() {
        startPlatformScope();
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 1, 1L));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilitySkillHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, ResourceScope.PLATFORM);

        ArgumentCaptor<CapabilitySkillHub> captor = ArgumentCaptor.forClass(CapabilitySkillHub.class);
        verify(hubMapper).insert(captor.capture());
        assertEquals(ResourceScope.PLATFORM, captor.getValue().getScopeKind());
        assertEquals(TenantKind.PLATFORM_TENANT_ID, captor.getValue().getTenantId());
    }

    @Test
    void publish_organizationUser_resolvesEnterpriseRootHub() {
        startOrganizationScope(10L, 2L, false);
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 1, 10L));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilitySkillHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, ResourceScope.ENTERPRISE);

        ArgumentCaptor<CapabilitySkillHub> captor = ArgumentCaptor.forClass(CapabilitySkillHub.class);
        verify(hubMapper).insert(captor.capture());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getScopeKind());
        assertEquals(2L, captor.getValue().getTenantId());
    }

    @Test
    void publish_organizationOrLegacyTenantScope_rejected() {
        startOrganizationScope(10L, 2L, false);
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 1, 10L));

        BizException orgError = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.ORGANIZATION));
        BizException legacyError = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.LEGACY_TENANT));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID.getCode(), orgError.getErrorCode());
        assertEquals(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID.getCode(), legacyError.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilitySkillHub.class));
    }

    @Test
    void install_createsCopyLinkedToHub() {
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 4, 4));
        given(skillService.count(any(Wrapper.class))).willReturn(0L);
        given(skillService.save(any())).willReturn(true);
        given(hubMapper.update(org.mockito.ArgumentMatchers.<CapabilitySkillHub>isNull(), any(Wrapper.class))).willReturn(1);

        SkillVO vo = service.install(5L, true);

        ArgumentCaptor<CapabilitySkill> captor = ArgumentCaptor.forClass(CapabilitySkill.class);
        verify(skillService).save(captor.capture());
        CapabilitySkill copy = captor.getValue();
        assertEquals(10L, copy.getOriginSkillId());
        assertEquals(5L, copy.getHubSkillId());
        assertEquals(4, copy.getOriginVersion());
        assertTrue(copy.getAutoUpdate());
        assertEquals(USERNAME, copy.getCreatedBy());
        assertEquals(2L, copy.getTenantId());
        assertEquals("shared", vo.getName());
        assertEquals(4, vo.getSyncedFromVersion());
        // hub install counter
        verify(hubMapper).update(org.mockito.ArgumentMatchers.<CapabilitySkillHub>isNull(), any(Wrapper.class));
    }

    @Test
    void install_sameName_autoSuffix() {
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 4, 4));
        given(skillService.count(any(Wrapper.class))).willReturn(1L).willReturn(0L);
        given(skillService.save(any())).willReturn(true);
        given(hubMapper.update(org.mockito.ArgumentMatchers.<CapabilitySkillHub>isNull(), any(Wrapper.class))).willReturn(1);

        SkillVO vo = service.install(5L, true);

        assertEquals("shared (1)", vo.getName());
    }

    @Test
    void getHub_returnsDefinitionForDetail() {
        CapabilitySkillHub hub = hub(5L, 1, 1);
        hub.setDefinition("{\"promptTemplate\":\"do it\"}");
        given(hubMapper.selectById(5L)).willReturn(hub);
        givenEmptyEnrichment();

        HubSkillVO vo = service.getHub(5L);

        assertEquals("{\"promptTemplate\":\"do it\"}", vo.getDefinition());
        assertEquals("shared", vo.getName());
    }

    @Test
    void getHub_crossEnterpriseAndOrganizationScopes_invisible() {
        CapabilitySkillHub otherEnterprise = hub(5L, 1, 1);
        otherEnterprise.setTenantId(3L);
        given(hubMapper.selectById(5L)).willReturn(otherEnterprise);
        assertThrows(BizException.class, () -> service.getHub(5L));

        CapabilitySkillHub orgHub = hub(6L, 1, 1);
        orgHub.setScopeKind(ResourceScope.ORGANIZATION);
        given(hubMapper.selectById(6L)).willReturn(orgHub);
        assertThrows(BizException.class, () -> service.getHub(6L));
    }

    @Test
    void install_publisher_forbidden() {
        CapabilitySkillHub publisherHub = hub(5L, 4, 4);
        publisherHub.setPublisherUserId(USER_ID);
        given(hubMapper.selectById(5L)).willReturn(publisherHub);

        BizException error = assertThrows(BizException.class,
                () -> service.install(5L, false));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillService, never()).save(any());
    }

    @Test
    void follow_insertsSubscriptionAndCounts() {
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 1, 1));
        given(followMapper.selectOne(any())).willReturn(null);
        given(followMapper.insert(any(CapabilitySkillFollow.class))).willReturn(1);
        given(hubMapper.update(org.mockito.ArgumentMatchers.<CapabilitySkillHub>isNull(), any(Wrapper.class))).willReturn(1);

        service.follow(5L);

        ArgumentCaptor<CapabilitySkillFollow> captor = ArgumentCaptor.forClass(CapabilitySkillFollow.class);
        verify(followMapper).insert(captor.capture());
        assertEquals(USER_ID, captor.getValue().getUserId());
        assertEquals(5L, captor.getValue().getHubSkillId());
        assertEquals(2L, captor.getValue().getTenantId());
        // Follow never creates a local skill copy.
        verify(skillService, never()).save(any(CapabilitySkill.class));
    }

    @Test
    void pageHub_queriesVisiblePlatformAndEnterpriseOnly() {
        Page<CapabilitySkillHub> page = new Page<>(1, 10);
        page.setRecords(List.of(hub(5L, 1, 1)));
        page.setTotal(1);
        given(hubMapper.selectPage(any(), any())).willReturn(page);
        givenEmptyEnrichment();

        IPage<HubSkillVO> result = service.pageHubSkills(1, 10, null);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(hubMapper).selectPage(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("scope_kind"), "hub visibility must filter scope_kind: " + sql);
        assertTrue(sql.contains("tenant_id"), "hub visibility must filter tenant_id: " + sql);
        assertFalse(sql.contains("ORGANIZATION"), "organization hubs must not be read: " + sql);
        Object values = ((com.baomidou.mybatisplus.core.conditions.AbstractWrapper<?, ?, ?>)
                captor.getValue()).getParamNameValuePairs();
        assertTrue(values.toString().contains(ResourceScope.PLATFORM), values.toString());
        assertTrue(values.toString().contains(ResourceScope.ENTERPRISE), values.toString());
        assertEquals(1, result.getRecords().size());
        assertEquals(1, result.getRecords().get(0).getVersion());
        assertFalse(Boolean.TRUE.equals(result.getRecords().get(0).getFollowed()));
    }

    @Test
    void pageHub_organizationScopeFilter_throwsParamInvalid() {
        BizException error = assertThrows(BizException.class,
                () -> service.pageHubSkills(1, 10, null, ResourceScope.ORGANIZATION));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
    }

    @Test
    void withdraw_softDeletesHubAndStopsAutoUpdate() {
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 3));
        given(hubMapper.selectList(any())).willReturn(List.of(hub(5L, 2, 3)));

        service.withdraw(10L);

        verify(hubMapper).deleteById(5L);
        verify(skillService).stopAutoUpdateForHub(5L, 10L, USERNAME);
    }

    @Test
    void publishState_requiresPersonalOwnership() {
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", "bob", 3));

        assertThrows(BizException.class, () -> service.publishState(10L));
    }

    @Test
    void publishState_returnsHubVersionAndUnpublishedFlag() {
        given(skillService.getById(10L)).willReturn(skill(10L, "shared", USERNAME, 5));
        given(hubMapper.selectList(any())).willReturn(List.of(hub(5L, 2, 3)));

        HubPublishStateVO state = service.publishState(10L);

        assertTrue(state.getPublished());
        assertEquals(5L, state.getHubSkillId());
        assertEquals(2, state.getHubVersion());
        assertEquals(ResourceScope.ENTERPRISE, state.getScopeKind());
        assertTrue(state.getHasUnpublished());
    }

    @Test
    void takedown_enterpriseAdmin_succeeds() {
        startEnterpriseScope(2L, true);
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2, 3));

        service.takedown(5L);

        verify(hubMapper).deleteById(5L);
        verify(skillService).stopAutoUpdateForHub(5L, 10L, USERNAME);
    }

    @Test
    void takedown_ordinaryUser_forbidden() {
        startEnterpriseScope(2L, false);
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2, 3));

        BizException error = assertThrows(BizException.class, () -> service.takedown(5L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void takedown_organizationAdmin_forbidden() {
        startOrganizationScope(10L, 2L, true);
        given(hubMapper.selectById(5L)).willReturn(hub(5L, 2, 3));

        BizException error = assertThrows(BizException.class, () -> service.takedown(5L));

        assertEquals(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void isFollowedOrInstalled_acceptsFollowOrOwnedCopy() {
        given(followMapper.selectCount(any())).willReturn(1L);

        assertTrue(service.isFollowedOrInstalled(5L));

        given(followMapper.selectCount(any())).willReturn(0L);
        given(skillService.count(any(Wrapper.class))).willReturn(1L);

        assertTrue(service.isFollowedOrInstalled(5L));
    }

    @Test
    void isFollowedOrInstalled_rejectsWhenNeitherFollowedNorInstalled() {
        given(followMapper.selectCount(any())).willReturn(0L);
        given(skillService.count(any(Wrapper.class))).willReturn(0L);

        assertFalse(service.isFollowedOrInstalled(5L));
    }

    @Test
    void runtimeHub_crossEnterpriseReturnsNullAndPlatformIsVisible() {
        CapabilitySkillHub platformHub = hub(5L, 1, 1);
        platformHub.setScopeKind(ResourceScope.PLATFORM);
        platformHub.setTenantId(TenantKind.PLATFORM_TENANT_ID);
        given(hubMapper.selectById(5L)).willReturn(platformHub);

        SkillVO platform = service.getHubSkill(5L);
        assertEquals(5L, platform.getId());

        CapabilitySkillHub otherEnterprise = hub(6L, 1, 1);
        otherEnterprise.setTenantId(3L);
        given(hubMapper.selectById(6L)).willReturn(otherEnterprise);
        assertNull(service.getHubSkill(6L));

        CapabilitySkillHub orgHub = hub(7L, 1, 1);
        orgHub.setScopeKind(ResourceScope.ORGANIZATION);
        given(hubMapper.selectById(7L)).willReturn(orgHub);
        assertNull(service.getHubSkill(7L));
    }
}
