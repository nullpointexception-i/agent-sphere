package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.extension.spring.MybatisSqlSessionFactoryBean;
import com.buukle.agent.instance.dtvo.vo.LoadedToolRecordVO;
import com.buukle.agent.instance.repository.AgentSessionToolLoadMapper;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.apache.ibatis.session.SqlSessionFactory;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SessionToolStateEmbeddedPostgresTest {

    static EmbeddedPostgres postgres;
    static DataSource dataSource;
    static SessionToolStateServiceImpl service;

    @BeforeAll
    static void startDatabase() throws Exception {
        postgres = EmbeddedPostgres.start();
        dataSource = postgres.getPostgresDatabase();
        Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .load();
        flyway.migrate();

        MybatisConfiguration configuration = new MybatisConfiguration();
        configuration.addMapper(AgentSessionToolLoadMapper.class);
        MybatisSqlSessionFactoryBean factoryBean = new MybatisSqlSessionFactoryBean();
        factoryBean.setDataSource(dataSource);
        factoryBean.setConfiguration(configuration);
        SqlSessionFactory sqlSessionFactory = factoryBean.getObject();
        SqlSessionTemplate template = new SqlSessionTemplate(sqlSessionFactory);
        service = new SessionToolStateServiceImpl(template.getMapper(AgentSessionToolLoadMapper.class));
    }

    @AfterAll
    static void stopDatabase() throws Exception {
        if (postgres != null) {
            postgres.close();
        }
    }

    @Test
    void migrationCreatesCompositePrimaryKey() throws Exception {
        String pk = null;
        try (Connection connection = dataSource.getConnection();
             Statement statement = connection.createStatement();
             ResultSet rs = statement.executeQuery("""
                     SELECT pg_get_constraintdef(c.oid)
                     FROM pg_constraint c
                     JOIN pg_class t ON t.oid = c.conrelid
                     WHERE t.relname = 'agent_session_tool_load' AND c.contype = 'p'
                     """)) {
            if (rs.next()) {
                pk = rs.getString(1);
            }
        }
        assertNotNull(pk);
        assertTrue(pk.contains("session_id") && pk.contains("tool_id"), pk);
    }

    @Test
    void loadUpsertsListFiltersExpiryAndUnloadIsTenantScoped() {
        long sessionId = 88001L;
        long tenantId = 77L;
        LocalDateTime now = LocalDateTime.now();

        LoadedToolRecordVO first = record(sessionId, tenantId, "tool-a", "t_a", 1L,
                now.minusMinutes(2), now.plusHours(1));
        LoadedToolRecordVO second = record(sessionId, tenantId, "tool-b", "t_b", 1L,
                now.minusMinutes(1), now.plusHours(1));
        LoadedToolRecordVO expired = record(sessionId, tenantId, "tool-expired", "t_e", 1L,
                now.minusMinutes(3), now.minusSeconds(1));
        service.load(sessionId, tenantId, 1L, List.of(first, second, expired));

        // Upsert same (session_id, tool_id) refreshes the row instead of duplicating it.
        LoadedToolRecordVO refreshed = record(sessionId, tenantId, "tool-a", "t_a", 2L,
                now, now.plusHours(2));
        service.load(sessionId, tenantId, 2L, List.of(refreshed));

        List<LoadedToolRecordVO> active = service.listActive(sessionId, tenantId, now);
        assertEquals(2, active.size());
        assertEquals("tool-a", active.get(0).getToolId());
        assertEquals(2L, active.get(0).getLoadedByRunId());
        assertEquals("tool-b", active.get(1).getToolId());

        assertTrue(service.listActive(sessionId, 78L, now).isEmpty(), "other tenant must not see rows");
        assertTrue(service.listActive(88002L, tenantId, now).isEmpty(), "other session must not see rows");

        // Unloading under another tenant does not remove rows.
        service.unload(sessionId, 78L, List.of("tool-a"));
        assertEquals(2, service.listActive(sessionId, tenantId, now).size());
        service.unload(sessionId, tenantId, List.of("tool-a"));
        List<LoadedToolRecordVO> afterUnload = service.listActive(sessionId, tenantId, now);
        assertEquals(1, afterUnload.size());
        assertEquals("tool-b", afterUnload.get(0).getToolId());

        // cleanupExpired removes only rows whose expires_at is before now.
        int removed = service.cleanupExpired(now, 100);
        assertTrue(removed >= 1);
        assertTrue(service.listActive(sessionId, tenantId, now).stream()
                .noneMatch(r -> "tool-expired".equals(r.getToolId())));

        service.deleteBySession(sessionId, tenantId);
        assertTrue(service.listActive(sessionId, tenantId, now).isEmpty());
    }

    private static LoadedToolRecordVO record(long sessionId, long tenantId, String toolId, String toolName,
                                             long runId, LocalDateTime loadedAt, LocalDateTime expiresAt) {
        return LoadedToolRecordVO.builder()
                .sessionId(sessionId)
                .tenantId(tenantId)
                .toolId(toolId)
                .toolName(toolName)
                .groupId("group")
                .loadedByRunId(runId)
                .loadedAt(loadedAt)
                .expiresAt(expiresAt)
                .build();
    }
}
