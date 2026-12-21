package com.buukle.agent.capability.cli;

import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.domain.CapabilityCliFollow;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import com.buukle.agent.capability.cli.dtvo.constants.CliConstants;
import com.buukle.agent.capability.cli.dtvo.enums.CliCapabilityEnum;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubCliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubPublishStateVO;
import com.buukle.agent.capability.cli.exception.CapabilityCliErrorCode;
import com.buukle.agent.capability.cli.repository.CliFollowMapper;
import com.buukle.agent.capability.cli.repository.CliHubMapper;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.capability.cli.service.converter.CapabilityCliConverter;
import com.buukle.agent.capability.cli.service.impl.CapabilityCliHubServiceImpl;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import org.apache.ibatis.builder.MapperBuilderAssistant;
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
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** CLI Hub behavior: publish scopes, visibility, follow, install, withdraw and publish state. */
@ExtendWith(MockitoExtension.class)
class CapabilityCliHubServiceImplTest {

    private static final Long USER_ID = 7L;
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 10L;

    @Mock
    private CapabilityCliService cliService;
    @Mock
    private CliHubMapper hubMapper;
    @Mock
    private CliFollowMapper followMapper;
    @Mock
    private TenantScopeSpi tenantScopeSpi;

    private CapabilityCliHubServiceImpl service;

    @BeforeEach
    void setUp() {
        com.baomidou.mybatisplus.core.MybatisConfiguration cfg =
                new com.baomidou.mybatisplus.core.MybatisConfiguration();
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCli.class);
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCliHub.class);
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCliFollow.class);
        service = new CapabilityCliHubServiceImpl(cliService, hubMapper, followMapper,
                tenantScopeSpi, new CapabilityCliConverter());
        AuthContext.setUsername("alice");
        AuthContext.setUserId(USER_ID);
        AuthContext.setPermissions(Set.of(PermissionCodes.CAPABILITY_CLI_PUBLISH,
                PermissionCodes.CAPABILITY_CLI_INSTALL));
        TenantUtil.start("alice");
        startEnterpriseScope();
        lenient().when(tenantScopeSpi.ancestorTenantIds(ENTERPRISE_ID))
                .thenReturn(List.of(ENTERPRISE_ID, TenantKind.PLATFORM_TENANT_ID));
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
        TenantUtil.stop();
    }

    private void startEnterpriseScope() {
        TenantScopeHolder.start(new TenantScope(USER_ID, "alice", ENTERPRISE_ID,
                Set.of(ENTERPRISE_ID), false, Set.of(ENTERPRISE_ID), false,
                TenantKind.ENTERPRISE, ENTERPRISE_ID, "/1/2/", 1));
        TenantContext.set(ENTERPRISE_ID);
    }

    private void startOrganizationScope() {
        TenantScopeHolder.start(new TenantScope(USER_ID, "alice", ORGANIZATION_ID,
                Set.of(ORGANIZATION_ID), false, Set.of(ORGANIZATION_ID), false,
                TenantKind.ORGANIZATION, ENTERPRISE_ID, "/1/2/10/", 2));
        TenantContext.set(ORGANIZATION_ID);
    }

    private void startPlatformScope() {
        TenantScopeHolder.start(new TenantScope(USER_ID, "alice", TenantKind.PLATFORM_TENANT_ID,
                Set.of(TenantKind.PLATFORM_TENANT_ID), false, Set.of(TenantKind.PLATFORM_TENANT_ID),
                false, TenantKind.PLATFORM, null, "/1/", 0));
        TenantContext.set(TenantKind.PLATFORM_TENANT_ID);
    }

    private CapabilityCli cli(Long id, String createdBy, Long tenantId, int version) {
        CapabilityCli cli = new CapabilityCli();
        cli.setId(id);
        cli.setName("shared-cli");
        cli.setCommandTemplate("echo hello");
        cli.setParamSchema("{}");
        cli.setWorkingDir("/tmp");
        cli.setStatus(CliCapabilityEnum.STATUS_ENABLED);
        cli.setCompressEnabled(true);
        cli.setAccessMode("READ_WRITE");
        cli.setSecurityLevel("L1");
        cli.setApprovalScope("ONCE");
        cli.setTenantId(tenantId);
        cli.setCreatedBy(createdBy);
        cli.setVersion(version);
        return cli;
    }

    private CapabilityCliHub hub(Long id, String scopeKind, Long tenantId, int version) {
        CapabilityCliHub hub = new CapabilityCliHub();
        hub.setId(id);
        hub.setTenantId(tenantId);
        hub.setScopeKind(scopeKind);
        hub.setSourceCliId(10L);
        hub.setPublisherUserId(99L);
        hub.setName("shared-cli");
        hub.setCommandTemplate("echo hub");
        hub.setParamSchema("{}");
        hub.setWorkingDir("/tmp");
        hub.setCompressEnabled(true);
        hub.setAccessMode("READ_WRITE");
        hub.setSecurityLevel("L1");
        hub.setApprovalScope("ONCE");
        hub.setVersion(version);
        hub.setSourceVersion(version);
        hub.setInstallCount(0);
        hub.setFollowCount(0);
        hub.setStatus(CliConstants.STATUS_ACTIVE);
        hub.setCreatedBy("bob");
        hub.setUpdatedBy("bob");
        return hub;
    }

    private void givenEmptyEnrichment() {
        lenient().when(followMapper.selectList(any())).thenReturn(List.of());
        lenient().when(cliService.list(any(Wrapper.class))).thenReturn(List.of());
        lenient().when(cliService.listByIds(anyCollection())).thenReturn(List.of());
    }

    @Test
    void publishEnterpriseHubCreatesSnapshotWithVersionOne() {
        CapabilityCli cli = cli(10L, "alice", ENTERPRISE_ID, 3);
        given(cliService.getById(10L)).willReturn(cli);
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilityCliHub.class))).willReturn(1);
        givenEmptyEnrichment();

        HubCliVO vo = service.publish(10L, ResourceScope.ENTERPRISE);

        ArgumentCaptor<CapabilityCliHub> captor = ArgumentCaptor.forClass(CapabilityCliHub.class);
        verify(hubMapper).insert(captor.capture());
        CapabilityCliHub saved = captor.getValue();
        assertEquals(ENTERPRISE_ID, saved.getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, saved.getScopeKind());
        assertEquals(10L, saved.getSourceCliId());
        assertEquals(USER_ID, saved.getPublisherUserId());
        assertEquals("alice", saved.getCreatedBy());
        assertEquals(1, saved.getVersion());
        assertEquals(3, saved.getSourceVersion());
        assertEquals("echo hello", saved.getCommandTemplate());
        assertEquals("{}", saved.getParamSchema());
        assertEquals("/tmp", saved.getWorkingDir());
        assertEquals(CliConstants.STATUS_ACTIVE, saved.getStatus());
        assertEquals(1, vo.getVersion());
    }

    @Test
    void republishAlwaysIncrementsHubVersion() {
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", ENTERPRISE_ID, 2));
        CapabilityCliHub existing = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 2);
        given(hubMapper.selectOne(any())).willReturn(existing);
        given(hubMapper.updateById(any(CapabilityCliHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, ResourceScope.ENTERPRISE);

        ArgumentCaptor<CapabilityCliHub> captor = ArgumentCaptor.forClass(CapabilityCliHub.class);
        verify(hubMapper).updateById(captor.capture());
        assertEquals(3, captor.getValue().getVersion());
        verify(hubMapper, never()).insert(any(CapabilityCliHub.class));
    }

    @Test
    void organizationUserPublishesIntoEnterpriseRootHub() {
        startOrganizationScope();
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", ORGANIZATION_ID, 1));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilityCliHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, null);

        ArgumentCaptor<CapabilityCliHub> captor = ArgumentCaptor.forClass(CapabilityCliHub.class);
        verify(hubMapper).insert(captor.capture());
        assertEquals(ENTERPRISE_ID, captor.getValue().getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getScopeKind());
    }

    @Test
    void platformHubPublishRequiresPlatformAdminContext() {
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", ENTERPRISE_ID, 1));

        BizException error = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.PLATFORM));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilityCliHub.class));

        startPlatformScope();
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", TenantKind.PLATFORM_TENANT_ID, 1));
        given(hubMapper.selectOne(any())).willReturn(null);
        given(hubMapper.insert(any(CapabilityCliHub.class))).willReturn(1);
        givenEmptyEnrichment();

        service.publish(10L, ResourceScope.PLATFORM);

        ArgumentCaptor<CapabilityCliHub> captor = ArgumentCaptor.forClass(CapabilityCliHub.class);
        verify(hubMapper).insert(captor.capture());
        assertEquals(TenantKind.PLATFORM_TENANT_ID, captor.getValue().getTenantId());
        assertEquals(ResourceScope.PLATFORM, captor.getValue().getScopeKind());
    }

    @Test
    void publishWithoutPermissionIsForbidden() {
        AuthContext.setPermissions(Set.of());
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", ENTERPRISE_ID, 1));

        BizException error = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.ENTERPRISE));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilityCliHub.class));
    }

    @Test
    void publishOtherUsersCliIsForbidden() {
        given(cliService.getById(10L)).willReturn(cli(10L, "bob", ENTERPRISE_ID, 1));

        BizException error = assertThrows(BizException.class,
                () -> service.publish(10L, ResourceScope.ENTERPRISE));
        assertEquals(CapabilityCliErrorCode.CLI_FORBIDDEN.getCode(), error.getErrorCode());
        verify(hubMapper, never()).insert(any(CapabilityCliHub.class));
    }

    @Test
    void withdrawDeletesHubAndDisablesAutoUpdateOnCopies() {
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", ENTERPRISE_ID, 1));
        CapabilityCliHub existing = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        given(hubMapper.selectOne(any())).willReturn(existing);
        given(hubMapper.deleteById(5L)).willReturn(1);

        service.withdraw(10L);

        verify(hubMapper).deleteById(5L);
        ArgumentCaptor<Wrapper<CapabilityCli>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(cliService).update(captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("hub_cli_id = ?"), sql);
        String sqlSet = ((com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<CapabilityCli>)
                captor.getValue()).getSqlSet();
        assertTrue(sqlSet.contains("auto_update"), sqlSet);
    }

    @Test
    void publishStateShowsPublishedVersionAndUnpublishedFlag() {
        given(cliService.getById(10L)).willReturn(cli(10L, "alice", ENTERPRISE_ID, 5));
        given(hubMapper.selectOne(any())).willReturn(hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 2));

        HubPublishStateVO state = service.publishState(10L);

        assertTrue(state.getPublished());
        assertEquals(5L, state.getHubCliId());
        assertEquals(2, state.getHubVersion());
        assertEquals(5, state.getLocalVersion());
        assertEquals(ResourceScope.ENTERPRISE, state.getScopeKind());
        assertTrue(state.getHasUnpublished());

        given(hubMapper.selectOne(any())).willReturn(null);
        HubPublishStateVO unpublished = service.publishState(10L);
        assertFalse(unpublished.getPublished());
        assertFalse(unpublished.getHasUnpublished());
    }

    @Test
    void pageHubClisReadsOnlyPlatformAndOwnEnterpriseScopes() {
        Page<CapabilityCliHub> page = new Page<>(1, 10);
        page.setRecords(List.of(hub(5L, ResourceScope.PLATFORM, TenantKind.PLATFORM_TENANT_ID, 1)));
        page.setTotal(1);
        given(hubMapper.selectPage(any(), any())).willReturn(page);
        givenEmptyEnrichment();

        IPage<HubCliVO> result = service.pageHubClis(1, 10, "shared", ResourceScope.PLATFORM);

        assertEquals(1, result.getRecords().size());
        ArgumentCaptor<Wrapper<CapabilityCliHub>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(hubMapper).selectPage(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("scope_kind IN"), sql);
        assertTrue(sql.contains("tenant_id IN"), sql);
        assertTrue(sql.contains("scope_kind = ?"), sql);
        AbstractWrapper<?, ?, ?> wrapper = (AbstractWrapper<?, ?, ?>) captor.getValue();
        assertTrue(wrapper.getParamNameValuePairs().values().contains(ResourceScope.PLATFORM));
        assertTrue(wrapper.getParamNameValuePairs().values().contains(ENTERPRISE_ID));
    }

    @Test
    void pageHubClisRejectsOrganizationScopeFilter() {
        Page<CapabilityCliHub> empty = new Page<>(1, 10);
        empty.setTotal(0);
        given(hubMapper.selectPage(any(), any())).willReturn(empty);

        service.pageHubClis(1, 10, null, ResourceScope.ORGANIZATION);

        ArgumentCaptor<Wrapper<CapabilityCliHub>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(hubMapper).selectPage(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("scope_kind IN"), sql);
        AbstractWrapper<?, ?, ?> wrapper = (AbstractWrapper<?, ?, ?>) captor.getValue();
        assertTrue(wrapper.getParamNameValuePairs().values().contains(ResourceScope.ORGANIZATION));
    }

    @Test
    void getHubVisibilityEnforcesEnterpriseScopeAndRejectsOrganizationHubs() {
        givenEmptyEnrichment();
        CapabilityCliHub platformHub = hub(1L, ResourceScope.PLATFORM, TenantKind.PLATFORM_TENANT_ID, 1);
        given(hubMapper.selectById(1L)).willReturn(platformHub);
        assertEquals(1L, service.getHub(1L).getId());

        CapabilityCliHub otherEnterprise = hub(2L, ResourceScope.ENTERPRISE, 3L, 1);
        given(hubMapper.selectById(2L)).willReturn(otherEnterprise);
        BizException crossTenant = assertThrows(BizException.class, () -> service.getHub(2L));
        assertEquals(CapabilityCliErrorCode.CLI_NOT_FOUND.getCode(), crossTenant.getErrorCode());

        CapabilityCliHub organizationHub = hub(3L, ResourceScope.ORGANIZATION, ENTERPRISE_ID, 1);
        given(hubMapper.selectById(3L)).willReturn(organizationHub);
        BizException org = assertThrows(BizException.class, () -> service.getHub(3L));
        assertEquals(CapabilityCliErrorCode.CLI_NOT_FOUND.getCode(), org.getErrorCode());

        startOrganizationScope();
        CapabilityCliHub enterpriseHub = hub(4L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        given(hubMapper.selectById(4L)).willReturn(enterpriseHub);
        assertEquals(4L, service.getHub(4L).getId());
    }

    @Test
    void followIsIdempotentAndMaintainsCounter() {
        CapabilityCliHub existing = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        given(hubMapper.selectById(5L)).willReturn(existing);
        given(followMapper.selectOne(any())).willReturn(null);

        service.follow(5L);

        ArgumentCaptor<CapabilityCliFollow> captor = ArgumentCaptor.forClass(CapabilityCliFollow.class);
        verify(followMapper).insert(captor.capture());
        assertEquals(ENTERPRISE_ID, captor.getValue().getTenantId());
        assertEquals(USER_ID, captor.getValue().getUserId());
        assertEquals(5L, captor.getValue().getHubCliId());
        verify(hubMapper).update(isNull(), any(Wrapper.class));

        given(followMapper.selectOne(any())).willReturn(new CapabilityCliFollow());
        service.follow(5L);
        verify(followMapper).insert(any(CapabilityCliFollow.class));
    }

    @Test
    void unfollowDecrementsCounterOnlyWhenRemoved() {
        CapabilityCliHub existing = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        given(hubMapper.selectById(5L)).willReturn(existing);
        given(followMapper.delete(any(Wrapper.class))).willReturn(1);

        service.unfollow(5L);

        verify(followMapper).delete(any(Wrapper.class));
        ArgumentCaptor<Wrapper<CapabilityCliHub>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(hubMapper).update(isNull(), captor.capture());
        String sqlSet = ((com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<CapabilityCliHub>)
                captor.getValue()).getSqlSet();
        assertTrue(sqlSet.contains("follow_count"), sqlSet);
    }

    @Test
    void installPublisherCannotInstallOwnHubEntry() {
        CapabilityCliHub ownHub = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        ownHub.setPublisherUserId(USER_ID);
        given(hubMapper.selectById(5L)).willReturn(ownHub);

        BizException error = assertThrows(BizException.class, () -> service.install(5L, true));
        assertEquals(CapabilityCliErrorCode.CLI_FORBIDDEN.getCode(), error.getErrorCode());
        verify(cliService, never()).save(any(CapabilityCli.class));
    }

    @Test
    void installCreatesPersonalCopyWithSuffixAndHubMetadata() {
        CapabilityCliHub hub = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 4);
        given(hubMapper.selectById(5L)).willReturn(hub);
        given(cliService.count(any(Wrapper.class))).willReturn(1L, 0L);
        given(cliService.save(any(CapabilityCli.class))).willReturn(true);
        given(hubMapper.update(isNull(), any(Wrapper.class))).willReturn(1);

        CliVO vo = service.install(5L, true);

        ArgumentCaptor<CapabilityCli> captor = ArgumentCaptor.forClass(CapabilityCli.class);
        verify(cliService).save(captor.capture());
        CapabilityCli copy = captor.getValue();
        assertEquals("shared-cli (1)", copy.getName());
        assertEquals("shared-cli (1)", vo.getName());
        assertEquals(ENTERPRISE_ID, copy.getTenantId());
        assertEquals("alice", copy.getCreatedBy());
        assertEquals(5L, copy.getHubCliId());
        assertEquals(4, copy.getOriginVersion());
        assertEquals(4, copy.getSyncedFromVersion());
        assertEquals(true, copy.getAutoUpdate());
        assertNotNull(copy.getSyncedAt());
        assertEquals(1, copy.getVersion());
        assertEquals(CliCapabilityEnum.STATUS_ENABLED, copy.getStatus());
        assertEquals("echo hub", copy.getCommandTemplate());
        assertEquals("/tmp", copy.getWorkingDir());
        verify(hubMapper).update(isNull(), any(Wrapper.class));
    }

    @Test
    void installWithoutPermissionIsForbidden() {
        AuthContext.setPermissions(Set.of());
        CapabilityCliHub hub = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        given(hubMapper.selectById(5L)).willReturn(hub);

        BizException error = assertThrows(BizException.class, () -> service.install(5L, false));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(cliService, never()).save(any(CapabilityCli.class));
    }

    @Test
    void getHubEnrichesViewerState() {
        CapabilityCliHub hub = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 2);
        hub.setSourceCliId(10L);
        hub.setSourceVersion(1);
        given(hubMapper.selectById(5L)).willReturn(hub);
        CapabilityCliFollow follow = new CapabilityCliFollow();
        follow.setUserId(USER_ID);
        follow.setHubCliId(5L);
        given(followMapper.selectList(any())).willReturn(List.of(follow));
        CapabilityCli copy = cli(20L, "alice", ENTERPRISE_ID, 1);
        copy.setHubCliId(5L);
        given(cliService.list(any(Wrapper.class))).willReturn(List.of(copy));
        CapabilityCli source = cli(10L, "alice", ENTERPRISE_ID, 3);
        given(cliService.listByIds(anyCollection())).willReturn(List.of(source));

        HubCliVO vo = service.getHub(5L);

        assertTrue(vo.getFollowed());
        assertEquals(20L, vo.getInstalledCliId());
        assertTrue(vo.getMine());
        assertEquals(3, vo.getLocalVersion());
        assertTrue(vo.getHasUnpublished());
        assertEquals("echo hub", vo.getCommandTemplate());
    }

    @Test
    void listFollowedReturnsVisibleHubs() {
        CapabilityCliFollow follow = new CapabilityCliFollow();
        follow.setUserId(USER_ID);
        follow.setHubCliId(5L);
        givenEmptyEnrichment();
        given(followMapper.selectList(any())).willReturn(List.of(follow));
        CapabilityCliHub visible = hub(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, 1);
        CapabilityCliHub hidden = hub(6L, ResourceScope.ENTERPRISE, 99L, 1);
        given(hubMapper.selectByIds(anyCollection())).willReturn(List.of(visible, hidden));

        List<HubCliVO> followed = service.listFollowed();

        assertEquals(1, followed.size());
        assertEquals(5L, followed.get(0).getId());
    }
}
