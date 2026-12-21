package com.buukle.agent.capability.cli;

import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import com.buukle.agent.capability.cli.dtvo.dto.CreateCliDTO;
import com.buukle.agent.capability.cli.dtvo.enums.CliCapabilityEnum;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncOutcome;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.exception.CapabilityCliErrorCode;
import com.buukle.agent.capability.cli.repository.CliHubMapper;
import com.buukle.agent.capability.cli.repository.CliMapper;
import com.buukle.agent.capability.cli.service.converter.CapabilityCliConverter;
import com.buukle.agent.capability.cli.service.impl.CapabilityCliServiceImpl;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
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

import java.lang.reflect.Field;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Personal isolation, ownership and hub sync behavior of local CLI capability service. */
@ExtendWith(MockitoExtension.class)
class CapabilityCliServiceImplTest {

    private static final Long TENANT_ID = 2L;
    private static final Long USER_ID = 7L;

    @Mock
    private CliMapper cliMapper;
    @Mock
    private CliHubMapper hubMapper;

    private CapabilityCliServiceImpl service;

    @BeforeEach
    void setUp() throws Exception {
        com.baomidou.mybatisplus.core.MybatisConfiguration cfg =
                new com.baomidou.mybatisplus.core.MybatisConfiguration();
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCli.class);
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCliHub.class);
        service = new CapabilityCliServiceImpl(new CapabilityCliConverter(), hubMapper);
        Field field = com.baomidou.mybatisplus.extension.repository.CrudRepository.class
                .getDeclaredField("baseMapper");
        field.setAccessible(true);
        field.set(service, cliMapper);
        AuthContext.setUsername("alice");
        AuthContext.setUserId(USER_ID);
        TenantContext.set(TENANT_ID);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
        TenantUtil.stop();
    }

    private CapabilityCli cli(Long id, String createdBy, Long tenantId, int version) {
        CapabilityCli cli = new CapabilityCli();
        cli.setId(id);
        cli.setName("cli-" + id);
        cli.setCommandTemplate("echo hello");
        cli.setParamSchema("{}");
        cli.setWorkingDir("/tmp");
        cli.setStatus(CliCapabilityEnum.STATUS_ENABLED);
        cli.setTenantId(tenantId);
        cli.setCreatedBy(createdBy);
        cli.setVersion(version);
        return cli;
    }

    private CreateCliDTO dto(String name) {
        CreateCliDTO dto = new CreateCliDTO();
        dto.setName(name);
        dto.setCommandTemplate("echo hello");
        dto.setWorkingDir("/tmp");
        return dto;
    }

    @Test
    void adminIsStillRestrictedToOwnCliPageAndDetail() {
        AuthContext.setSuperAdmin(true);
        CapabilityCli own = cli(1L, "alice", TENANT_ID, 1);
        Page<CapabilityCli> page = new Page<>(1, 10);
        page.setRecords(List.of(own));
        page.setTotal(1);
        given(cliMapper.selectPage(any(), any())).willReturn(page);

        service.pageClis(1, 10, null, null, null);

        ArgumentCaptor<Wrapper<CapabilityCli>> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(cliMapper).selectPage(any(), wrapperCaptor.capture());
        String sql = wrapperCaptor.getValue().getTargetSql();
        assertTrue(sql.contains("tenant_id = ?"), sql);
        assertTrue(sql.contains("created_by = ?"), sql);
        Map<?, ?> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue()).getParamNameValuePairs();
        assertEquals(true, params.values().contains("alice"), params.toString());
        assertEquals(true, params.values().contains(TENANT_ID), params.toString());

        given(cliMapper.selectById(5L)).willReturn(cli(5L, "bob", TENANT_ID, 1));
        BizException error = assertThrows(BizException.class, () -> service.getCli(5L));
        assertEquals(CapabilityCliErrorCode.CLI_FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void missingAuthContextFailsClosed() {
        AuthContext.clear();
        BizException error = assertThrows(BizException.class, () -> service.pageClis(1, 10, null, null, null));
        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), error.getErrorCode());
    }

    @Test
    void createForcesPersonalOwnership() {
        given(cliMapper.insert(any(CapabilityCli.class))).willReturn(1);

        CliVO vo = service.createCli(dto("my-cli"));

        ArgumentCaptor<CapabilityCli> captor = ArgumentCaptor.forClass(CapabilityCli.class);
        verify(cliMapper).insert(captor.capture());
        CapabilityCli saved = captor.getValue();
        assertEquals(TENANT_ID, saved.getTenantId());
        assertEquals("alice", saved.getCreatedBy());
        assertEquals("alice", saved.getUpdatedBy());
        assertEquals(1, saved.getVersion());
        assertEquals(false, saved.getAutoUpdate());
        assertEquals(CliCapabilityEnum.STATUS_ENABLED, saved.getStatus());
        assertEquals(1, vo.getVersion());
    }

    @Test
    void updateOtherUsersCliIsForbiddenEvenForSuperAdmin() {
        AuthContext.setSuperAdmin(true);
        given(cliMapper.selectById(1L)).willReturn(cli(1L, "bob", TENANT_ID, 1));

        BizException error = assertThrows(BizException.class, () -> service.updateCli(1L, dto("x")));
        assertEquals(CapabilityCliErrorCode.CLI_FORBIDDEN.getCode(), error.getErrorCode());
        verify(cliMapper, never()).updateById(any(CapabilityCli.class));
    }

    @Test
    void updateOwnCliBumpsVersionAndPreservesStatusAndHubLink() {
        CapabilityCli existing = cli(1L, "alice", TENANT_ID, 3);
        existing.setStatus(CliCapabilityEnum.STATUS_DISABLED);
        existing.setHubCliId(9L);
        existing.setAutoUpdate(true);
        existing.setOriginVersion(4);
        existing.setSyncedAt(LocalDateTime.now());
        existing.setSyncedFromVersion(4);
        given(cliMapper.selectById(1L)).willReturn(existing);
        given(cliMapper.updateById(any(CapabilityCli.class))).willReturn(1);

        CliVO vo = service.updateCli(1L, dto("renamed"));

        ArgumentCaptor<CapabilityCli> captor = ArgumentCaptor.forClass(CapabilityCli.class);
        verify(cliMapper).updateById(captor.capture());
        CapabilityCli updated = captor.getValue();
        assertEquals(4, updated.getVersion());
        assertEquals(CliCapabilityEnum.STATUS_DISABLED, updated.getStatus());
        assertEquals(9L, updated.getHubCliId());
        assertEquals(true, updated.getAutoUpdate());
        assertEquals(4, updated.getOriginVersion());
        assertEquals(TENANT_ID, updated.getTenantId());
        assertEquals("alice", updated.getCreatedBy());
        assertEquals("renamed", vo.getName());
        assertEquals(4, vo.getVersion());
    }

    @Test
    void deleteAndBatchDeleteOnlyOwnEntries() {
        given(cliMapper.selectById(1L)).willReturn(cli(1L, "alice", TENANT_ID, 1));
        given(cliMapper.selectById(2L)).willReturn(cli(2L, "bob", TENANT_ID, 1));

        assertThrows(BizException.class, () -> service.batchDeleteCli(List.of(1L, 2L)));
        verify(cliMapper, never()).deleteBatchIds(any());

        service.deleteCli(1L);
        verify(cliMapper).deleteById(1L);
    }

    @Test
    void setAutoUpdateRejectsOriginalsAndAcceptsInstalledCopies() {
        CapabilityCli original = cli(1L, "alice", TENANT_ID, 1);
        given(cliMapper.selectById(1L)).willReturn(original);
        BizException error = assertThrows(BizException.class, () -> service.setAutoUpdate(1L, true));
        assertEquals(CapabilityCliErrorCode.CLI_FORBIDDEN.getCode(), error.getErrorCode());
        verify(cliMapper, never()).updateById(any(CapabilityCli.class));

        CapabilityCli copy = cli(2L, "alice", TENANT_ID, 1);
        copy.setHubCliId(5L);
        copy.setAutoUpdate(false);
        given(cliMapper.selectById(2L)).willReturn(copy);
        given(cliMapper.updateById(any(CapabilityCli.class))).willReturn(1);

        CliVO vo = service.setAutoUpdate(2L, true);

        assertEquals(true, vo.getAutoUpdate());
        verify(cliMapper).updateById(copy);
    }

    @Test
    void updateStatusValidatesValueAndOwnership() {
        given(cliMapper.selectById(1L)).willReturn(cli(1L, "alice", TENANT_ID, 1));
        given(cliMapper.updateById(any(CapabilityCli.class))).willReturn(1);

        CliVO vo = service.updateStatus(1L, CliCapabilityEnum.STATUS_DISABLED);

        assertEquals(CliCapabilityEnum.STATUS_DISABLED, vo.getStatus());
        assertThrows(IllegalArgumentException.class, () -> service.updateStatus(1L, "UNKNOWN"));
    }

    @Test
    void syncWithOutcomeUpdatesCopyUsingOptimisticLock() {
        CapabilityCliHub hub = new CapabilityCliHub();
        hub.setId(5L);
        hub.setScopeKind(ResourceScope.ENTERPRISE);
        hub.setVersion(3);
        hub.setName("shared-cli");
        hub.setCommandTemplate("echo new");
        hub.setParamSchema("{}");
        hub.setWorkingDir("/tmp");
        hub.setAccessMode("READ_WRITE");
        hub.setSecurityLevel("L1");
        hub.setApprovalScope("ONCE");
        hub.setCompressEnabled(true);
        given(hubMapper.selectById(5L)).willReturn(hub);
        given(cliMapper.update(isNull(), any(Wrapper.class))).willReturn(1);

        CapabilityCli copy = cli(2L, "alice", TENANT_ID, 2);
        copy.setHubCliId(5L);
        copy.setOriginVersion(1);
        copy.setAutoUpdate(true);

        CliSyncOutcome outcome = service.syncWithOutcome(copy);

        assertEquals(CliSyncOutcome.UPDATED, outcome);
        ArgumentCaptor<Wrapper<CapabilityCli>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(cliMapper).update(isNull(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("origin_version = ?"), sql);
        assertTrue(sql.contains("version = ?"), sql);
        String sqlSet = ((com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<CapabilityCli>)
                captor.getValue()).getSqlSet();
        assertTrue(sqlSet.contains("command_template"), sqlSet);
    }

    @Test
    void syncWithOutcomeSkipsWhenConcurrentOrNotAheadOrSourceGone() {
        CapabilityCliHub hub = new CapabilityCliHub();
        hub.setId(5L);
        hub.setScopeKind(ResourceScope.ENTERPRISE);
        hub.setVersion(3);
        given(hubMapper.selectById(5L)).willReturn(hub);
        CapabilityCli copy = cli(2L, "alice", TENANT_ID, 2);
        copy.setHubCliId(5L);
        copy.setOriginVersion(1);
        given(cliMapper.update(isNull(), any(Wrapper.class))).willReturn(0);

        assertEquals(CliSyncOutcome.CONCURRENT_UPDATE, service.syncWithOutcome(copy));

        CapabilityCli upToDate = cli(3L, "alice", TENANT_ID, 2);
        upToDate.setHubCliId(5L);
        upToDate.setOriginVersion(3);
        assertEquals(CliSyncOutcome.VERSION_NOT_AHEAD, service.syncWithOutcome(upToDate));

        given(hubMapper.selectById(404L)).willReturn(null);
        CapabilityCli gone = cli(4L, "alice", TENANT_ID, 2);
        gone.setHubCliId(404L);
        gone.setOriginVersion(1);
        assertEquals(CliSyncOutcome.SOURCE_GONE, service.syncWithOutcome(gone));
    }

    @Test
    void listClisReturnsOnlyPersonalScopeRowsWithHubState() {
        CapabilityCli own = cli(1L, "alice", TENANT_ID, 2);
        CapabilityCliHub hub = new CapabilityCliHub();
        hub.setId(10L);
        hub.setSourceCliId(1L);
        hub.setVersion(4);
        hub.setSourceVersion(1);
        given(cliMapper.selectList(any())).willReturn(List.of(own));
        given(hubMapper.selectList(any())).willReturn(List.of(hub));

        List<CliVO> result = service.listClis(null, null, null);

        assertEquals(1, result.size());
        assertEquals(10L, result.get(0).getHubCliId());
        assertEquals(4, result.get(0).getHubVersion());
        assertEquals(1, result.get(0).getPublishedVersion());
        assertTrue(result.get(0).getHasUnpublished());
        assertNotNull(result.get(0).getVersion());
    }
}
