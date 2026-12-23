package com.buukle.agent.infrastructure.config;

import org.springframework.boot.autoconfigure.flyway.FlywayConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class FlywayConfig {

    private static final String BASELINE_VERSION = "1";

    @Bean
    public FlywayConfigurationCustomizer flywayCustomizer() {
        return configuration -> configuration
                .baselineOnMigrate(true)
                .baselineVersion(BASELINE_VERSION)
                .outOfOrder(false);
    }
}
