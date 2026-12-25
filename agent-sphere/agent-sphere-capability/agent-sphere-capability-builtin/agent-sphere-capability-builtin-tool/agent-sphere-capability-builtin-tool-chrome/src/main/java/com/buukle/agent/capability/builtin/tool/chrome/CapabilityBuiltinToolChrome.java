package com.buukle.agent.capability.builtin.tool.chrome;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.dto.ChromeExecuteContext;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.dto.ChromeJobRecoveryDTO;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo.ChromeResultVO;
import com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo.ChromeRunningResultVO;
import com.buukle.agent.capability.builtin.tool.spi.CapabilityBuiltinToolSpi;
import com.buukle.agent.capability.builtin.tool.spi.constant.BuiltinToolConstants;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteContext;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ToolInfoVO;
import com.buukle.agent.capability.builtin.tool.spi.util.ToolSchemaUtil;
import com.buukle.agent.common.chrome.ChromeCallbackDTO;
import com.buukle.agent.common.chrome.ChromeCallbackResultSpi;
import com.buukle.agent.common.chrome.ChromeCommandDTO;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobChannel;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.util.json.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Pattern;

@Slf4j
@Component
public class CapabilityBuiltinToolChrome implements CapabilityBuiltinToolSpi, ChromeCallbackResultSpi {

    private static final String DESCRIPTION = """
            Chrome browser automation (one command at a time). Actions are synchronous: every call
            waits for the real result from the browser and returns it directly. Do not poll and do not
            call wait for a browser command; only explicit background tasks return a jobId.
            0. After navigate, call getContent(mode=snapshot) FIRST and read `frames` + each item's `frame`; operate on the owning same-origin frame. Never blind-click a shell page.
            1. navigate(url)
            2. getContent: snapshot (visible interactive elements with stable `ref`, role/name/frame/domHash; best default), summary (inputs/buttons/forms/nav/sections/dialogs), axtree (browser accessibility tree; OBSERVATION ONLY), query(selector) (confirm active chips/dropdowns; >100 matches => tooBroad), extract(selector, fields) (read repeated cards/list blocks in ONE call), containers(selectors) (cross-frame presence map), ready(selectors, waitMs) (one-shot readiness + frames/containers). readInput(selector|ref|text, scope?) echoes current value.
            3. click(ref|selector|text) (auto-waits; use occurrence/scope for duplicates). Read `changed`, `_selfChanged` (target itself changed), `_clickable`, `_hints`, `_url`. If changed=false and no URL change the page did NOT react - do not re-read blindly; try another approach or wait.
            4. type(selector|ref, text, append?, submit?) (SPA-safe; `_echo`/`_echo_ok`; clear+retype if echo mismatch).
            5. key(key) - Enter/Tab/Escape/Backspace/ArrowDown etc.
            6. select(selector|ref, value|label)
            7. scroll(direction, amount?) or scroll(selector|ref)
            8. hover(selector/text) - reveal JS flyouts.
            9. upload(selector|ref, fileName, fileBase64, fileType?)
            10. Waiting: use the global `wait` tool or getContent(mode=ready, selectors, waitMs). Chrome has NO wait action.
            11. closeDialogs
            12. executeJS - LAST RESORT (strict CSP may block). READ-ONLY ONLY; must return small JSON. Navigation writes are rejected (js_navigation_blocked). Older embedded browser clients may disable executeJS and return invalid_request; fall back to getContent/click/type. Do not retry csp_blocked/detached - re-read snapshot and use click/type.
              NEVER use executeJS for long-running loops, polling, sleeps, delays, or waiting.
              - Need to wait: call the global `wait` tool.
              - Need to process many items: split into small steps; each executeJS is one short single-purpose read.
              - Do not use setTimeout / setInterval / long await loops inside executeJS.
              - Keep each executeJS under ~7 seconds.
            13. Tabs: links opening a new tab auto-switch (`_newTabId`/`_newTabUrl`); pass `tabId` to target one.
            14. Per-command timeout: seconds 2-30 (navigate 30s, executeJS 30s, others 15s).
            15. frameId=0 addresses the TOP frame only; null broadcasts across same-origin frames.
            16. Expanding panels: hover/click trigger -> getContent(mode=ready, selectors:['[role=listbox] li'], waitMs) -> query to confirm -> click the scoped item. Never click an empty/absent li.
            17. Filters: set-then-verify each one; check active chips/container text and `_hints.count`; do not batch-set filters.
            18. Concurrency guard: one command at a time per session/tab. Calls are serialized automatically; never burst parallel browser actions.
            19. Repeated-failure guard: the same action+target failing twice returns repeated_failure - switch strategy.
            20. screenshot(scope=viewport|full, format, quality): viewport is the only clickAt target; the screenshot image is returned with the result.
            21. clickAt(x, y): device-pixel coordinates of the LAST viewport screenshot; check `changed`/`_clickable`.
            Rules: prefer snapshot+ref; use `_hints.dialogs`/`chips`; not_found/not_interactable -> wait/ready or re-snapshot (refs may shift); never blindly retry csp/detached; click/type/hover/key use trusted CDP input; ambiguous/occluded/not_interactable/wrong_site have specific handling; check `_selfChanged` before declaring failure. When a page redirects to a login/verification wall or returns login_required/risk_challenge, stop immediately and ask the user to re-authenticate; never retry navigate or executeJS to bypass it. When a filter returns 0, report the filter conditions; never lower the task's acceptance criteria. Results include errorCategory/method/warning.
            """;
    private static final long NAVIGATE_TIMEOUT_SECONDS = 30;
    // Interaction actions (click/type/hover/key/select/upload/...) get 15s: the action itself takes
    // milliseconds, but on the extension side write actions now draw the cursor first (1.5s barrier)
    // plus a CDP human-like trajectory, and the background service worker occasionally cold-starts,
    // so 10s is too tight. 15s is still far below the extension's COMMAND_LEASE_MS=60s and leaves
    // room for "giving up on the backend side would trip the concurrency guard": worst case
    // 2x15s+0.3s = 30.3s, still < the global tool.execution-timeout 60s.
    private static final long ACTION_TIMEOUT_SECONDS = 15;
    // executeJS is the only action that may legitimately take long (waiting for page conditions or
    // async endpoints can take over ten seconds), so it gets 30s on its own. The extension's
    // EXECJS_TIMEOUT_MS=27s returns a clean timeout first, which beats the backend giving up -
    // otherwise the extension still holds the lease, the late callback is dropped, and the next
    // command trips the concurrency guard again.
    private static final long EXECUTEJS_TIMEOUT_SECONDS = 30;
    private static final long MAX_COMMAND_TIMEOUT_SECONDS = 30;

    private static final String ACTION_NAVIGATE = "navigate";
    private static final String ACTION_EXECUTE_JS = "executeJS";
    private static final String ACTION_CLICK = "click";
    private static final String ACTION_TYPE = "type";
    private static final String ACTION_SCREENSHOT = "screenshot";
    private static final String ACTION_CLICK_AT = "clickAt";

    private static final String ERR_NAVIGATE_URL = "url is required for navigate action. Example: {\"action\":\"navigate\",\"url\":\"https://example.com\"}";
    private static final String ERR_SELECTOR_REQUIRED = "selector is required for %s action";

    // ---- Consecutive-failure guard: stop after the same session+action+target fails repeatedly, to avoid burning task turns ----
    private static final int CONSECUTIVE_FAIL_LIMIT = 2;
    private static final long FAIL_TRACK_TTL_MILLIS = 10 * 60 * 1000L;
    private static final String ERROR_CATEGORY_REPEATED = "repeated_failure";
    private static final String ERROR_CATEGORY_INVALID_REQUEST = "invalid_request";
    private static final String ERROR_CATEGORY_TIMEOUT = "timeout";
    private static final String ERROR_CATEGORY_CANCELLED = "cancelled";
    private static final String ERROR_CATEGORY_UNKNOWN = "unknown";
    /** Navigation write in executeJS - see JS_NAVIGATION_WRITE_PATTERNS. */
    private static final String ERROR_CATEGORY_JS_NAVIGATION_BLOCKED = "js_navigation_blocked";

    /**
     * **Execution scope** of executeJS: read-only only (read the DOM / values / compute and return
     * small JSON).
     *
     * <p>The patterns below are **navigation writes** and are always rejected. Reason: scripted
     * navigation (especially {@code location.href = ...} and {@code history.back()}) bypasses the
     * real click path and the referer/click context, making it the strongest automation fingerprint -
     * production tasks were flagged exactly because of this and redirected to the site's risk
     * verification page. Opening details or going back must use click and platform controls.
     *
     * <p>This is meant to **keep a cooperative agent on the right path**, not to stop an adversary:
     * static string matching is enough, and being unbypassable is not a goal.
     * <b>This list is the single source of truth</b> (the extension no longer keeps a copy).
     */
    private static final List<Pattern> JS_NAVIGATION_WRITE_PATTERNS = List.of(
            // location.xxx = value  (assigning any of href/hash/search/pathname/host/... triggers navigation)
            Pattern.compile("location\\s*\\.\\s*[A-Za-z_$][\\w$]*\\s*=(?!=)"),
            // location['xxx'] = value
            Pattern.compile("location\\s*\\[[^\\]]+\\]\\s*=(?!=)"),
            // location.assign( / replace( / reload(
            Pattern.compile("location\\s*\\.\\s*(assign|replace|reload)\\s*\\("),
            // Assignment on document.location / window.location / top.location / self.location / parent.location
            Pattern.compile("(document|window|top|self|parent)\\s*\\.\\s*location\\s*"
                    + "(\\.\\s*[A-Za-z_$][\\w$]*\\s*=|\\[[^\\]]+\\]\\s*=|=(?!=))"),
            // history navigation
            Pattern.compile("history\\s*\\.\\s*(pushState|replaceState|go|back|forward)\\s*\\("),
            // New window
            Pattern.compile("window\\s*\\.\\s*open\\s*\\("),
            // Form submission (navigates the whole page)
            Pattern.compile("\\.\\s*submit\\s*\\(")
    );

    @Autowired
    private ApplicationEventPublisher eventPublisher;

    /** Instance-scoped state: the Chrome tool singleton also renders callbacks. */
    private final Map<String, FailEntry> consecutiveFailures = new ConcurrentHashMap<>();
    /** Serializes browser commands per session+tab (striped locks avoid unbounded map growth). */
    private final ReentrantLock[] commandLocks = createCommandLocks();
    private static final int COMMAND_LOCK_STRIPES = 64;

    @Autowired
    public void setBackgroundJobSpi(BackgroundJobSpi backgroundJobSpi) {
        this.backgroundJobSpi = backgroundJobSpi;
    }

    private BackgroundJobSpi backgroundJobSpi;

    private static final class FailEntry {
        int count;
        long lastTs = System.currentTimeMillis();
    }

    @Override
    public BuiltinToolEnum getToolType() {
        return BuiltinToolEnum.CHROME;
    }

    @Override
    public boolean needConfig() {
        return true;
    }

    @Override
    public ToolInfoVO getInfo() {
        ToolInfoVO info = new ToolInfoVO();
        info.setName(BuiltinToolConstants.NAME_PREFIX + CapabilityBuiltinToolChrome.class.getSimpleName());
        info.setDescription(DESCRIPTION);
        info.setDisplayNameCn("浏览器");
        info.setDisplayNameEn("Chrome");
        info.setParamSchema(ToolSchemaUtil.generateParamSchema(ChromeExecuteContext.class));
        info.setResponseSchema(ToolSchemaUtil.generateParamSchema(ChromeResultVO.class));
        return info;
    }

    @Override
    public Class<? extends ExecuteContext> getContextType() {
        return ChromeExecuteContext.class;
    }

    @Override
    public Class<? extends ExecuteResult> getResultType() {
        return ChromeResultVO.class;
    }

    @Override
    public ExecuteResult execute(ExecuteContext ctx) {
        ChromeExecuteContext cec = (ChromeExecuteContext) ctx;
        String action = cec.getAction();

        log.debug("Chrome command: {} (sessionId={})", action, cec.getSessionId());

        // executeJS read-only gate: a navigation write hit -> fail immediately and **build no command**
        // (the only exit for browser commands is buildCommand, so blocking here applies everywhere).
        if (ACTION_EXECUTE_JS.equals(action)) {
            String hit = matchNavigationWrite(cec.getCode());
            if (hit != null) {
                log.warn("Blocked executeJS navigation write: sessionId={} pattern={}",
                        cec.getSessionId(), hit);
                return failed("executeJS allows read-only operations only; a navigation write was detected (matched pattern " + hit
                                + "). Use click with platform controls to open/return to details, and navigate for full-page jumps",
                        ERROR_CATEGORY_JS_NAVIGATION_BLOCKED, cec.getFrameId());
            }
        }

        // Frame semantics: frameId supports only 0 (top frame) or blank (broadcast to all); other frames are unavailable (AGENT tests showed 1/2/3 error out)
        if (cec.getFrameId() != null && cec.getFrameId() > 0) {
            return failed("frameId supports only 0 (top frame) or blank; other frames are unavailable",
                    ERROR_CATEGORY_INVALID_REQUEST, cec.getFrameId());
        }

        if (ACTION_NAVIGATE.equals(action) && (cec.getUrl() == null || cec.getUrl().isBlank())) {
            return failed(ERR_NAVIGATE_URL, ERROR_CATEGORY_INVALID_REQUEST, cec.getFrameId());
        }
        if (ACTION_CLICK.equals(action) && (cec.getSelector() == null || cec.getSelector().isBlank()) && (cec.getText() == null || cec.getText().isBlank())) {
            return failed("selector or text is required for click action",
                    ERROR_CATEGORY_INVALID_REQUEST, cec.getFrameId());
        }
        if (ACTION_TYPE.equals(action) && (cec.getSelector() == null || cec.getSelector().isBlank())) {
            return failed(String.format(ERR_SELECTOR_REQUIRED, ACTION_TYPE),
                    ERROR_CATEGORY_INVALID_REQUEST, cec.getFrameId());
        }
        if (ACTION_CLICK_AT.equals(action)
                && (cec.getX() == null || cec.getY() == null)) {
            return failed("clickAt requires x/y (device-pixel coordinates from the last viewport screenshot)",
                    ERROR_CATEGORY_INVALID_REQUEST, cec.getFrameId());
        }

        // Consecutive-failure guard: stop as soon as it trips, so the LLM does not keep retrying a bad locator and burn all task turns
        String failKey = failKey(cec);
        FailEntry hit = consecutiveFailures.get(failKey);
        if (hit != null && hit.count >= CONSECUTIVE_FAIL_LIMIT) {
            log.warn("Chrome repeated-failure guard: {} consecutive failures for key={}",
                    hit.count, failKey);
            ChromeResultVO vo = failed("Failed " + CONSECUTIVE_FAIL_LIMIT
                    + " times in a row (" + action + "). Re-locate via a snapshot ref, use another selector, or choose a different approach");
            vo.setErrorCategory(ERROR_CATEGORY_REPEATED);
            vo.setAttemptedFrameId(cec.getFrameId());
            return vo;
        }

        long timeoutSeconds = ACTION_NAVIGATE.equals(action) ? NAVIGATE_TIMEOUT_SECONDS
                : ACTION_EXECUTE_JS.equals(action) ? EXECUTEJS_TIMEOUT_SECONDS
                : ACTION_TIMEOUT_SECONDS;
        if (cec.getTimeout() != null && cec.getTimeout() > 0) {
            timeoutSeconds = Math.max(2, Math.min(MAX_COMMAND_TIMEOUT_SECONDS, cec.getTimeout()));
        }
        ReentrantLock lock = commandLock(cec);
        boolean acquired;
        try {
            acquired = lock.tryLock(Math.min(timeoutSeconds + 2, 20L), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return cancelled(cec.getFrameId());
        }
        if (!acquired) {
            return failed("Another browser command is still running for this session/tab; retry after it settles",
                    ERROR_CATEGORY_TIMEOUT, cec.getFrameId());
        }
        try {
            return executeAndAwait(cec, action, failKey, timeoutSeconds);
        } finally {
            lock.unlock();
        }
    }

    private ExecuteResult executeAndAwait(ChromeExecuteContext cec, String action, String failKey,
                                          long timeoutSeconds) {
        String jobId = UUID.randomUUID().toString();
        ChromeCommandDTO cmd = buildCommand(cec, jobId);
        ChromeJobRecoveryDTO recovery = new ChromeJobRecoveryDTO(failKey);
        try {
            backgroundJobSpi.start(BackgroundJobStartCommand.builder()
                    .jobId(jobId)
                    .sessionId(cec.getSessionId())
                    .runId(cec.getRunId())
                    .callId(cec.getCallId())
                    .toolName(InstanceCapabilityEnum.LLM_PREFIX_BUILTIN + BuiltinToolEnum.CHROME.getId())
                    .displayNameCn("浏览器")
                    .displayNameEn("Chrome")
                    .channel(BackgroundJobChannel.CHROME.name())
                    .argumentsJson(JsonUtils.toJson(cec))
                    .recoveryJson(JsonUtils.toJson(recovery))
                    .timeoutSeconds(timeoutSeconds)
                    .deliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC)
                    .build());
            eventPublisher.publishEvent(cmd);
        } catch (Exception e) {
            log.warn("Chrome command dispatch failed: {} (jobId={})", action, jobId, e);
            return failed(e.getMessage(), ERROR_CATEGORY_UNKNOWN, cec.getFrameId());
        }

        long waitMs = Math.min(58_000L, timeoutSeconds * 1000L + 500L);
        SyncWaitOutcome outcome = backgroundJobSpi.awaitSyncOutcome(jobId, waitMs);
        if (outcome instanceof SyncWaitOutcome.Detached) {
            ChromeRunningResultVO running = new ChromeRunningResultVO();
            running.setStatus(BackgroundJobConstants.STATUS_RUNNING);
            running.setJobId(jobId);
            running.setMessage(BackgroundJobConstants.DETACHED_RECEIPT_MESSAGE);
            return running;
        }
        if (outcome instanceof SyncWaitOutcome.TimedOut) {
            return timedOut(timeoutSeconds, cec.getFrameId());
        }
        var settled = outcome instanceof SyncWaitOutcome.Terminal terminal ? terminal.job() : null;
        if (settled != null && BackgroundJobStatus.isTerminalCode(settled.getStatus())) {
            String resultJson = settled.getResultJson();
            if (resultJson != null && !resultJson.isBlank()) {
                try {
                    return JsonUtils.getMapper().readValue(resultJson, ChromeResultVO.class);
                } catch (Exception parseError) {
                    log.warn("Chrome sync result parse failed: jobId={} error={}", jobId, parseError.getMessage());
                }
            }
            if (BackgroundJobStatus.SUCCEEDED.name().equals(settled.getStatus())) {
                return ChromeResultVO.ok(null);
            }
            if (BackgroundJobStatus.TIMED_OUT.name().equals(settled.getStatus())) {
                return timedOut(timeoutSeconds, cec.getFrameId());
            }
            if (BackgroundJobStatus.CANCELLED.name().equals(settled.getStatus())) {
                return cancelled(cec.getFrameId());
            }
            String message = settled.getErrorMessage() != null && !settled.getErrorMessage().isBlank()
                    ? settled.getErrorMessage()
                    : "Chrome action failed";
            return failed(message, ERROR_CATEGORY_UNKNOWN, cec.getFrameId());
        }
        return timedOut(timeoutSeconds, cec.getFrameId());
    }

    private static ReentrantLock[] createCommandLocks() {
        ReentrantLock[] locks = new ReentrantLock[COMMAND_LOCK_STRIPES];
        for (int i = 0; i < locks.length; i++) {
            locks[i] = new ReentrantLock();
        }
        return locks;
    }

    private ReentrantLock commandLock(ChromeExecuteContext cec) {
        String key = cec.getSessionId() + "|" + (cec.getTabId() == null ? "default" : cec.getTabId());
        return commandLocks[Math.floorMod(key.hashCode(), COMMAND_LOCK_STRIPES)];
    }

    @Override
    public String renderCallbackResult(ChromeCallbackDTO cb, String recoveryJson) {
        if (cb == null) {
            cb = ChromeCallbackDTO.fail(null, "Chrome callback was empty");
            cb.setErrorCategory(ERROR_CATEGORY_UNKNOWN);
        }
        ChromeResultVO vo = cb.isSuccess()
                ? ChromeResultVO.ok(cb.getData())
                : ChromeResultVO.fail(cb.getError());
        vo.setErrorCategory(cb.getErrorCategory() == null
                ? ERROR_CATEGORY_UNKNOWN : cb.getErrorCategory());
        vo.setMethod(cb.getMethod());
        vo.setResultType(cb.getResultType());
        vo.setWarning(cb.getWarning());
        String failKey = null;
        if (recoveryJson != null && !recoveryJson.isBlank()) {
            try {
                ChromeJobRecoveryDTO recovery = JsonUtils.getMapper().readValue(recoveryJson, ChromeJobRecoveryDTO.class);
                failKey = recovery != null ? recovery.getFailKey() : null;
            } catch (Exception ignored) {
                // Older/foreign recovery metadata: still render the callback result.
            }
        }
        if (failKey != null) {
            if (cb.isSuccess()) {
                consecutiveFailures.remove(failKey);
            } else {
                recordFailure(failKey);
            }
        }
        return JsonUtils.toJson(vo);
    }

    private ChromeCommandDTO buildCommand(ChromeExecuteContext cec, String commandId) {
        ChromeCommandDTO command = new ChromeCommandDTO(cec.getSessionId(), commandId, cec.getAction());
        // The callback must carry run/tool call ids so "which device executed it" lands on the tool record
        command.setRunId(cec.getRunId());
        command.setCallId(cec.getCallId());
        return command
                .withUrl(cec.getUrl())
                .withSelector(cec.getSelector())
                .withText(cec.getText())
                .withCode(cec.getCode())
                .withMode(cec.getMode())
                .withTabId(cec.getTabId())
                .withAppend(cec.getAppend())
                .withIndex(cec.getIndex())
                .withOccurrence(cec.getOccurrence())
                .withRef(cec.getRef())
                .withWaitMs(cec.getWaitMs())
                .withMs(cec.getMs())
                .withTimeout(cec.getTimeout())
                .withKey(cec.getKey())
                .withCodeKey(cec.getCodeKey())
                .withDirection(cec.getDirection())
                .withAmount(cec.getAmount())
                .withValue(cec.getValue())
                .withLabel(cec.getLabel())
                .withMax(cec.getMax())
                .withFileName(cec.getFileName())
                .withFileBase64(cec.getFileBase64())
                .withFileType(cec.getFileType())
                .withFrameId(cec.getFrameId())
                .withScope(cec.getScope())
                .withSubmit(cec.getSubmit())
                .withFields(cec.getFields())
                .withSelectors(cec.getSelectors())
                .withTextMax(cec.getTextMax())
                .withX(cec.getX())
                .withY(cec.getY())
                .withFormat(cec.getFormat())
                .withQuality(cec.getQuality());
    }

    private String failKey(ChromeExecuteContext cec) {
        StringBuilder sb = new StringBuilder()
                .append(cec.getSessionId()).append('|')
                .append(cec.getRunId()).append('|')
                .append(cec.getTabId()).append('|')
                .append(cec.getAction()).append('|');
        if (cec.getSelector() != null && !cec.getSelector().isBlank()) sb.append(cec.getSelector());
        else if (cec.getText() != null && !cec.getText().isBlank()) sb.append(cec.getText());
        else if (cec.getRef() != null) sb.append("ref:").append(cec.getRef());
        else if (ACTION_CLICK_AT.equals(cec.getAction())) sb.append("x:").append(cec.getX()).append(",y:").append(cec.getY());
        return sb.toString();
    }

    private void recordFailure(String key) {
        FailEntry e = consecutiveFailures.computeIfAbsent(key, k -> new FailEntry());
        e.count++;
        e.lastTs = System.currentTimeMillis();
        if (consecutiveFailures.size() > 512) {
            long cutoff = System.currentTimeMillis() - FAIL_TRACK_TTL_MILLIS;
            consecutiveFailures.entrySet().removeIf(en -> en.getValue().lastTs < cutoff);
        }
    }

    private ChromeResultVO cancelled(Integer frameId) {
        ChromeResultVO vo = ChromeResultVO.fail("Chrome operation cancelled");
        vo.setErrorCategory(ERROR_CATEGORY_CANCELLED);
        vo.setAttemptedFrameId(frameId);
        return vo;
    }

    private ChromeResultVO timedOut(long seconds, Integer frameId) {
        ChromeResultVO vo = ChromeResultVO.fail(String.format("Chrome operation timed out after %ds", seconds));
        vo.setErrorCategory(ERROR_CATEGORY_TIMEOUT);
        vo.setAttemptedFrameId(frameId);
        // A timeout on a slow page is usually not a failure: the operation may have taken effect.
        // Tell the LLM to confirm the actual state with getContent first instead of blindly retrying the same selector.
        vo.setWarning("The operation may have taken effect (slow page); call getContent first to confirm the actual state, and do not blindly retry the same selector");
        return vo;
    }

    /**
     * Detects whether executeJS code contains a navigation write.
     *
     * @return the matched pattern string (so the agent can be told exactly what to change); {@code null} when nothing matched
     */
    static String matchNavigationWrite(String code) {
        if (code == null || code.isBlank()) {
            return null;
        }
        for (Pattern p : JS_NAVIGATION_WRITE_PATTERNS) {
            if (p.matcher(code).find()) {
                return p.pattern();
            }
        }
        return null;
    }

    private ChromeResultVO failed(String message) {
        return failed(message, ERROR_CATEGORY_UNKNOWN, null);
    }
    private ChromeResultVO failed(String message, String category, Integer frameId) {
        ChromeResultVO vo = ChromeResultVO.fail(message);
        vo.setErrorCategory(category);
        vo.setAttemptedFrameId(frameId);
        return vo;
    }
}
