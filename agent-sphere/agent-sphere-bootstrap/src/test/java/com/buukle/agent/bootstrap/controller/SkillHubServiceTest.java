package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.buukle.agent.capability.skill.domain.CapabilitySkill;
import com.buukle.agent.capability.skill.domain.CapabilitySkillHub;
import com.buukle.agent.capability.skill.dtvo.dto.CreateSkillDTO;
import com.buukle.agent.capability.skill.dtvo.enums.SkillSyncOutcome;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;
import com.buukle.agent.capability.skill.exception.CapabilitySkillErrorCode;
import com.buukle.agent.capability.skill.repository.SkillHubMapper;
import com.buukle.agent.capability.skill.repository.SkillMapper;
import com.buukle.agent.capability.skill.service.converter.CapabilitySkillConverter;
import com.buukle.agent.capability.skill.service.impl.CapabilitySkillServiceImpl;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Personal skill isolation, ownership checks, hub-copy sync and optimistic locking. */
@ExtendWith(MockitoExtension.class)
class SkillHubServiceTest {

    private static final String USERNAME = "alice";
    private static final long USER_ID = 7L;
    private static final String VALID_DEFINITION =
            "{\"version\":1,\"parameters\":{\"type\":\"object\",\"properties\":{}},"
                    + "\"promptTemplate\":\"# S\\n\\n## step1 A\\n### step1.1 B\\np\"}";

    @Mock
    SkillMapper skillMapper;
    @Mock
    SkillHubMapper skillHubMapper;

    CapabilitySkillServiceImpl service;

    @BeforeEach
    void setUp() throws Exception {
        // Initialize the MyBatis-Plus table-info cache so lambda wrapper getTargetSql() works
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilitySkill.class);
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(
                new org.apache.ibatis.builder.MapperBuilderAssistant(
                        new com.baomidou.mybatisplus.core.MybatisConfiguration(), ""),
                CapabilitySkillHub.class);
        service = new CapabilitySkillServiceImpl(new CapabilitySkillConverter(), skillHubMapper);
        // ServiceImpl.baseMapper lives in the parent CrudRepository (protected, no setter); inject the mock via reflection
        java.lang.reflect.Field f =
                com.baomidou.mybatisplus.extension.repository.CrudRepository.class.getDeclaredField("baseMapper");
        f.setAccessible(true);
        f.set(service, skillMapper);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "entityClass", CapabilitySkill.class);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "mapperClass", SkillMapper.class);
        AuthContext.setUsername(USERNAME);
        AuthContext.setUserId(USER_ID);
        TenantContext.set(2L);
        TenantScopeHolder.clear();
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    private CapabilitySkill skill(Long id, String name, String createdBy, int version) {
        CapabilitySkill s = new CapabilitySkill();
        s.setId(id);
        s.setTenantId(2L);
        s.setName(name);
        s.setDescription("d");
        s.setDefinition(VALID_DEFINITION);
        s.setStatus("ENABLED");
        s.setCreatedBy(createdBy);
        s.setVersion(version);
        return s;
    }

    private CapabilitySkillHub hub(Long id, int version) {
        CapabilitySkillHub h = new CapabilitySkillHub();
        h.setId(id);
        h.setTenantId(2L);
        h.setScopeKind(ResourceScope.ENTERPRISE);
        h.setSourceSkillId(10L);
        h.setName("shared");
        h.setDescription("new desc");
        h.setDefinition("{\"promptTemplate\":\"do it\"}");
        h.setVersion(version);
        return h;
    }

    private CreateSkillDTO dto() {
        CreateSkillDTO dto = new CreateSkillDTO();
        dto.setName("a");
        dto.setDefinition(VALID_DEFINITION);
        return dto;
    }

    @Test
    void createSkill_setsOwnerAndTenant() {
        given(skillMapper.insert(any(CapabilitySkill.class))).willReturn(1);

        SkillVO vo = service.createSkill(dto());

        ArgumentCaptor<CapabilitySkill> captor = ArgumentCaptor.forClass(CapabilitySkill.class);
        verify(skillMapper).insert(captor.capture());
        assertEquals(USERNAME, captor.getValue().getCreatedBy());
        assertEquals(2L, captor.getValue().getTenantId());
        assertEquals(1, captor.getValue().getVersion());
        assertEquals(USERNAME, vo.getCreatedBy());
    }

    @Test
    void createSkill_explicitOtherCreator_forbidden() {
        BizException error = assertThrows(BizException.class,
                () -> service.createSkill(dto(), "bob"));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillMapper, never()).insert(any(CapabilitySkill.class));
    }

    @Test
    void pageSkills_filtersByPersonalScopeEvenForAdmin() {
        AuthContext.setSuperAdmin(true);
        com.baomidou.mybatisplus.extension.plugins.pagination.Page<CapabilitySkill> empty =
                new com.baomidou.mybatisplus.extension.plugins.pagination.Page<>();
        empty.setRecords(List.of());
        given(skillMapper.selectPage(any(), any())).willReturn(empty);

        service.pageSkills(1, 10, null, null, null);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(skillMapper).selectPage(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("tenant_id"), "personal listing must filter tenant_id: " + sql);
        assertTrue(sql.contains("created_by"), "personal listing must filter created_by: " + sql);
        Object values = ((com.baomidou.mybatisplus.core.conditions.AbstractWrapper<?, ?, ?>)
                captor.getValue()).getParamNameValuePairs();
        assertTrue(values.toString().contains(USERNAME), values.toString());
        assertTrue(values.toString().contains("2"), values.toString());
    }

    @Test
    void listSkills_filtersByPersonalScope() {
        given(skillMapper.selectList(any())).willReturn(List.of());

        service.listSkills("key", null, null);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(skillMapper).selectList(captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("tenant_id"), sql);
        assertTrue(sql.contains("created_by"), sql);
    }

    @Test
    void getSkill_missing_notFound() {
        given(skillMapper.selectById(1L)).willReturn(null);

        BizException error = assertThrows(BizException.class, () -> service.getSkill(1L));

        assertEquals(CapabilitySkillErrorCode.SKILL_NOT_FOUND.getCode(), error.getErrorCode());
    }

    @Test
    void getSkill_otherUsers_forbiddenEvenForAdmin() {
        AuthContext.setSuperAdmin(true);
        given(skillMapper.selectById(1L)).willReturn(skill(1L, "a", "bob", 1));

        BizException error = assertThrows(BizException.class, () -> service.getSkill(1L));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void updateSkill_bumpsVersion() {
        CapabilitySkill existing = skill(1L, "a", USERNAME, 3);
        existing.setStatus("DISABLED");
        given(skillMapper.selectById(1L)).willReturn(existing);
        given(skillMapper.updateById(any(CapabilitySkill.class))).willReturn(1);

        SkillVO vo = service.updateSkill(1L, dto());

        assertEquals(4, vo.getVersion());
        assertEquals("DISABLED", vo.getStatus());
        ArgumentCaptor<CapabilitySkill> captor = ArgumentCaptor.forClass(CapabilitySkill.class);
        verify(skillMapper).updateById(captor.capture());
        assertEquals(4, captor.getValue().getVersion());
        assertEquals(USERNAME, captor.getValue().getCreatedBy());
    }

    @Test
    void updateSkill_othersSkill_forbidden() {
        given(skillMapper.selectById(1L)).willReturn(skill(1L, "a", "bob", 1));

        BizException error = assertThrows(BizException.class, () -> service.updateSkill(1L, dto()));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillMapper, never()).updateById(any(CapabilitySkill.class));
    }

    @Test
    void deleteSkill_othersSkill_forbidden() {
        given(skillMapper.selectById(1L)).willReturn(skill(1L, "a", "bob", 1));

        BizException error = assertThrows(BizException.class, () -> service.deleteSkill(1L));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillMapper, never()).deleteById(any(java.io.Serializable.class));
    }

    @Test
    void updateStatus_othersSkill_forbidden() {
        given(skillMapper.selectById(1L)).willReturn(skill(1L, "a", "bob", 1));

        BizException error = assertThrows(BizException.class,
                () -> service.updateStatus(1L, "DISABLED"));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillMapper, never()).updateById(any(CapabilitySkill.class));
    }

    @Test
    void setAutoUpdate_ownHubCopy_ok() {
        CapabilitySkill own = skill(1L, "a", USERNAME, 1);
        own.setHubSkillId(5L);
        own.setAutoUpdate(false);
        given(skillMapper.selectById(1L)).willReturn(own);
        given(skillMapper.updateById(any(CapabilitySkill.class))).willReturn(1);

        SkillVO vo = service.setAutoUpdate(1L, true);

        assertEquals(true, vo.getAutoUpdate());
        ArgumentCaptor<CapabilitySkill> captor = ArgumentCaptor.forClass(CapabilitySkill.class);
        verify(skillMapper).updateById(captor.capture());
        assertEquals(true, captor.getValue().getAutoUpdate());
    }

    @Test
    void setAutoUpdate_originalSkill_forbidden() {
        given(skillMapper.selectById(1L)).willReturn(skill(1L, "a", USERNAME, 1));

        BizException error = assertThrows(BizException.class, () -> service.setAutoUpdate(1L, true));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillMapper, never()).updateById(any(CapabilitySkill.class));
    }

    @Test
    void setAutoUpdate_othersCopy_forbidden() {
        CapabilitySkill other = skill(1L, "a", "bob", 1);
        other.setHubSkillId(5L);
        given(skillMapper.selectById(1L)).willReturn(other);

        BizException error = assertThrows(BizException.class, () -> service.setAutoUpdate(1L, true));

        assertEquals(CapabilitySkillErrorCode.SKILL_FORBIDDEN.getCode(), error.getErrorCode());
        verify(skillMapper, never()).updateById(any(CapabilitySkill.class));
    }

    @Test
    void syncWithOutcome_hubNewer_updatesCopyWithOptimisticLock() {
        given(skillHubMapper.selectById(5L)).willReturn(hub(5L, 4));
        given(skillMapper.update(isNull(), any(Wrapper.class))).willReturn(1);
        CapabilitySkill copy = new CapabilitySkill();
        copy.setId(2L);
        copy.setHubSkillId(5L);
        copy.setOriginVersion(1);

        SkillSyncOutcome outcome = service.syncWithOutcome(copy);

        assertEquals(SkillSyncOutcome.UPDATED, outcome);
        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(skillMapper).update(isNull(), captor.capture());
        String whereSql = captor.getValue().getTargetSql().replace(" ", "");
        assertTrue(whereSql.contains("origin_version=?"), "must lock on origin_version: " + whereSql);
        String setSql = ((com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<?>)
                captor.getValue()).getSqlSet().replace(" ", "");
        assertTrue(setSql.contains("origin_version="), "must advance origin_version: " + setSql);
        assertTrue(setSql.contains("synced_from_version="), "must record synced_from_version: " + setSql);
        assertTrue(setSql.contains("synced_at="), "must record synced_at: " + setSql);
        // Auto-update must never modify the hub snapshot.
        verify(skillHubMapper, never()).updateById(any(CapabilitySkillHub.class));
        verify(skillHubMapper, never()).update(isNull(), any(Wrapper.class));
    }

    @Test
    void syncWithOutcome_versionNotAhead_skipped() {
        given(skillHubMapper.selectById(5L)).willReturn(hub(5L, 2));
        CapabilitySkill copy = new CapabilitySkill();
        copy.setId(2L);
        copy.setHubSkillId(5L);
        copy.setOriginVersion(2);

        assertEquals(SkillSyncOutcome.VERSION_NOT_AHEAD, service.syncWithOutcome(copy));
        verify(skillMapper, never()).update(isNull(), any(Wrapper.class));
    }

    @Test
    void syncWithOutcome_staleConditionUpdate_concurrent() {
        given(skillHubMapper.selectById(5L)).willReturn(hub(5L, 4));
        given(skillMapper.update(isNull(), any(Wrapper.class))).willReturn(0);
        CapabilitySkill copy = new CapabilitySkill();
        copy.setId(2L);
        copy.setHubSkillId(5L);
        copy.setOriginVersion(1);

        assertEquals(SkillSyncOutcome.CONCURRENT_UPDATE, service.syncWithOutcome(copy));
    }

    @Test
    void syncWithOutcome_hubDeleted_sourceGone() {
        given(skillHubMapper.selectById(5L)).willReturn(null);
        CapabilitySkill copy = new CapabilitySkill();
        copy.setId(2L);
        copy.setHubSkillId(5L);
        copy.setOriginVersion(1);

        assertEquals(SkillSyncOutcome.SOURCE_GONE, service.syncWithOutcome(copy));
        verify(skillMapper, never()).update(isNull(), any(Wrapper.class));
    }

    @Test
    void syncWithOutcome_legacyCopyWithoutHub_notSynced() {
        CapabilitySkill copy = new CapabilitySkill();
        copy.setId(2L);
        copy.setOriginVersion(1);

        assertEquals(SkillSyncOutcome.NOT_PUBLIC, service.syncWithOutcome(copy));
        verify(skillHubMapper, never()).selectById(any());
    }

    @Test
    void stopAutoUpdateForHub_updatesAcrossTenantsAndRestoresContext() {
        given(skillMapper.update(isNull(), any(Wrapper.class))).willReturn(1);

        service.stopAutoUpdateForHub(5L, 10L, USERNAME);

        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(skillMapper).update(isNull(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("hub_skill_id"), sql);
        assertTrue(sql.contains("origin_skill_id"), sql);
        String setSql = ((com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<?>)
                captor.getValue()).getSqlSet();
        assertTrue(setSql.contains("auto_update"), setSql);
        assertEquals(2L, TenantContext.get());
    }

    @Test
    void listSkillsByIds_filtersByPersonalScope() {
        given(skillMapper.selectList(any())).willReturn(List.of());

        List<SkillVO> result = service.listSkillsByIds(List.of(1L, 2L));

        assertTrue(result.isEmpty());
        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(skillMapper).selectList(captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.contains("tenant_id"), sql);
        assertTrue(sql.contains("created_by"), sql);
    }
}
