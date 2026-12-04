package com.buukle.agent.device.service;

import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Runtime-scoped SSE notifications. Each replica only holds its own connections;
 * task wakes are published to a Redis topic so the pod holding the desktop receives it.
 */
@Slf4j
@Service
public class DeviceConnectionStreamService {

    private static final String TOPIC_PREFIX = "local:runtime:";
    private static final long SSE_TIMEOUT_MS = 0L;

    private final RedissonClient eventBusClient;
    private final Map<Long, CopyOnWriteArrayList<SseEmitter>> emitters = new ConcurrentHashMap<>();
    private final Set<Long> subscribed = ConcurrentHashMap.newKeySet();

    public DeviceConnectionStreamService(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient) {
        this.eventBusClient = eventBusClient;
    }

    public SseEmitter register(Long connectionId) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emitters.computeIfAbsent(connectionId, key -> new CopyOnWriteArrayList<>()).add(emitter);
        ensureSubscribed(connectionId);

        emitter.onCompletion(() -> remove(connectionId, emitter));
        emitter.onTimeout(() -> remove(connectionId, emitter));
        emitter.onError(error -> remove(connectionId, emitter));
        try {
            emitter.send(SseEmitter.event().name("connected").data("ok"));
        } catch (Exception e) {
            remove(connectionId, emitter);
        }
        return emitter;
    }

    public void publish(Long connectionId, DeviceConnectionStreamEvent event) {
        if (connectionId == null || event == null) return;
        try {
            topic(connectionId).publish(event);
        } catch (Exception e) {
            log.warn("Device connection SSE publish failed, fallback to local: connection={}, error={}",
                    connectionId, e.getMessage());
            deliver(connectionId, event);
        }
    }

    public void publishTaskReady(Long connectionId, Long taskId) {
        publish(connectionId, new DeviceConnectionStreamEvent("task_ready", taskId, null));
    }

    @PreDestroy
    public void shutdown() {
        emitters.forEach((connectionId, list) -> {
            for (SseEmitter emitter : list) {
                try {
                    emitter.complete();
                } catch (Exception ignored) {
                    // already closed
                }
            }
        });
        emitters.clear();
    }

    private void ensureSubscribed(Long connectionId) {
        if (!subscribed.add(connectionId)) return;
        topic(connectionId).addListener(DeviceConnectionStreamEvent.class,
                (channel, event) -> deliver(connectionId, event));
    }

    private RTopic topic(Long connectionId) {
        return eventBusClient.getTopic(TOPIC_PREFIX + connectionId);
    }

    private void deliver(Long connectionId, DeviceConnectionStreamEvent event) {
        CopyOnWriteArrayList<SseEmitter> list = emitters.get(connectionId);
        if (list == null) return;
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event().name(event.getType()).data(event));
            } catch (Exception e) {
                remove(connectionId, emitter);
            }
        }
    }

    private void remove(Long connectionId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> list = emitters.get(connectionId);
        if (list == null) return;
        list.remove(emitter);
        if (list.isEmpty()) emitters.remove(connectionId);
    }
}
