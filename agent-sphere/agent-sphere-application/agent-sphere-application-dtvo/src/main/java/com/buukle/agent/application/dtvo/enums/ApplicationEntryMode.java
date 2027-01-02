package com.buukle.agent.application.dtvo.enums;

import java.util.Locale;
import java.util.Set;

/** Entry mode values for {@code biz_application.entry_mode}. */
public final class ApplicationEntryMode {

    public static final String WORKBENCH = "WORKBENCH";
    public static final String MICRO = "MICRO";
    public static final String IFRAME = "IFRAME";
    public static final String NEW_TAB = "NEW_TAB";
    public static final String NATIVE = "NATIVE";

    private static final Set<String> EXTERNAL_MODES = Set.of(MICRO, IFRAME, NEW_TAB);

    private ApplicationEntryMode() {
    }

    public static String normalize(String raw) {
        return raw == null || raw.isBlank() ? null : raw.trim().toUpperCase(Locale.ROOT);
    }

    public static boolean isExternalMode(String raw) {
        return EXTERNAL_MODES.contains(normalize(raw));
    }
}
