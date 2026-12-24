package com.buukle.agent.infrastructure.service;

import com.buukle.agent.common.constant.FileStoreBizKeys;
import com.buukle.agent.common.constant.TimelineImageConstants;
import com.buukle.agent.common.file.FileStorePort;
import com.buukle.agent.common.file.ToolResultImageNormalizer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Persists inline image payloads found in tool results into {@code agent_file_store} and rewrites
 * them into compact {@code {type:"image", fileKey, contentType, url}} references.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ToolResultImageNormalizerImpl implements ToolResultImageNormalizer {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static final String FIELD_FILE_KEY = "fileKey";
    private static final String FIELD_CONTENT_TYPE = "contentType";
    private static final String FIELD_MIME_TYPE = "mimeType";
    private static final String FIELD_MEDIA_TYPE = "media_type";
    private static final String FIELD_TYPE = "type";
    private static final String FIELD_DATA = "data";
    private static final String FIELD_URL = "url";
    private static final String FIELD_URI = "uri";
    private static final String FIELD_BLOB = "blob";
    private static final String FIELD_SOURCE = "source";
    private static final String FIELD_RESOURCE = "resource";
    private static final String FIELD_OMITTED = "omitted";

    private static final String VALUE_TYPE_IMAGE = "image";
    private static final String VALUE_TYPE_RESOURCE = "resource";
    private static final String DATA_URL_IMAGE_PREFIX = "data:image/";
    private static final String BASE64_MARKER = ";base64,";
    private static final String HTTP_PREFIX = "http://";
    private static final String HTTPS_PREFIX = "https://";
    private static final String OMITTED_TEXT = "[image omitted]";

    private static final Set<String> IMAGE_KEYS = Set.of(
            "screenshot", "image", "images", "imageUrl", "image_url",
            "avatar", "cover", "thumbnail", "photo");

    private final FileStorePort fileStorePort;

    @Override
    public String normalize(String rawArtifact) {
        if (rawArtifact == null || rawArtifact.isBlank()) {
            return rawArtifact;
        }
        String trimmed = rawArtifact.trim();
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
            return rawArtifact;
        }
        if (!mayContainImage(trimmed)) {
            return rawArtifact;
        }
        try {
            JsonNode root = JSON.readTree(rawArtifact);
            NormalizationState state = new NormalizationState();
            JsonNode normalized = processNode(root, null, state);
            if (!state.changed) {
                return rawArtifact;
            }
            return JSON.writeValueAsString(normalized);
        } catch (Exception e) {
            log.warn("Tool result image normalization failed: {}", e.getMessage());
            return rawArtifact;
        }
    }

    private static boolean mayContainImage(String raw) {
        return raw.contains("image") || raw.contains("screenshot") || raw.contains(FIELD_BLOB);
    }

    private JsonNode processNode(JsonNode node, String parentKey, NormalizationState state) {
        if (node == null || node.isNull()) {
            return node;
        }
        if (node.isObject()) {
            return processObject((ObjectNode) node, parentKey, state);
        }
        if (node.isArray()) {
            return processArray((ArrayNode) node, parentKey, state);
        }
        if (node.isTextual()) {
            return processText(node, parentKey, state);
        }
        return node;
    }

    private JsonNode processArray(ArrayNode array, String parentKey, NormalizationState state) {
        for (int i = 0; i < array.size(); i++) {
            JsonNode child = array.get(i);
            JsonNode processed = processNode(child, parentKey, state);
            if (processed != child) {
                array.set(i, processed);
            }
        }
        return array;
    }

    private JsonNode processText(JsonNode textNode, String parentKey, NormalizationState state) {
        String text = textNode.asText();
        if (!text.startsWith(DATA_URL_IMAGE_PREFIX)) {
            return textNode;
        }
        StoredImage stored = storeDataUrl(text, state);
        state.changed = true;
        String replacement = stored != null
                ? TimelineImageConstants.fileUrl(stored.fileKey())
                : OMITTED_TEXT;
        return JSON.getNodeFactory().textNode(replacement);
    }

    private JsonNode processObject(ObjectNode node, String parentKey, NormalizationState state) {
        String type = text(node, FIELD_TYPE);
        if (VALUE_TYPE_RESOURCE.equals(type)) {
            JsonNode resourceNode = node.get(FIELD_RESOURCE);
            if (resourceNode != null && resourceNode.isObject()) {
                ObjectNode resource = (ObjectNode) resourceNode;
                String mime = firstText(resource, FIELD_MIME_TYPE, FIELD_CONTENT_TYPE);
                if (mime == null) {
                    mime = firstText(node, FIELD_MIME_TYPE, FIELD_CONTENT_TYPE);
                }
                String blob = text(resource, FIELD_BLOB);
                if (blob != null && TimelineImageConstants.isImageContentType(mime)) {
                    StoredImage stored = storeBase64(blob, mime, state);
                    state.changed = true;
                    if (stored != null) {
                        return imageRefNode(stored);
                    }
                    resource.remove(FIELD_BLOB);
                    resource.put(FIELD_OMITTED, true);
                    return node;
                }
                String uri = text(resource, FIELD_URI);
                if (isHttpUrl(uri) && TimelineImageConstants.isImageContentType(mime)) {
                    state.changed = true;
                    return externalImageNode(uri, mime);
                }
            }
        }

        String mime = firstText(node, FIELD_CONTENT_TYPE, FIELD_MIME_TYPE);
        boolean imageMime = TimelineImageConstants.isImageContentType(mime);
        if (VALUE_TYPE_IMAGE.equals(type) || imageMime) {
            boolean handled = handleImageObject(node, mime, imageMime, state);
            if (handled) {
                return node;
            }
        }

        boolean imageContext = parentKey != null && IMAGE_KEYS.contains(parentKey);
        List<String> fieldNames = new ArrayList<>();
        node.fieldNames().forEachRemaining(fieldNames::add);
        for (String fieldName : fieldNames) {
            JsonNode child = node.get(fieldName);
            JsonNode processed = processNode(child, fieldName, state);
            if (processed != child) {
                node.set(fieldName, processed);
            }
        }

        String fileKey = text(node, FIELD_FILE_KEY);
        if (fileKey != null && (imageContext || imageMime || VALUE_TYPE_IMAGE.equals(type))) {
            ensureFileUrl(node, fileKey, state);
        }
        return node;
    }

    /** Handles objects that declare an image type/content type (MCP image block, generated image payload). */
    private boolean handleImageObject(ObjectNode node, String mime, boolean imageMime,
                                      NormalizationState state) {
        String payload = text(node, FIELD_DATA);
        if (payload == null) {
            payload = text(node, FIELD_BLOB);
        }
        String sourceMime = null;
        JsonNode source = node.get(FIELD_SOURCE);
        if (payload == null && source != null && source.isObject()) {
            ObjectNode sourceNode = (ObjectNode) source;
            payload = text(sourceNode, FIELD_DATA);
            if (payload == null) {
                payload = text(sourceNode, FIELD_BLOB);
            }
            sourceMime = firstText(sourceNode, FIELD_MEDIA_TYPE, FIELD_MIME_TYPE, FIELD_CONTENT_TYPE);
        }
        if (payload != null) {
            String effectiveMime = imageMime ? mime : sourceMime;
            StoredImage stored = storeBase64(payload, effectiveMime, state);
            node.remove(FIELD_DATA);
            node.remove(FIELD_BLOB);
            node.remove(FIELD_SOURCE);
            state.changed = true;
            if (stored != null) {
                node.put(FIELD_FILE_KEY, stored.fileKey());
                node.put(FIELD_CONTENT_TYPE, stored.contentType());
                node.put(FIELD_URL, TimelineImageConstants.fileUrl(stored.fileKey()));
                node.remove(FIELD_OMITTED);
            } else {
                node.put(FIELD_OMITTED, true);
            }
            return true;
        }
        String fileKey = text(node, FIELD_FILE_KEY);
        if (fileKey != null) {
            if (mime != null && text(node, FIELD_CONTENT_TYPE) == null && imageMime) {
                node.put(FIELD_CONTENT_TYPE, mime);
                state.changed = true;
            }
            ensureFileUrl(node, fileKey, state);
            return true;
        }
        return false;
    }

    private void ensureFileUrl(ObjectNode node, String fileKey, NormalizationState state) {
        if (text(node, FIELD_URL) == null && !isHttpUrl(text(node, FIELD_URI))) {
            node.put(FIELD_URL, TimelineImageConstants.fileUrl(fileKey));
            state.changed = true;
        }
    }

    private StoredImage storeDataUrl(String dataUrl, NormalizationState state) {
        int marker = dataUrl.indexOf(BASE64_MARKER);
        if (marker <= 0) {
            return null;
        }
        String mime = "image/" + dataUrl.substring(DATA_URL_IMAGE_PREFIX.length(), marker);
        String payload = dataUrl.substring(marker + BASE64_MARKER.length());
        return storeBase64(payload, mime, state);
    }

    private StoredImage storeBase64(String payload, String declaredMime, NormalizationState state) {
        if (payload == null || payload.isBlank()
                || state.storedCount >= TimelineImageConstants.MAX_IMAGES_PER_ARTIFACT) {
            return null;
        }
        String contentType = TimelineImageConstants.normalizeAllowedContentType(declaredMime);
        if (contentType == null) {
            return null;
        }
        String trimmed = payload.trim();
        if (trimmed.startsWith(DATA_URL_IMAGE_PREFIX)) {
            int marker = trimmed.indexOf(BASE64_MARKER);
            if (marker <= 0) {
                return null;
            }
            trimmed = trimmed.substring(marker + BASE64_MARKER.length());
        }
        byte[] bytes;
        try {
            bytes = Base64.getMimeDecoder().decode(trimmed);
        } catch (IllegalArgumentException e) {
            log.warn("Tool result image base64 decode failed: {}", e.getMessage());
            return null;
        }
        if (bytes.length == 0 || bytes.length > TimelineImageConstants.MAX_IMAGE_BYTES) {
            log.warn("Tool result image skipped: size={} exceeds limits", bytes.length);
            return null;
        }
        String fileKey = UUID.randomUUID().toString();
        String fileName = fileKey + TimelineImageConstants.extension(contentType);
        try {
            fileStorePort.save(FileStoreBizKeys.TIMELINE_IMAGE, fileKey, fileName, contentType, bytes);
        } catch (Exception e) {
            log.warn("Tool result image persist failed: {}", e.getMessage());
            return null;
        }
        state.storedCount++;
        return new StoredImage(fileKey, contentType);
    }

    private static JsonNode imageRefNode(StoredImage stored) {
        ObjectNode node = JSON.createObjectNode();
        node.put(FIELD_TYPE, VALUE_TYPE_IMAGE);
        node.put(FIELD_FILE_KEY, stored.fileKey());
        node.put(FIELD_CONTENT_TYPE, stored.contentType());
        node.put(FIELD_URL, TimelineImageConstants.fileUrl(stored.fileKey()));
        return node;
    }

    private static JsonNode externalImageNode(String url, String mime) {
        ObjectNode node = JSON.createObjectNode();
        node.put(FIELD_TYPE, VALUE_TYPE_IMAGE);
        node.put(FIELD_URL, url);
        if (mime != null) {
            node.put(FIELD_CONTENT_TYPE, mime);
        }
        return node;
    }

    private static String text(JsonNode node, String field) {
        if (node == null || !node.isObject()) {
            return null;
        }
        JsonNode value = node.get(field);
        if (value == null || value.isNull() || !value.isValueNode()) {
            return null;
        }
        String text = value.asText();
        return text == null || text.isBlank() ? null : text;
    }

    private static String firstText(ObjectNode node, String... fields) {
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

    private static final class NormalizationState {
        private int storedCount;
        private boolean changed;
    }

    private record StoredImage(String fileKey, String contentType) {
    }
}
