package com.buukle.agent.instance.service.util;

import com.buukle.agent.common.constant.TimelineImageConstants;
import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Extracts all image references from a tool-result artifact for the Timeline.
 *
 * <p>Supports legacy browser screenshots ({@code data.screenshot} with {@code fileKey}), normalized
 * MCP/generated image blocks ({@code type=image}, {@code fileKey}, {@code contentType}, {@code url}),
 * generic image objects under image-like keys ({@code image}/{@code images}/{@code screenshot}),
 * and external image URLs. Extraction is best-effort: a malformed payload yields an empty list and
 * never blocks timeline rendering.
 */
@Slf4j
public final class TimelineImageRefExtractor {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static final String FIELD_FILE_KEY = "fileKey";
    private static final String FIELD_CONTENT_TYPE = "contentType";
    private static final String FIELD_MIME_TYPE = "mimeType";
    private static final String FIELD_TYPE = "type";
    private static final String FIELD_URL = "url";
    private static final String FIELD_URI = "uri";
    private static final String VALUE_TYPE_IMAGE = "image";
    private static final String HTTP_PREFIX = "http://";
    private static final String HTTPS_PREFIX = "https://";

    private static final Set<String> IMAGE_KEYS = Set.of(
            "screenshot", "image", "images", "imageUrl", "image_url",
            "avatar", "cover", "thumbnail", "photo");

    private TimelineImageRefExtractor() {
    }

    /** Extracts deduplicated image references in artifact order; returns an empty list on failure. */
    public static List<RunAttachment> extract(String artifact) {
        if (artifact == null || artifact.isBlank()) {
            return Collections.emptyList();
        }
        String trimmed = artifact.trim();
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
            return Collections.emptyList();
        }
        try {
            JsonNode root = JSON.readTree(artifact);
            List<RunAttachment> result = new ArrayList<>();
            Set<String> seen = new HashSet<>();
            collect(root, null, false, result, seen);
            return result;
        } catch (Exception e) {
            log.warn("Timeline image ref parse failed: {}", e.getMessage());
            return Collections.emptyList();
        }
    }

    private static void collect(JsonNode node, String parentKey, boolean parentImageContext,
                                List<RunAttachment> out, Set<String> seen) {
        if (node == null || node.isNull() || out.size() >= TimelineImageConstants.MAX_IMAGES_PER_ARTIFACT) {
            return;
        }
        if (node.isTextual()) {
            String value = node.asText();
            if (parentImageContext && isHttpUrl(value)) {
                add(out, seen, new RunAttachment(null, null, value));
            }
            return;
        }
        if (node.isArray()) {
            for (JsonNode child : node) {
                collect(child, parentKey, parentImageContext, out, seen);
                if (out.size() >= TimelineImageConstants.MAX_IMAGES_PER_ARTIFACT) {
                    return;
                }
            }
            return;
        }
        if (!node.isObject()) {
            return;
        }
        boolean imageKey = parentKey != null && IMAGE_KEYS.contains(parentKey);
        String type = text(node, FIELD_TYPE);
        String contentType = firstText(node, FIELD_CONTENT_TYPE, FIELD_MIME_TYPE);
        boolean imageType = VALUE_TYPE_IMAGE.equals(type)
                || TimelineImageConstants.isImageContentType(contentType);
        boolean context = parentImageContext || imageKey || imageType;
        String fileKey = text(node, FIELD_FILE_KEY);
        String url = firstText(node, FIELD_URL, FIELD_URI);
        if (fileKey != null && context) {
            add(out, seen, new RunAttachment(
                    fileKey,
                    contentType != null ? contentType : TimelineImageConstants.DEFAULT_CONTENT_TYPE,
                    url));
        } else if (isHttpUrl(url) && context) {
            add(out, seen, new RunAttachment(null, contentType, url));
        }

        List<String> fieldNames = new ArrayList<>();
        node.fieldNames().forEachRemaining(fieldNames::add);
        for (String fieldName : fieldNames) {
            if (out.size() >= TimelineImageConstants.MAX_IMAGES_PER_ARTIFACT) {
                return;
            }
            collect(node.get(fieldName), fieldName, context || isImageKey(fieldName), out, seen);
        }
    }

    private static void add(List<RunAttachment> out, Set<String> seen, RunAttachment ref) {
        String key = ref.fileKey() != null ? "k:" + ref.fileKey() : "u:" + ref.url();
        if ((ref.fileKey() == null && ref.url() == null) || !seen.add(key)) {
            return;
        }
        out.add(ref);
    }

    private static boolean isImageKey(String key) {
        return key != null && IMAGE_KEYS.contains(key);
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull() || !value.isValueNode()) {
            return null;
        }
        String text = value.asText();
        return text == null || text.isBlank() ? null : text;
    }

    private static String firstText(JsonNode node, String... fields) {
        for (String field : fields) {
            String value = text(node, field);
            if (value != null) {
                return value;
            }
        }
        return null;
    }

    private static boolean isHttpUrl(String value) {
        return value != null && (value.startsWith(HTTP_PREFIX) || value.startsWith(HTTPS_PREFIX));
    }
}
