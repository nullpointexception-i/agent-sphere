package com.buukle.agent.instance.dtvo.vo;

/** Token usage shown on a run-status timeline row. */
public record UsageVO(
        long promptTokens,
        long completionTokens,
        long totalTokens,
        long cacheHitTokens,
        long cacheMissTokens) {
}
