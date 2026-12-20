package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobChannel;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.event.BackgroundJobCancelledEvent;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.runtime.kernel.contract.CliExecutionBinding;
import com.buukle.agent.runtime.kernel.exception.KernelErrorCode;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Component
public class CliExecutorService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private static final int MAX_OUTPUT_BYTES = 100 * 1024;
    private static final long PROCESS_POLL_MILLIS = 500L;
    private static final long WATCHER_JOIN_MILLIS = 2_000L;
    private static final String OS_NAME = System.getProperty("os.name").toLowerCase();
    private static final boolean IS_WINDOWS = OS_NAME.contains("win");
    private static final String KEY_EXIT_CODE = "exitCode";
    private static final String KEY_STDOUT = "stdout";
    private static final String KEY_STDERR = "stderr";
    private static final String TRUNCATION_MESSAGE = "\n... [output truncated at 100KB]";
    private static final String LEFTOVER_NOTE =
            "\n[background child processes were terminated because this CLI call is synchronous]";
    private static final String TIMEOUT_TEMPLATE = "CLI command timed out after %ds";
    private static final String RUNNING_RECEIPT_TEMPLATE =
            "{\"status\":\"%s\",\"jobId\":\"%s\",\"summary\":\"%s\"}";
    private static final String EMPTY_RESULT_TEMPLATE =
            "{\"exitCode\":0,\"stdout\":\"\",\"stderr\":\"\"}";

    private final long defaultTimeoutSeconds;
    private final BackgroundJobSpi backgroundJobSpi;
    private final Map<String, ManagedCliProcess> activeProcesses = new ConcurrentHashMap<>();

    public CliExecutorService(AgentRuntimeProperties properties, BackgroundJobSpi backgroundJobSpi) {
        this.defaultTimeoutSeconds = properties.getTool().getCliTimeout().getSeconds();
        this.backgroundJobSpi = backgroundJobSpi;
    }

    /** Execution identity carried by runtime tool calls so CLI work can be tracked by the background-job lifecycle. */
    public record ExecutionTarget(Long sessionId, Long runId, String callId, String toolName,
                                  String displayNameCn, String displayNameEn) {
    }

    private static final class ManagedCliProcess {
        private final Process process;
        private final Set<ProcessHandle> descendants = ConcurrentHashMap.newKeySet();
        private final AtomicBoolean cancelRequested = new AtomicBoolean(false);

        private ManagedCliProcess(Process process) {
            this.process = process;
        }

        private void trackDescendants() {
            try {
                process.toHandle().descendants().forEach(descendants::add);
                for (ProcessHandle tracked : descendants) {
                    if (tracked.isAlive()) {
                        tracked.descendants().forEach(descendants::add);
                    }
                }
            } catch (Exception ignored) {
                // best effort: process tree may already be gone
            }
        }

        private boolean hasLiveDescendants() {
            trackDescendants();
            return descendants.stream().anyMatch(ProcessHandle::isAlive);
        }

        private void killTree() {
            cancelRequested.set(true);
            try {
                if (IS_WINDOWS && process.isAlive()) {
                    Process killer = new ProcessBuilder("taskkill", "/PID", String.valueOf(process.pid()),
                            "/T", "/F").redirectErrorStream(true).start();
                    killer.waitFor(2, TimeUnit.SECONDS);
                }
            } catch (Exception e) {
                log.debug("CLI taskkill fallback failed: {}", e.getMessage());
            }
            List<ProcessHandle> snapshot = new ArrayList<>(descendants);
            try {
                process.descendants().forEach(snapshot::add);
            } catch (Exception ignored) {
                // process may already be gone
            }
            for (ProcessHandle descendant : snapshot) {
                try {
                    if (descendant.isAlive()) {
                        descendant.destroyForcibly();
                    }
                } catch (Exception ignored) {
                    // already gone
                }
            }
            try {
                if (process.isAlive()) {
                    process.destroyForcibly();
                }
            } catch (Exception ignored) {
                // already gone
            }
        }
    }

    private static String toJsonString(String s) {
        if (s == null) return "\"\"";
        return "\"" + s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
                .replace("\t", "\\t") + "\"";
    }

    public String execute(CliExecutionBinding binding, String argumentsJson, ExecutionTarget target) {
        String commandTemplate = binding.commandTemplate();
        String workingDir = binding.workingDir();

        String resolvedCommand = renderTemplate(commandTemplate, parseArguments(argumentsJson));

        log.info("Executing CLI command: workingDir={}, command={}", workingDir, resolvedCommand);

        String jobId = UUID.randomUUID().toString();
        try {
            backgroundJobSpi.start(BackgroundJobStartCommand.builder()
                    .jobId(jobId)
                    .sessionId(target.sessionId())
                    .runId(target.runId())
                    .callId(target.callId())
                    .toolName(target.toolName())
                    .displayNameCn(target.displayNameCn())
                    .displayNameEn(target.displayNameEn())
                    .channel(BackgroundJobChannel.CLI.name())
                    .argumentsJson(argumentsJson)
                    .timeoutSeconds(defaultTimeoutSeconds)
                    .deliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC)
                    .build());
        } catch (Exception e) {
            throw new BizException(KernelErrorCode.TOOL_EXECUTION_FAILED,
                    "CLI job registration failed: " + e.getMessage());
        }

        Process process;
        try {
            ProcessBuilder pb = new ProcessBuilder();
            pb.directory(workingDir != null && !workingDir.isBlank()
                    ? new java.io.File(workingDir) : null);
            if (IS_WINDOWS) {
                pb.command("cmd.exe", "/c", resolvedCommand);
            } else {
                pb.command("sh", "-c", resolvedCommand);
            }
            pb.redirectErrorStream(true);
            process = pb.start();
        } catch (Exception e) {
            backgroundJobSpi.settle(BackgroundJobResult.builder()
                    .jobId(jobId)
                    .status(BackgroundJobStatus.FAILED.name())
                    .errorCode("cli_spawn_failed")
                    .errorMessage(e.getMessage())
                    .resultSummary(e.getMessage())
                    .build());
            throw new BizException(KernelErrorCode.TOOL_EXECUTION_FAILED, "CLI execution error: " + e.getMessage());
        }

        ManagedCliProcess managed = new ManagedCliProcess(process);
        activeProcesses.put(jobId, managed);
        StringBuffer output = new StringBuffer();
        Thread reader = Thread.ofVirtual().name("cli-reader-" + jobId).start(() -> readOutput(process, output));
        Thread.ofVirtual().name("cli-watcher-" + jobId).start(
                () -> watchProcess(jobId, managed, output, reader));

        long waitMillis = Math.max(1_000L, defaultTimeoutSeconds * 1_000L);
        SyncWaitOutcome outcome = backgroundJobSpi.awaitSyncOutcome(jobId, waitMillis);
        if (outcome instanceof SyncWaitOutcome.Detached) {
            return runningReceipt(jobId, BackgroundJobConstants.DETACHED_RECEIPT_MESSAGE);
        }
        if (outcome instanceof SyncWaitOutcome.TimedOut) {
            throw new BizException(KernelErrorCode.TOOL_EXECUTION_FAILED,
                    String.format(TIMEOUT_TEMPLATE, defaultTimeoutSeconds));
        }
        BackgroundJobVO settled = outcome instanceof SyncWaitOutcome.Terminal terminal ? terminal.job() : null;
        if (settled == null) {
            throw new BizException(KernelErrorCode.TOOL_EXECUTION_FAILED,
                    String.format(TIMEOUT_TEMPLATE, defaultTimeoutSeconds));
        }
        String resultJson = settled.getResultJson();
        if (resultJson != null && !resultJson.isBlank()) {
            return resultJson;
        }
        if (BackgroundJobStatus.SUCCEEDED.name().equals(settled.getStatus())) {
            return EMPTY_RESULT_TEMPLATE;
        }
        String message = settled.getErrorMessage() != null && !settled.getErrorMessage().isBlank()
                ? settled.getErrorMessage() : String.format(TIMEOUT_TEMPLATE, defaultTimeoutSeconds);
        throw new BizException(KernelErrorCode.TOOL_EXECUTION_FAILED, message);
    }

    private void watchProcess(String jobId, ManagedCliProcess managed, StringBuffer output, Thread reader) {
        int exitCode = 1;
        try {
            while (!managed.process.waitFor(PROCESS_POLL_MILLIS, TimeUnit.MILLISECONDS)) {
                managed.trackDescendants();
            }
            exitCode = managed.process.exitValue();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.debug("CLI process wait failed: jobId={} error={}", jobId, e.getMessage());
        }
        try {
            reader.join(WATCHER_JOIN_MILLIS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        boolean leftover = managed.hasLiveDescendants();
        if (leftover) {
            BackgroundJobVO current = backgroundJobSpi.get(jobId);
            boolean background = current != null
                    && !BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(current.getDeliveryMode());
            if (background) {
                waitForDescendants(managed);
            } else {
                managed.killTree();
                output.append(LEFTOVER_NOTE);
            }
        }
        String text = output.toString().trim();
        String resultJson = buildResult(exitCode, exitCode == 0 ? text : "", exitCode == 0 ? "" : text);
        boolean success = exitCode == 0 && !managed.cancelRequested.get();
        BackgroundJobResult result = BackgroundJobResult.builder()
                .jobId(jobId)
                .status(success ? BackgroundJobStatus.SUCCEEDED.name() : BackgroundJobStatus.FAILED.name())
                .resultJson(resultJson)
                .resultSummary(success ? "CLI command exited with code 0" : "CLI command failed")
                .errorCode(success ? null : "cli_exit_" + exitCode)
                .errorMessage(success ? null : "CLI command exited with code " + exitCode)
                .build();
        backgroundJobSpi.settle(result);
        activeProcesses.remove(jobId);
    }

    private static void waitForDescendants(ManagedCliProcess managed) {
        while (managed.hasLiveDescendants()) {
            try {
                Thread.sleep(PROCESS_POLL_MILLIS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                managed.killTree();
                return;
            }
        }
    }

    private static void readOutput(Process process, StringBuffer output) {
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            int bytes = 0;
            while ((line = reader.readLine()) != null) {
                bytes += line.getBytes(StandardCharsets.UTF_8).length;
                if (bytes > MAX_OUTPUT_BYTES) {
                    output.append(TRUNCATION_MESSAGE);
                    break;
                }
                output.append(line).append("\n");
            }
        } catch (IOException ignored) {
            // stream closed during cancellation
        }
    }

    private String runningReceipt(String jobId, String summary) {
        return String.format(RUNNING_RECEIPT_TEMPLATE,
                BackgroundJobConstants.STATUS_RUNNING, jobId, summary);
    }

    @EventListener
    public void onCancelled(BackgroundJobCancelledEvent event) {
        if (event == null || event.jobId() == null
                || !BackgroundJobChannel.CLI.name().equalsIgnoreCase(event.channel())) {
            return;
        }
        ManagedCliProcess managed = activeProcesses.get(event.jobId());
        if (managed == null) {
            return;
        }
        log.info("CLI job cancel requested: jobId={} tool={}", event.jobId(), event.toolName());
        managed.killTree();
    }

    private KeyedList<String, String> parseArguments(String argumentsJson) {
        List<KeyedValue<String, String>> result = new ArrayList<>();
        if (argumentsJson == null || argumentsJson.isBlank()) return KeyedList.empty();
        try {
            Map<String, Object> map = JSON.readValue(argumentsJson, MAP_TYPE);
            for (Map.Entry<String, Object> entry : map.entrySet()) {
                result.add(new KeyedValue<>(entry.getKey(),
                        entry.getValue() != null ? entry.getValue().toString() : ""));
            }
        } catch (Exception e) {
            log.warn("Failed to parse CLI arguments JSON: {}", argumentsJson, e);
        }
        return KeyedList.fromEntries(result);
    }

    private String renderTemplate(String template, KeyedList<String, String> args) {
        String result = template;
        for (KeyedValue<String, String> entry : args.entries()) {
            result = result.replace("${" + entry.key() + "}",
                    entry.value() != null ? entry.value() : "");
        }
        return result;
    }

    private String buildResult(int exitCode, String stdout, String stderr) {
        return "{" +
                "\"" + KEY_EXIT_CODE + "\":" + exitCode + "," +
                "\"" + KEY_STDOUT + "\":" + toJsonString(stdout) + "," +
                "\"" + KEY_STDERR + "\":" + toJsonString(stderr) +
                "}";
    }
}
