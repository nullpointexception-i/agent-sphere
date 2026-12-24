package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import com.buukle.agent.instance.service.util.TimelineImageRefExtractor;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class TimelineImageRefExtractorTest {

    @Test
    void extract_legacyScreenshot_returnsRefWithDefaultTypeFallback() {
        List<RunAttachment> list = TimelineImageRefExtractor.extract(
                "{\"success\":true,\"data\":{\"screenshot\":{\"fileKey\":\"shot-1\",\"contentType\":\"image/jpeg\"}}}");
        assertEquals(1, list.size());
        assertEquals("shot-1", list.get(0).fileKey());
        assertEquals("image/jpeg", list.get(0).contentType());
        assertNull(list.get(0).url());

        List<RunAttachment> fallback = TimelineImageRefExtractor.extract(
                "{\"data\":{\"screenshot\":{\"fileKey\":\"shot-2\"}}}");
        assertEquals(1, fallback.size());
        assertEquals("application/octet-stream", fallback.get(0).contentType());
    }

    @Test
    void extract_normalizedMcpImage_reflectedWithUrl() {
        List<RunAttachment> list = TimelineImageRefExtractor.extract(
                "{\"content\":[{\"type\":\"text\",\"text\":\"ok\"},{\"type\":\"image\",\"fileKey\":\"img-1\","
                        + "\"contentType\":\"image/png\",\"url\":\"/api/v1/files/img-1\"}]}");

        assertEquals(1, list.size());
        assertEquals("img-1", list.get(0).fileKey());
        assertEquals("image/png", list.get(0).contentType());
        assertEquals("/api/v1/files/img-1", list.get(0).url());
    }

    @Test
    void extract_genericAndExternalImages_dedupedInOrder() {
        List<RunAttachment> list = TimelineImageRefExtractor.extract(
                "{\"data\":{\"images\":["
                        + "{\"fileKey\":\"a\",\"contentType\":\"image/png\"},"
                        + "{\"fileKey\":\"a\",\"contentType\":\"image/png\"},"
                        + "{\"url\":\"https://example.com/one.png\",\"contentType\":\"image/png\"}],"
                        + "\"screenshot\":{\"fileKey\":\"b\",\"contentType\":\"image/webp\"}}}");

        assertEquals(3, list.size());
        assertEquals("a", list.get(0).fileKey());
        assertEquals("https://example.com/one.png", list.get(1).url());
        assertNull(list.get(1).fileKey());
        assertEquals("b", list.get(2).fileKey());
    }

    @Test
    void extract_nonImageFileRefAndInvalidJson_returnsEmpty() {
        assertEquals(0, TimelineImageRefExtractor.extract(
                "{\"data\":{\"file\":{\"fileKey\":\"f1\",\"contentType\":\"application/pdf\"}}}").size());
        assertEquals(0, TimelineImageRefExtractor.extract("not json").size());
        assertEquals(0, TimelineImageRefExtractor.extract(null).size());
        assertEquals(0, TimelineImageRefExtractor.extract("   ").size());
    }
}
