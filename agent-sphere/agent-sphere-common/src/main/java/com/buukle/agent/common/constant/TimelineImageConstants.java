package com.buukle.agent.common.constant;

import java.util.Set;

/**
 * Shared limits and helpers for timeline images produced by tools/agents.
 *
 * <p>Inline base64 image payloads are persisted into {@code agent_file_store} under
 * {@link FileStoreBizKeys#TIMELINE_IMAGE} and then referenced by {@code /api/v1/files/{fileKey}}.
 */
public final class TimelineImageConstants {

    /** MIME types accepted for timeline images (SVG is deliberately excluded). */
    public static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/png", "image/webp", "image/gif");

    /** Maximum decoded bytes for a single timeline image. */
    public static final long MAX_IMAGE_BYTES = 8L * 1024 * 1024;

    /** Maximum images stored from one tool result (guards against runaway result payloads). */
    public static final int MAX_IMAGES_PER_ARTIFACT = 8;

    /** Fallback content type used for legacy screenshot references without a contentType. */
    public static final String DEFAULT_CONTENT_TYPE = "application/octet-stream";

    /** Public files endpoint path prefix (built from {@link ApiPrefix#FILES}). */
    public static final String FILES_PATH_PREFIX = ApiPrefix.FILES + "/";

    private TimelineImageConstants() {
    }

    /** Public download URL path for a stored timeline image. */
    public static String fileUrl(String fileKey) {
        return FILES_PATH_PREFIX + fileKey;
    }

    /** Normalizes an image content type (lowercase, strips parameters, maps image/jpg to image/jpeg). */
    public static String normalizeAllowedContentType(String raw) {
        if (raw == null) {
            return null;
        }
        String normalized = raw.toLowerCase().split(";")[0].trim();
        if ("image/jpg".equals(normalized)) {
            normalized = "image/jpeg";
        }
        return ALLOWED_CONTENT_TYPES.contains(normalized) ? normalized : null;
    }

    /** Whether a raw content type declares an image. */
    public static boolean isImageContentType(String raw) {
        return raw != null && raw.toLowerCase().split(";")[0].trim().startsWith("image/");
    }

    /** File extension (with dot) for a normalized content type. */
    public static String extension(String contentType) {
        return switch (contentType) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            case "image/gif" -> ".gif";
            default -> ".jpg";
        };
    }
}
