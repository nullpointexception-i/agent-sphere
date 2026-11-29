package com.buukle.agent.instance.dtvo.vo;

import com.fasterxml.jackson.annotation.JsonAnyGetter;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Display metadata for a tool call in the timeline.
 *
 * <p>Previously returned as {@code Map<String,Object>}; the JSON contract is unchanged, but the
 * method surface is typed. The internal map is exposed to Jackson as an object via a field-level
 * {@link JsonAnyGetter}.
 */
public final class ToolMetaVO {

    @JsonAnyGetter
    private final Map<String, Object> values = new LinkedHashMap<>();

    public void put(String key, Object value) {
        values.put(key, value);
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
}
