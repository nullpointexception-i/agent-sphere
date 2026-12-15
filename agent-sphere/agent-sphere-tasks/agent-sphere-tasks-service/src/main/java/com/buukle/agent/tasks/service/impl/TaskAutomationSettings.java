package com.buukle.agent.tasks.service.impl;

import lombok.Getter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Configuration for periodic task automations. */
@Getter
@Component
public class TaskAutomationSettings {

    @Value("${hri-ai.tasks.automation.enabled:true}")
    private boolean enabled;

    @Value("${hri-ai.tasks.automation.pre-read-ms:5000}")
    private long preReadMs;

    @Value("${hri-ai.tasks.automation.misfire-grace-ms:5000}")
    private long misfireGraceMs;

    @Value("${hri-ai.tasks.automation.batch-size:100}")
    private int batchSize;

    @Value("${hri-ai.tasks.automation.trigger-pool-size:4}")
    private int triggerPoolSize;

    @Value("${hri-ai.tasks.automation.trigger-queue-size:200}")
    private int triggerQueueSize;

    @Value("${hri-ai.tasks.automation.retry-max:2}")
    private int retryMax;

    @Value("${hri-ai.tasks.automation.retry-delay-ms:1000}")
    private long retryDelayMs;

    @Value("${hri-ai.tasks.automation.queue-delay-ms:30000}")
    private long queueDelayMs;

    @Value("${hri-ai.tasks.automation.auto-pause-failures:5}")
    private int autoPauseFailures;

    @Value("${hri-ai.tasks.automation.max-per-session:10}")
    private int maxPerSession;

    @Value("${hri-ai.tasks.automation.max-per-user:50}")
    private int maxPerUser;

    @Value("${hri-ai.tasks.automation.min-interval-seconds:60}")
    private long minIntervalSeconds;

    @Value("${hri-ai.tasks.automation.max-prompt-length:4000}")
    private int maxPromptLength;

    @Value("${hri-ai.tasks.automation.log-limit:50}")
    private int logLimit;
}
