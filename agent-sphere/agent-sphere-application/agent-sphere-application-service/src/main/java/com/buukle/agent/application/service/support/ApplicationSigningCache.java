package com.buukle.agent.application.service.support;

import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBucket;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.redisson.client.codec.StringCodec;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;

@Slf4j
@Component
public class ApplicationSigningCache {
    private static final String GENERATION_KEY = "application-signing:cache-generation";
    private static final String REFRESH_LOCK = "application-signing:cache-refresh";
    private static final Duration TTL = Duration.ofMinutes(10);
    private static final int MAX_SIZE = 512;
    private static final int INVALIDATION_TIMEOUT_SECONDS = 3;

    private final RBucket<String> generation;
    private final RLock refreshLock;
    private final Cache<CacheKey, Configuration> configurations = Caffeine.newBuilder()
            .expireAfterWrite(TTL)
            .maximumSize(MAX_SIZE)
            .build();

    public ApplicationSigningCache(RedissonClient redis) {
        generation = redis.getBucket(GENERATION_KEY, StringCodec.INSTANCE);
        refreshLock = redis.getLock(REFRESH_LOCK);
    }

    public Configuration get(String serviceName, Function<String, Configuration> load) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            return load.apply(serviceName);
        }
        String version = currentGeneration();
        if (version != null) {
            var key = new CacheKey(version, serviceName);
            Configuration cached = configurations.getIfPresent(key);
            if (cached != null) return cached;
            // Check after reading the generation, before loading. Reads during a write
            // may use the database, but must not populate the uncommitted generation.
            if (canPopulateCache()) {
                return configurations.get(key, entry -> load.apply(entry.serviceName()));
            }
        }
        return load.apply(serviceName);
    }

    private String currentGeneration() {
        try {
            String version = generation.get();
            if (version != null) return version;
            String initial = UUID.randomUUID().toString();
            return generation.setIfAbsent(initial) ? initial : generation.get();
        } catch (RedisException unavailable) {
            log.debug("Application signing cache unavailable, loading from the database");
            return null;
        }
    }

    private boolean canPopulateCache() {
        try {
            return !refreshLock.isLocked();
        } catch (RedisException unavailable) {
            log.debug("Application signing cache lock unavailable, loading from the database");
            return false;
        }
    }

    public void invalidateOnCommit() {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            throw new IllegalStateException("Application signing cache invalidation requires a transaction");
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            private boolean locked;

            @Override
            public void beforeCommit(boolean readOnly) {
                try {
                    lockForInvalidation();
                    locked = true;
                    generation.set(UUID.randomUUID().toString());
                } catch (RedisException unavailable) {
                    throw new BizException(CommonErrorCode.SERVICE_UNAVAILABLE,
                            "Application signing cache is unavailable", unavailable);
                }
            }

            @Override
            public void afterCompletion(int status) {
                if (locked) unlock();
            }
        });
    }

    private void lockForInvalidation() {
        try {
            if (!refreshLock.tryLock(INVALIDATION_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                throw new BizException(CommonErrorCode.SERVICE_UNAVAILABLE,
                        "Timed out waiting for the application signing cache lock");
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new BizException(CommonErrorCode.SERVICE_UNAVAILABLE,
                    "Interrupted while waiting for the application signing cache lock", interrupted);
        }
    }

    private void unlock() {
        try {
            refreshLock.unlock();
        } catch (RedisException | IllegalMonitorStateException unavailable) {
            log.warn("Could not release the application signing cache lock");
        }
    }

    private record CacheKey(String generation, String serviceName) {}

    public record Configuration(String hmacSecret, Long tenantId) {
        @Override
        public String toString() {
            return "ApplicationSigningCache.Configuration";
        }
    }
}
