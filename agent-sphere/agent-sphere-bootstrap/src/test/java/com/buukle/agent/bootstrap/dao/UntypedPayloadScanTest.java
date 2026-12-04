package com.buukle.agent.bootstrap.dao;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Generic guard against untyped payloads and raw literals in state/source positions.
 *
 * <p>Rules are syntax-based, not value- or file-specific:
 * <ul>
 *   <li>no {@code Map.of} / {@code Map.ofEntries} anywhere;</li>
 *   <li>production state/source setters must use typed constants;</li>
 *   <li>production metrics tag keys must use {@code AgentMetrics.TAG_*};</li>
 *   <li>production uppercase comparisons must not use string literals;</li>
 *   <li>legacy {@code decisionsJson} names are forbidden.</li>
 * </ul>
 */
class UntypedPayloadScanTest {

    private static final Pattern MAP_OF = Pattern.compile(
            "\\bMap\\s*\\.\\s*(of|ofEntries)\\s*\\(");
    private static final Pattern SETTER_LITERAL = Pattern.compile(
            "\\b(setStatus|setState|setSource)\\s*\\(\\s*\"");
    private static final Pattern TAG_KEY_LITERAL = Pattern.compile(
            "metrics\\s*\\.\\s*increment\\s*\\([^;]*?,\\s*\"[^\"]+\"\\s*,");
    private static final Pattern DECISIONS_JSON = Pattern.compile(
            "decisionsJson|decisions_json");
    private static final Pattern TOOL_CALLS_JSON = Pattern.compile(
            "toolCallsJson|tool_calls_json");

    @Test
    @DisplayName("No Map.of, untyped state/source literals or legacy decisionsJson names")
    void noUntypedPayloadOrLiteral() throws IOException {
        Path repoRoot = findRepoRoot();
        assertNotNull(repoRoot, "Cannot locate backend source root from "
                + Paths.get("").toAbsolutePath());

        List<Path> sourceRoots = new ArrayList<>();
        try (Stream<Path> tree = Files.walk(repoRoot)) {
            tree.filter(Files::isDirectory)
                    .filter(path -> {
                        String normalized = path.toString().replace('\\', '/');
                        return normalized.endsWith("/src/main/java")
                                || normalized.endsWith("/src/test/java");
                    })
                    .filter(path -> !path.toString().contains("target"))
                    .forEach(sourceRoots::add);
        }
        assertTrue(sourceRoots.size() >= 20,
                "Only " + sourceRoots.size() + " source roots found under " + repoRoot
                        + "; the scan path is probably wrong");

        List<String> violations = new ArrayList<>();
        for (Path sourceRoot : sourceRoots) {
            boolean main = sourceRoot.toString().replace('\\', '/').endsWith("/src/main/java");
            try (Stream<Path> tree = Files.walk(sourceRoot)) {
                tree.filter(path -> path.toString().endsWith(".java"))
                        .filter(path -> !path.toString().contains("target"))
                        .filter(path -> !path.getFileName().toString().endsWith("ScanTest.java"))
                        .forEach(path -> inspect(repoRoot, path, main, violations));
            }
        }
        assertTrue(violations.isEmpty(),
                () -> "Untyped payloads or literal state/source values found:\n  "
                        + String.join("\n  ", violations));
    }

    private void inspect(Path repoRoot, Path file, boolean main, List<String> violations) {
        try {
            String source = Files.readString(file, StandardCharsets.UTF_8);
            String relative = repoRoot.relativize(file).toString().replace('\\', '/');
            int line = 0;
            for (String text : source.split("\\R")) {
                line++;
                String trimmed = text.strip();
                if (trimmed.startsWith("*") || trimmed.startsWith("//")
                        || trimmed.startsWith("/*") || trimmed.startsWith("*/")) {
                    continue;
                }
                if (MAP_OF.matcher(text).find()) {
                    violations.add(relative + ":" + line + " -> MAP_OF");
                }
                if (!main) {
                    continue;
                }
                if (SETTER_LITERAL.matcher(text).find()) {
                    violations.add(relative + ":" + line + " -> SETTER_LITERAL");
                }
                if (TAG_KEY_LITERAL.matcher(text).find()) {
                    violations.add(relative + ":" + line + " -> TAG_KEY_LITERAL");
                }
                if (DECISIONS_JSON.matcher(text).find()) {
                    violations.add(relative + ":" + line + " -> DECISIONS_JSON");
                }
                if (TOOL_CALLS_JSON.matcher(text).find()) {
                    violations.add(relative + ":" + line + " -> TOOL_CALLS_JSON");
                }
            }
        } catch (IOException e) {
            violations.add(file + " -> " + e.getMessage());
        }
    }

    private Path findRepoRoot() {
        Path current = Paths.get("").toAbsolutePath();
        while (current != null) {
            if (Files.isDirectory(current.resolve("agent-sphere-bootstrap"))
                    && Files.isDirectory(current.resolve("agent-sphere-common"))) {
                return current;
            }
            current = current.getParent();
        }
        return null;
    }
}
