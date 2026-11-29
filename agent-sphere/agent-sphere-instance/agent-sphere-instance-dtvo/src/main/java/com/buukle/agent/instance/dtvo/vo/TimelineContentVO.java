package com.buukle.agent.instance.dtvo.vo;

import com.buukle.agent.common.value.KeyedValue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Timeline row body. Previously built as {@code Map<String,Object>}; the JSON shape is unchanged
 * while the builder surface is typed and the controller converts it at the boundary.
 */
public final class TimelineContentVO {

    private final Map<String, Object> values = new LinkedHashMap<>();

    public void put(String key, Object value) {
        values.put(key, value);
    }

    public void putIfAbsent(String key, Object value) {
        values.putIfAbsent(key, value);
    }

    public Object get(String key) {
        return values.get(key);
    }

    public boolean containsKey(String key) {
        return values.containsKey(key);
    }

    public boolean isEmpty() {
        return values.isEmpty();
    }

    public List<KeyedValue<String, Object>> entries() {
        List<KeyedValue<String, Object>> entries = new ArrayList<>(values.size());
        for (Map.Entry<String, Object> entry : values.entrySet()) {
            entries.add(new KeyedValue<>(entry.getKey(), entry.getValue()));
        }
        return entries;
    }
}
