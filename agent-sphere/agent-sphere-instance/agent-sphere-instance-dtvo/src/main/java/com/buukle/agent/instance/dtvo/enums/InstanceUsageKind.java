package com.buukle.agent.instance.dtvo.enums;

/**
 * Instance ownership usage dimension.
 *
 * <p>{@link #ASSISTANT} instances are ordinary console / shared assistants. {@link #SCENE}
 * instances are provisioned and owned by an application scene and are not exposed in generic
 * instance lists.
 */
public enum InstanceUsageKind {

    ASSISTANT,
    SCENE;

    public String value() {
        return name();
    }

    public static InstanceUsageKind from(String value) {
        if (value == null || value.isBlank()) {
            return ASSISTANT;
        }
        for (InstanceUsageKind kind : values()) {
            if (kind.name().equalsIgnoreCase(value.trim())) {
                return kind;
            }
        }
        return ASSISTANT;
    }

    public static String normalize(String value) {
        return from(value).value();
    }
}
