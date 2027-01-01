package com.buukle.agent.bootstrap.dao;

import com.buukle.agent.application.domain.BizApplicationSigning;
import com.buukle.agent.application.repository.ApplicationSigningMapper;
import org.apache.ibatis.mapping.Environment;
import com.buukle.agent.infrastructure.handler.JsonbTypeHandler;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;

import java.sql.DriverManager;
import java.sql.Statement;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "SIGNING_TEST_JDBC_URL",
        matches = "jdbc:postgresql://127[.]0[.]0[.]1:[0-9]+/signing_qa_[a-z0-9_]+")
class ApplicationSigningMapperTest {
    @Test
    void enforcesRevisionAndFiltersUnavailableProfiles() throws Exception {
        try (var connection = DriverManager.getConnection(
                System.getenv("SIGNING_TEST_JDBC_URL"), System.getenv("SIGNING_TEST_DB_USER"), "");
             var ddl = connection.createStatement()) {
            ddl.execute("""
                    CREATE TEMP TABLE biz_application (
                      id bigint primary key, tenant_id bigint, status text, app_type text,
                      delete_flag boolean default false, config jsonb
                    )
                    """);
            applyMigration(ddl, "V7__application_service_signing.sql");
            ddl.execute("INSERT INTO biz_application VALUES (4, 2, 'ACTIVE', 'EXTERNAL', false, '{}')");
            ddl.execute("INSERT INTO biz_application VALUES (5, 2, 'DISABLED', 'EXTERNAL', false, '{}')");
            var config = new Configuration(new Environment("test", new JdbcTransactionFactory(),
                    new org.apache.ibatis.datasource.unpooled.UnpooledDataSource()));
            config.setMapUnderscoreToCamelCase(true);
            config.getTypeHandlerRegistry().register(JsonbTypeHandler.class);
            config.addMapper(ApplicationSigningMapper.class);
            try (var session = new SqlSessionFactoryBuilder().build(config).openSession(connection)) {
                var mapper = session.getMapper(ApplicationSigningMapper.class);
                var signing = new BizApplicationSigning();
                signing.setApplicationId(4L);
                signing.setServiceName("configured-app");
                signing.setStatus("ACTIVE");
                signing.setHmacCiphertext("encrypted-hmac");
                signing.setUpdatedBy("tester");
                assertEquals(1, mapper.insert(signing));
                assertEquals(0, mapper.insert(signing));
                var loaded = mapper.find(4L);
                assertEquals("encrypted-hmac", loaded.getHmacCiphertext());
                assertNotNull(mapper.active("configured-app"));

                loaded.setStatus("DISABLED");
                assertEquals(1, mapper.update(loaded));
                assertEquals(0, mapper.update(loaded));
                assertNull(mapper.active("configured-app"));

                var disabledApp = new BizApplicationSigning();
                disabledApp.setApplicationId(5L);
                disabledApp.setServiceName("disabled-app");
                disabledApp.setStatus("ACTIVE");
                disabledApp.setHmacCiphertext("encrypted-hmac");
                disabledApp.setUpdatedBy("tester");
                assertEquals(1, mapper.insert(disabledApp));
                assertNull(mapper.active("disabled-app"));

                ddl.execute("UPDATE biz_application_service_signing SET delete_flag=true");
                session.clearCache();
                assertNull(mapper.find(4L));
            }
        }
    }

    private void applyMigration(Statement ddl, String name) throws Exception {
        try (var input = new ClassPathResource("db/migration/" + name).getInputStream()) {
            var sql = new String(input.readAllBytes(), UTF_8)
                    .replace("CREATE TABLE biz_application_service_signing", "CREATE TEMP TABLE biz_application_service_signing");
            ddl.execute(sql);
        }
    }
}
