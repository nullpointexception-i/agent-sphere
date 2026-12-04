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
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Guard against null-unsafe collection factories.
 *
 * <p>{@code Map.copyOf()} are immutable and throw {@link NullPointerException}
 * when {@code get(null)} is called; {@code List.of(null)} / {@code Set.of(null)} throw at creation;
 * an immutable map with a null value also throws at creation. These regressions compile cleanly, so only a
 * source scan catches them.
 *
 * <p>Rules:
 * <ul>
 *   <li>R1: no-argument a no-argument immutable map (use a typed empty index or {@code Collections.emptyMap()});</li>
 *   <li>R2: an inline immutable map whose value comes from a known-nullable getter;</li>
 *   <li>R3: single-argument {@code List.of(x.getY())} / {@code Set.of(x.getY())} with a nullable getter;</li>
 *   <li>R4: {@code map.get(x.getY())} where the key getter is known to be nullable.</li>
 * </ul>
 *
 * <p>Only {@code src/main/java} trees are scanned; tests may build nullable fixtures.
 */
class CollectionNullSafetyScanTest {

    private static final String NULLABLE_GETTER_NAMES =
            "getOwnerUserId|getTargetUserId|getTargetAgentId|getNameKey|getDescriptionKey"
                    + "|getSenderId|getLastMessageId|getEventId|getAgentInstanceId|getSuperAgentId"
                    + "|getConfigValue|getDescription";

    /** Matches a call such as {@code app.getOwnerUserId()}. */
    private static final Pattern NULLABLE_GETTER =
            Pattern.compile("\\.\\s*(?:" + NULLABLE_GETTER_NAMES + ")\\s*\\(\\s*\\)");

    /** Matches {@code map.get(x.getOwnerUserId())}. */
    private static final Pattern MAP_GET_NULLABLE = Pattern.compile(
            "\\.get\\(\\s*[A-Za-z_][A-Za-z0-9_.]*\\s*\\.\\s*(?:"
                    + NULLABLE_GETTER_NAMES + ")\\s*\\(\\s*\\)\\s*\\)");

    /** Matches {@code Collectors.toMap(..., X::getOwnerUserId, ...)}. */
    private static final Pattern TO_MAP_NULLABLE = Pattern.compile(
            "Collectors\\.toMap\\([^;{}]*::\\s*(?:"
                    + NULLABLE_GETTER_NAMES + ")\\b");

    /** Matches a null literal inside a collection factory argument list (R6). */
    private static final Pattern NULL_LITERAL = Pattern.compile("(^|[,(])\\s*null\\s*($|[,)])");

    /** Matches a method declaration (with modifiers) returning {@code Map<...>}. */
    private static final Pattern MAP_RETURN = Pattern.compile(
            "\\b(?:public|private|protected|static|final|default|abstract|synchronized|native)"
                    + "\\s+(?:static\\s+)?Map\\s*<[^;{}()]*>\\s+\\w+\\s*\\(");

    /** Matches an interface method declaration without modifiers returning {@code Map<...>}. */
    private static final Pattern MAP_RETURN_INTERFACE = Pattern.compile(
            "(?m)^\\s*Map\\s*<[^;{}()]*>\\s+\\w+\\s*\\(");

    @Test
    @DisplayName("Production code avoids null-unsafe Map.of/List.of/Set.of and nullable-key map lookups")
    void noNullUnsafeCollectionUsage() throws IOException {
        Path repoRoot = findRepoRoot();
        assertNotNull(repoRoot, "Cannot locate backend source root from "
                + Paths.get("").toAbsolutePath());

        List<Path> javaRoots = new ArrayList<>();
        try (Stream<Path> tree = Files.walk(repoRoot)) {
            tree.filter(Files::isDirectory)
                    .filter(path -> path.toString().replace('\\', '/').endsWith("/src/main/java"))
                    .filter(path -> !path.toString().contains("target"))
                    .forEach(javaRoots::add);
        }
        assertTrue(javaRoots.size() >= 20,
                "Only " + javaRoots.size() + " source roots found under " + repoRoot
                        + "; the scan path is probably wrong");

        List<String> violations = new ArrayList<>();
        for (Path javaRoot : javaRoots) {
            try (Stream<Path> tree = Files.walk(javaRoot)) {
                tree.filter(path -> path.toString().endsWith(".java"))
                        .filter(path -> !path.toString().contains("target"))
                        .forEach(path -> inspect(repoRoot, path, violations));
            }
        }
        violations.sort(String::compareTo);
        assertTrue(violations.isEmpty(),
                () -> "Null-unsafe collection usage found:\n  " + String.join("\n  ", violations));
    }

    private void inspect(Path repoRoot, Path file, List<String> violations) {
        try {
            String source = Files.readString(file, StandardCharsets.UTF_8);
            String code = sanitize(source);
            String relative = repoRoot.relativize(file).toString().replace('\\', '/');

            inspectFactory(code, relative, "Map.of", "R1", true, violations);
            inspectFactory(code, relative, "List.of", "R3", false, violations);
            inspectFactory(code, relative, "Set.of", "R3", false, violations);

            Matcher toMap = TO_MAP_NULLABLE.matcher(code);
            while (toMap.find()) {
                violations.add(relative + ":" + lineNumber(code, toMap.start())
                        + " R5 " + truncate(toMap.group()));
            }

            Matcher mapReturn = MAP_RETURN.matcher(code);
            while (mapReturn.find()) {
                violations.add(relative + ":" + lineNumber(code, mapReturn.start())
                        + " R7 " + truncate(mapReturn.group()));
            }
            Matcher mapReturnInterface = MAP_RETURN_INTERFACE.matcher(code);
            while (mapReturnInterface.find()) {
                violations.add(relative + ":" + lineNumber(code, mapReturnInterface.start())
                        + " R7 " + truncate(mapReturnInterface.group()));
            }

            for (String text : code.split("\\R")) {
                Matcher matcher = MAP_GET_NULLABLE.matcher(text);
                if (matcher.find()) {
                    violations.add(relative + " R4 " + matcher.group().trim());
                }
            }
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read " + file, e);
        }
    }

    /**
     * Blanks out comments and string/char literals while preserving line breaks and offsets, so a
     * Javadoc mentioning a no-argument immutable map or a message containing the same text is not flagged.
     */
    private String sanitize(String source) {
        char[] out = source.toCharArray();
        boolean lineComment = false;
        boolean blockComment = false;
        boolean string = false;
        boolean character = false;
        boolean escaped = false;
        for (int i = 0; i < out.length; i++) {
            char c = out[i];
            char next = i + 1 < out.length ? out[i + 1] : 0;
            if (lineComment) {
                if (c == '\n') {
                    lineComment = false;
                } else {
                    out[i] = ' ';
                }
                continue;
            }
            if (blockComment) {
                if (c == '*' && next == '/') {
                    out[i] = ' ';
                    out[i + 1] = ' ';
                    i++;
                    blockComment = false;
                } else if (c != '\n') {
                    out[i] = ' ';
                }
                continue;
            }
            if (string || character) {
                if (escaped) {
                    out[i] = ' ';
                    escaped = false;
                } else if (c == '\\') {
                    out[i] = ' ';
                    escaped = true;
                } else if ((string && c == '"') || (character && c == '\'')) {
                    out[i] = ' ';
                    string = false;
                    character = false;
                } else if (c != '\n') {
                    out[i] = ' ';
                }
                continue;
            }
            if (c == '/' && next == '/') {
                out[i] = ' ';
                out[i + 1] = ' ';
                i++;
                lineComment = true;
            } else if (c == '/' && next == '*') {
                out[i] = ' ';
                out[i + 1] = ' ';
                i++;
                blockComment = true;
            } else if (c == '"') {
                out[i] = ' ';
                string = true;
            } else if (c == '\'') {
                out[i] = ' ';
                character = true;
            }
        }
        return new String(out);
    }

    private void inspectFactory(String source, String relative, String factory,
                                String rule, boolean mapFactory, List<String> violations) {
        int from = 0;
        while (true) {
            int index = source.indexOf(factory + "(", from);
            if (index < 0) {
                return;
            }
            if (index > 0 && isIdentifierPart(source.charAt(index - 1))) {
                from = index + factory.length();
                continue;
            }
            int open = index + factory.length();
            int close = matchingParen(source, open);
            if (close < 0) {
                return;
            }
            String args = source.substring(open + 1, close);
            List<String> values = topLevelArguments(args);
            int line = lineNumber(source, index);

            for (String value : values) {
                if ("null".equals(value.trim())) {
                    violations.add(relative + ":" + line + " R6 " + factory + "(null)");
                }
            }
            if (mapFactory && values.isEmpty()) {
                violations.add(relative + ":" + line + " " + rule + " empty " + factory + "()");
            }
            if (mapFactory && values.size() > 1) {
                for (int i = 1; i < values.size(); i += 2) {
                    if (NULLABLE_GETTER.matcher(values.get(i)).find()) {
                        violations.add(relative + ":" + line + " R2 " + truncate(values.get(i)));
                    }
                }
            }
            if (!mapFactory && values.size() == 1
                    && NULLABLE_GETTER.matcher(values.get(0)).find()) {
                violations.add(relative + ":" + line + " " + rule + " " + truncate(values.get(0)));
            }
            from = close + 1;
        }
    }

    /** Splits the argument list at top-level commas (ignores nested calls and strings). */
    private List<String> topLevelArguments(String args) {
        List<String> result = new ArrayList<>();
        if (args.isBlank()) {
            return result;
        }
        int depth = 0;
        boolean inString = false;
        char quote = 0;
        StringBuilder current = new StringBuilder();
        for (int i = 0; i < args.length(); i++) {
            char c = args.charAt(i);
            if (inString) {
                current.append(c);
                if (c == '\\' && i + 1 < args.length()) {
                    current.append(args.charAt(++i));
                } else if (c == quote) {
                    inString = false;
                }
                continue;
            }
            if (c == '"' || c == '\'') {
                inString = true;
                quote = c;
                current.append(c);
                continue;
            }
            if (c == '(' || c == '{' || c == '[') {
                depth++;
            } else if (c == ')' || c == '}' || c == ']') {
                depth--;
            } else if (c == ',' && depth == 0) {
                result.add(current.toString().trim());
                current.setLength(0);
                continue;
            }
            current.append(c);
        }
        if (!current.toString().isBlank()) {
            result.add(current.toString().trim());
        }
        return result;
    }

    private int matchingParen(String source, int open) {
        int depth = 0;
        boolean inString = false;
        char quote = 0;
        for (int i = open; i < source.length(); i++) {
            char c = source.charAt(i);
            if (inString) {
                if (c == '\\') {
                    i++;
                } else if (c == quote) {
                    inString = false;
                }
                continue;
            }
            if (c == '"' || c == '\'') {
                inString = true;
                quote = c;
            } else if (c == '(') {
                depth++;
            } else if (c == ')') {
                depth--;
                if (depth == 0) {
                    return i;
                }
            }
        }
        return -1;
    }

    private static boolean isIdentifierPart(char c) {
        return Character.isLetterOrDigit(c) || c == '_' || c == '$';
    }

    private static int lineNumber(String source, int index) {
        int line = 1;
        for (int i = 0; i < index && i < source.length(); i++) {
            if (source.charAt(i) == '\n') {
                line++;
            }
        }
        return line;
    }

    private static String truncate(String value) {
        String oneLine = value.replaceAll("\\s+", " ").trim();
        return oneLine.length() <= 120 ? oneLine : oneLine.substring(0, 120) + "...";
    }

    private Path findRepoRoot() {
        Path current = Paths.get("").toAbsolutePath();
        while (current != null) {
            if (Files.isDirectory(current.resolve("agent-sphere-common"))) {
                return current;
            }
            current = current.getParent();
        }
        return null;
    }
}
