package com.buukle.agent.common.metrics;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicLong;

/** Micrometer meters for the unified tool catalog and tool_lib protocol. */
@Component
public class ToolLoadingMetrics {

    public static final String CATALOG_TOTAL = "tool_catalog_total";
    public static final String ACTIVE_COUNT = "tool_active_count";
    public static final String DEFERRED_COUNT = "tool_deferred_count";
    public static final String SCHEMA_TOKENS_ACTIVE = "tool_schema_tokens_active";
    public static final String SCHEMA_TOKENS_SAVED = "tool_schema_tokens_saved";
    public static final String SEARCH_TOTAL = "tool_lib_search_total";
    public static final String LOAD_SUCCESS_TOTAL = "tool_lib_load_success_total";
    public static final String LOAD_FAILED_TOTAL = "tool_lib_load_failed_total";

    private final AtomicLong catalogTotal = new AtomicLong();
    private final AtomicLong activeCount = new AtomicLong();
    private final AtomicLong deferredCount = new AtomicLong();
    private final AtomicLong activeSchemaTokens = new AtomicLong();
    private final AtomicLong savedSchemaTokens = new AtomicLong();
    private final Counter searchTotal;
    private final Counter loadSuccessTotal;
    private final Counter loadFailedTotal;

    public ToolLoadingMetrics(ObjectProvider<MeterRegistry> registryProvider) {
        MeterRegistry registry = registryProvider == null ? null : registryProvider.getIfAvailable();
        if (registry == null) {
            this.searchTotal = null;
            this.loadSuccessTotal = null;
            this.loadFailedTotal = null;
            return;
        }
        Gauge.builder(CATALOG_TOTAL, catalogTotal, AtomicLong::doubleValue).register(registry);
        Gauge.builder(ACTIVE_COUNT, activeCount, AtomicLong::doubleValue).register(registry);
        Gauge.builder(DEFERRED_COUNT, deferredCount, AtomicLong::doubleValue).register(registry);
        Gauge.builder(SCHEMA_TOKENS_ACTIVE, activeSchemaTokens, AtomicLong::doubleValue).register(registry);
        Gauge.builder(SCHEMA_TOKENS_SAVED, savedSchemaTokens, AtomicLong::doubleValue).register(registry);
        this.searchTotal = Counter.builder(SEARCH_TOTAL).register(registry);
        this.loadSuccessTotal = Counter.builder(LOAD_SUCCESS_TOTAL).register(registry);
        this.loadFailedTotal = Counter.builder(LOAD_FAILED_TOTAL).register(registry);
    }

    public void recordCatalog(int total, int active, int deferred, int activeTokens, int savedTokens) {
        catalogTotal.set(total);
        activeCount.set(active);
        deferredCount.set(Math.max(0, deferred));
        activeSchemaTokens.set(activeTokens);
        savedSchemaTokens.set(Math.max(0, savedTokens));
    }

    public void recordSearch() {
        if (searchTotal != null) searchTotal.increment();
    }

    public void recordLoad(boolean anyLoaded, boolean anyFailed) {
        if (loadSuccessTotal != null && anyLoaded) loadSuccessTotal.increment();
        if (loadFailedTotal != null && anyFailed) loadFailedTotal.increment();
    }
}
