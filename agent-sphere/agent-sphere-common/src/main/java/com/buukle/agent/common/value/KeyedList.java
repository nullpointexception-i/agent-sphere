package com.buukle.agent.common.value;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/**
 * Ordered key -> value lookup without exposing {@link java.util.Map}.
 *
 * <p>Created for the Map-return cleanup: service/SPI methods that used to return
 * {@code Map<K, V>} now return a typed keyed list. {@link #get(Object)} returns null for a null or
 * unknown key, so the old {@code Map.of().get(null)} crash cannot recur.
 *
 * <p>A list keeps deterministic order and avoids the mutable-map/null-value pitfalls at the cost of
 * linear lookup; business collections here are small (a page of rows or a batch of ids).
 */
public final class KeyedList<K, V> {

    private final List<V> values;
    private final List<KeyedValue<K, V>> entries;
    private final Function<V, K> keyExtractor;

    private KeyedList(List<V> values, List<KeyedValue<K, V>> entries,
                      Function<V, K> keyExtractor) {
        this.values = values == null ? new ArrayList<>() : values;
        this.entries = entries == null ? new ArrayList<>() : entries;
        this.keyExtractor = keyExtractor;
    }

    public static <K, V> KeyedList<K, V> empty() {
        return new KeyedList<>(new ArrayList<>(), new ArrayList<>(), null);
    }

    public static <K, V> KeyedList<K, V> of(List<V> values, Function<V, K> keyExtractor) {
        return new KeyedList<>(values, null, keyExtractor);
    }

    public static <K, V> KeyedList<K, V> fromEntries(List<KeyedValue<K, V>> entries) {
        return new KeyedList<>(null, entries, null);
    }

    /** Returns the value for the key, or null when the key is null or absent. */
    public V get(K key) {
        if (key == null) {
            return null;
        }
        if (keyExtractor != null) {
            for (V value : values) {
                if (key.equals(keyExtractor.apply(value))) {
                    return value;
                }
            }
            return null;
        }
        for (KeyedValue<K, V> entry : entries) {
            if (key.equals(entry.key())) {
                return entry.value();
            }
        }
        return null;
    }

    public boolean containsKey(K key) {
        return get(key) != null;
    }

    /** Returns a copy without the given key (used by turn-keyed consumption). */
    public KeyedList<K, V> without(K key) {
        List<KeyedValue<K, V>> filtered = new ArrayList<>();
        for (KeyedValue<K, V> entry : entries()) {
            if (key == null || !key.equals(entry.key())) {
                filtered.add(entry);
            }
        }
        return fromEntries(filtered);
    }

    public boolean isEmpty() {
        return keyExtractor != null ? values.isEmpty() : entries.isEmpty();
    }

    public int size() {
        return keyExtractor != null ? values.size() : entries.size();
    }

    /** Values in iteration order (a Map-like view for existing for-each callers). */
    public List<V> values() {
        if (keyExtractor != null) {
            return values;
        }
        List<V> result = new ArrayList<>(entries.size());
        for (KeyedValue<K, V> entry : entries) {
            result.add(entry.value());
        }
        return result;
    }

    public List<KeyedValue<K, V>> entries() {
        if (keyExtractor != null) {
            List<KeyedValue<K, V>> result = new ArrayList<>(values.size());
            for (V value : values) {
                result.add(new KeyedValue<>(keyExtractor.apply(value), value));
            }
            return result;
        }
        return entries;
    }
}
