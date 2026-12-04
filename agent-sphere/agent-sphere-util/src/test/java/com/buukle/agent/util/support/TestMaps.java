package com.buukle.agent.util.support;

import java.util.LinkedHashMap;
import java.util.Map;

/** Small test-only builder that keeps fixtures typed as Map without Map.of. */
public final class TestMaps {

    public static Map<String, Object> map(Object... keyValues) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i + 1 < keyValues.length; i += 2) {
            map.put(String.valueOf(keyValues[i]), keyValues[i + 1]);
        }
        return map;
    }

    private TestMaps() {
    }
}
