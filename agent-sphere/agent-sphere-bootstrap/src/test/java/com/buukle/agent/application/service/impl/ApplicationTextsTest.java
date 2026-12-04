package com.buukle.agent.application.service.impl;

import com.buukle.agent.bootstrap.support.TestMaps;

import com.buukle.agent.application.domain.SysI18nText;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * Regression for the application-list NPE: a blank message key must return null instead of hitting
 * an immutable {@code TestMaps.map().get(null)}.
 */
class ApplicationTextsTest {

    @Test
    void blankKeyReturnsNullInsteadOfThrowing() {
        ApplicationTexts texts = ApplicationTexts.empty();
        assertNull(texts.find(null));
        assertNull(texts.find(""));
        assertNull(texts.find("   "));
    }

    @Test
    void exactLocaleWinsOverFallback() {
        ApplicationTexts texts = new ApplicationTexts(List.of(
                row("zh-CN", "应用名"),
                row("en-US", "Application")), "en-US");
        assertEquals("Application", texts.find("key"));
    }

    @Test
    void fallsBackWhenExactLocaleMissing() {
        ApplicationTexts texts = new ApplicationTexts(List.of(
                row("zh-CN", "应用名")), "en-US");
        assertEquals("应用名", texts.find("key"));
    }

    @Test
    void unknownKeyReturnsNull() {
        ApplicationTexts texts = new ApplicationTexts(new ArrayList<>(), "zh-CN");
        assertNull(texts.find("missing"));
    }

    private static SysI18nText row(String locale, String text) {
        SysI18nText row = new SysI18nText();
        row.setMessageKey("key");
        row.setLocale(locale);
        row.setText(text);
        return row;
    }
}
