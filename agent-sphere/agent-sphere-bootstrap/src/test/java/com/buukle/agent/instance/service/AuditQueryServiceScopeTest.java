package com.buukle.agent.instance.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.domain.AgentAuditLog;
import com.buukle.agent.instance.repository.AgentAuditLogMapper;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collection;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class AuditQueryServiceScopeTest {

    @Mock
    private AgentAuditLogMapper auditLogMapper;

    private AuditQueryService service;

    @BeforeEach
    void setUp() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentAuditLog.class);
        service = new AuditQueryService(auditLogMapper);
        given(auditLogMapper.selectPage(any(), any())).willReturn(new Page<>());
    }

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
    }

    @Test
    void platformAuditViewIsLimitedToPlatformTenantByDefault() {
        TenantScopeHolder.start(new TenantScope(
                1L, "root", 1L, Set.of(1L, 2L, 3L), false, Set.of(1L), true,
                TenantKind.PLATFORM, null, "/1/", 0));

        service.listPage(1, 20, null, null, null, null, null);

        String sql = capturedSql();
        Collection<Object> params = capturedParams();
        assertTrue(sql.contains("tenant_id"));
        assertTrue(params.contains(1L));
    }

    @Test
    void enterpriseAuditViewUsesVisibleEnterpriseSubtree() {
        TenantScopeHolder.start(new TenantScope(
                7L, "enterprise-admin", 3L, Set.of(3L, 15L), false, Set.of(3L, 15L), true,
                TenantKind.ENTERPRISE, 3L, "/1/3/", 1));

        service.listPage(1, 20, null, null, null, null, null);

        String sql = capturedSql();
        Collection<Object> params = capturedParams();
        assertTrue(sql.contains("tenant_id"));
        assertTrue(params.contains(3L));
        assertTrue(params.contains(15L));
    }

    private Wrapper<AgentAuditLog> capturedWrapper() {
        ArgumentCaptor<Wrapper<AgentAuditLog>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(auditLogMapper).selectPage(any(), captor.capture());
        return captor.getValue();
    }

    private String capturedSql() {
        return capturedWrapper().getSqlSegment();
    }

    private Collection<Object> capturedParams() {
        return ((AbstractWrapper<?, ?, ?>) capturedWrapper()).getParamNameValuePairs().values();
    }
}
