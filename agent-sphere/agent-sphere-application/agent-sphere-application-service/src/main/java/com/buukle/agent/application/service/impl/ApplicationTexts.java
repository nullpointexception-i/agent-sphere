package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.SysI18nText;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;

/**
 * Typed i18n text lookup for application/scene display names.
 *
 * <p>Replaces the previous {@code Map<String, String>} result: a {@code Map.of()} fallback throws
 * {@link NullPointerException} on {@code get(null)}, which crashed the application list whenever an
 * app had an empty description and no {@code descriptionKey}. A null message key now simply yields
 * null.
 */
public final class ApplicationTexts {

    private final List<SysI18nText> rows;
    private final String locale;

    public ApplicationTexts(List<SysI18nText> rows, String locale) {
        this.rows = rows == null ? new ArrayList<>() : rows;
        this.locale = locale;
    }

    public static ApplicationTexts empty() {
        return new ApplicationTexts(new ArrayList<>(), null);
    }

    /** Returns the localized text for the key, or null when the key is blank/unknown. */
    public String find(String messageKey) {
        if (!StringUtils.hasText(messageKey)) {
            return null;
        }
        String fallback = null;
        for (SysI18nText row : rows) {
            if (!messageKey.equals(row.getMessageKey())) {
                continue;
            }
            if (locale != null && locale.equals(row.getLocale())) {
                return row.getText();
            }
            if (fallback == null) {
                fallback = row.getText();
            }
        }
        return fallback;
    }

    public boolean isEmpty() {
        return rows.isEmpty();
    }
}
