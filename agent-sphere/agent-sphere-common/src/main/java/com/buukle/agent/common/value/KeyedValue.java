package com.buukle.agent.common.value;

/** One key/value pair used by {@link KeyedList#fromEntries}. */
public record KeyedValue<K, V>(K key, V value) {
}
