package com.buukle.agent.device.service.support;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

/** In-flight local tool calls waiting for a desktop callback (local to this replica). */
public final class LocalToolPendingStore {

    private static final ConcurrentHashMap<String, CompletableFuture<LocalToolCallbackDTO>> PENDING =
            new ConcurrentHashMap<>();

    public static void put(String commandId, CompletableFuture<LocalToolCallbackDTO> future) {
        PENDING.put(commandId, future);
    }

    public static void complete(String commandId, LocalToolCallbackDTO result) {
        CompletableFuture<LocalToolCallbackDTO> future = PENDING.remove(commandId);
        if (future != null) {
            future.complete(result);
        }
    }

    public static CompletableFuture<LocalToolCallbackDTO> remove(String commandId) {
        return PENDING.remove(commandId);
    }

    public static boolean contains(String commandId) {
        return PENDING.containsKey(commandId);
    }

    private LocalToolPendingStore() {
    }
}
