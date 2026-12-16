package com.buukle.agent.instance.dtvo.enums;

/** Origin of a persisted active-run input message. */
public enum InputMessageSource {
    /** User chat message; rendered in the Timeline. */
    USER,
    /** Background job result notification; consumed like input but not rendered as a user bubble. */
    BACKGROUND;

    public static InputMessageSource from(String value) {
        if (value != null && !value.isBlank()) {
            String normalized = value.trim().toUpperCase(java.util.Locale.ROOT);
            for (InputMessageSource source : values()) {
                if (source.name().equals(normalized)) {
                    return source;
                }
            }
        }
        return USER;
    }
}
