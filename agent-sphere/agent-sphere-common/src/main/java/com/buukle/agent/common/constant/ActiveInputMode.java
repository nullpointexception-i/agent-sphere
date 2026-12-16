package com.buukle.agent.common.constant;

/**
 * How a new user message is handled while a session already has an active run.
 *
 * <p>Resolved with the priority session &gt; instance &gt; user preference &gt; default.
 * The resolved value is snapshotted on admission and never re-resolved for an existing input.
 */
public enum ActiveInputMode {
    /** Append guidance into the active run at its next safe boundary without interrupting it. */
    APPEND,
    /** Cancel the active run and start a new run with this message. */
    INTERRUPT;

    public static final ActiveInputMode DEFAULT = APPEND;

    /** Blank/null means "no override". */
    public static ActiveInputMode parseNullable(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String normalized = value.trim().toUpperCase(java.util.Locale.ROOT);
        for (ActiveInputMode mode : values()) {
            if (mode.name().equals(normalized)) {
                return mode;
            }
        }
        throw new IllegalArgumentException("Unknown active input mode: " + value);
    }

    public static ActiveInputMode resolve(String value) {
        ActiveInputMode parsed = parseNullable(value);
        return parsed != null ? parsed : DEFAULT;
    }
}
