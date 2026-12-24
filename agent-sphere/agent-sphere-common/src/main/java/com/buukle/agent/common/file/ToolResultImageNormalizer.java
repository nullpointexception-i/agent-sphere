package com.buukle.agent.common.file;

/**
 * Normalizes a tool-result artifact before it is persisted, mirrored to the model, or pushed over SSE.
 *
 * <p>Inline image payloads (MCP image blocks, data URLs, base64 fields) are stored through
 * {@link FileStorePort} and replaced with lightweight {@code fileKey} + {@code url} references so the
 * timeline can render previews without carrying megabytes of base64. Non-image payloads are returned
 * unchanged; failures are soft and never block the tool result itself.
 */
public interface ToolResultImageNormalizer {

    /** Returns the normalized artifact JSON (or the original raw artifact when nothing changed). */
    String normalize(String rawArtifact);
}
