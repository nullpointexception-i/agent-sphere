package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.constant.FileStoreBizKeys;
import com.buukle.agent.common.constant.TimelineImageConstants;
import com.buukle.agent.common.file.FileStorePort;
import com.buukle.agent.common.file.StoredFile;
import com.buukle.agent.infrastructure.service.ToolResultImageNormalizerImpl;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ToolResultImageNormalizerTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String PNG_BASE64 = Base64.getEncoder().encodeToString(new byte[]{1, 2, 3});

    @Mock
    FileStorePort fileStorePort;

    ToolResultImageNormalizerImpl normalizer;

    @BeforeEach
    void setUp() {
        lenient().when(fileStorePort.save(anyString(), anyString(), anyString(), anyString(), any()))
                .thenAnswer(invocation -> new StoredFile(
                        invocation.getArgument(0), invocation.getArgument(1), invocation.getArgument(2),
                        invocation.getArgument(3), 3L, invocation.getArgument(4)));
        normalizer = new ToolResultImageNormalizerImpl(fileStorePort);
    }

    @Test
    void normalize_mcpImageBlock_persistsAndRewritesToFileRef() throws Exception {
        String raw = "{\"content\":[{\"type\":\"text\",\"text\":\"done\"},"
                + "{\"type\":\"image\",\"data\":\"" + PNG_BASE64 + "\",\"mimeType\":\"image/png\"}],\"isError\":false}";

        JsonNode result = JSON.readTree(normalizer.normalize(raw));
        JsonNode image = result.path("content").get(1);

        assertFalse(image.has("data"));
        assertEquals("image", image.path("type").asText());
        assertEquals("image/png", image.path("contentType").asText());
        assertTrue(image.path("fileKey").asText().length() > 0);
        assertEquals(TimelineImageConstants.fileUrl(image.path("fileKey").asText()), image.path("url").asText());

        ArgumentCaptor<byte[]> bytes = ArgumentCaptor.forClass(byte[].class);
        verify(fileStorePort).save(
                org.mockito.ArgumentMatchers.eq(FileStoreBizKeys.TIMELINE_IMAGE),
                org.mockito.ArgumentMatchers.eq(image.path("fileKey").asText()),
                anyString(), org.mockito.ArgumentMatchers.eq("image/png"), bytes.capture());
        assertEquals(3, bytes.getValue().length);
    }

    @Test
    void normalize_dataUrlString_persistsAndReplacesWithUrl() throws Exception {
        String dataUrl = "data:image/jpeg;base64," + PNG_BASE64;
        String raw = "{\"url\":\"" + dataUrl + "\"}";

        JsonNode result = JSON.readTree(normalizer.normalize(raw));
        String url = result.path("url").asText();

        assertTrue(url.startsWith(TimelineImageConstants.FILES_PATH_PREFIX));
        verify(fileStorePort).save(
                org.mockito.ArgumentMatchers.eq(FileStoreBizKeys.TIMELINE_IMAGE),
                anyString(), anyString(), org.mockito.ArgumentMatchers.eq("image/jpeg"), any());
    }

    @Test
    void normalize_existingScreenshotRef_addsUrlWithoutStoringBytes() throws Exception {
        String raw = "{\"data\":{\"screenshot\":{\"fileKey\":\"shot-1\",\"contentType\":\"image/png\"}}}";

        JsonNode result = JSON.readTree(normalizer.normalize(raw));

        assertEquals(TimelineImageConstants.fileUrl("shot-1"),
                result.path("data").path("screenshot").path("url").asText());
        verify(fileStorePort, never()).save(anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test
    void normalize_unsupportedImageType_stripsBase64AndMarksOmitted() throws Exception {
        String raw = "{\"type\":\"image\",\"data\":\"" + PNG_BASE64 + "\",\"mimeType\":\"image/svg+xml\"}";

        JsonNode result = JSON.readTree(normalizer.normalize(raw));

        assertFalse(result.has("data"));
        assertTrue(result.path("omitted").asBoolean());
        verify(fileStorePort, never()).save(anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test
    void normalize_imageCountCap_storesOnlyAllowedNumber() throws Exception {
        StringBuilder items = new StringBuilder("[");
        for (int i = 0; i < TimelineImageConstants.MAX_IMAGES_PER_ARTIFACT + 2; i++) {
            if (i > 0) items.append(',');
            items.append("{\"type\":\"image\",\"data\":\"").append(PNG_BASE64)
                    .append("\",\"mimeType\":\"image/png\"}");
        }
        items.append(']');
        String raw = "{\"content\":" + items + "}";

        JsonNode result = JSON.readTree(normalizer.normalize(raw));

        long omitted = 0;
        for (JsonNode item : result.path("content")) {
            assertFalse(item.has("data"));
            if (item.path("omitted").asBoolean()) omitted++;
        }
        assertEquals(2, omitted);
        verify(fileStorePort, times(TimelineImageConstants.MAX_IMAGES_PER_ARTIFACT))
                .save(anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test
    void normalize_resourceBlobImages_persistsAndRewrites() throws Exception {
        String raw = "{\"content\":[{\"type\":\"resource\",\"resource\":{"
                + "\"uri\":\"file:///tmp/a.png\",\"mimeType\":\"image/png\",\"blob\":\"" + PNG_BASE64 + "\"}}]}";

        JsonNode result = JSON.readTree(normalizer.normalize(raw));
        JsonNode image = result.path("content").get(0);

        assertEquals("image", image.path("type").asText());
        assertEquals("image/png", image.path("contentType").asText());
        assertTrue(image.path("url").asText().startsWith(TimelineImageConstants.FILES_PATH_PREFIX));
    }

    @Test
    void normalize_nonImageOrMalformed_returnsOriginal() {
        String plain = "{\"success\":true,\"data\":{\"items\":[1,2,3]}}";
        assertEquals(plain, normalizer.normalize(plain));
        assertEquals("not json", normalizer.normalize("not json"));
        assertEquals("", normalizer.normalize(""));
        assertEquals(null, normalizer.normalize(null));
    }
}
