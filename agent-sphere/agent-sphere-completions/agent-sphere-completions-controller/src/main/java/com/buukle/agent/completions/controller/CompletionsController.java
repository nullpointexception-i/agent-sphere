package com.buukle.agent.completions.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.completions.dtvo.ChatCompletionsReq;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.service.CompletionsService;
import com.buukle.agent.sso.spi.CallerAuth;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;

import static java.nio.charset.StandardCharsets.UTF_8;

/**
 * One-shot LLM capability call (external open API; the business layer authenticates with code+subject+businessType and resolves the tenant from the identity provider).
 */
@RestController
@RequestMapping(ApiPrefix.V1 + "/api/completions")
@RequiredArgsConstructor
public class CompletionsController extends BaseController {
    private static final int MAX_BODY = 12 * 1024 * 1024;
    private static final String PREVIEW_SERVICE = "finance-preview";
    private static final String FINANCE_SERVICE = "finance";
    private static final String FINANCE_EXTRACTION = "ap_extract_v1";
    private static final String FINANCE_INVOICE = "ap_invoice_extract_v1";
    private static final Set<String> FINANCE_DOCUMENT_TYPES = Set.of("DELIVERY", "SUPPLIER_STATEMENT");
    private static final Set<String> LOOPBACK = Set.of("127.0.0.1", "::1", "0:0:0:0:0:0:0:1");
    private static final int CLOCK_WINDOW = 60;
    private final CompletionsService completionsService;
    private final ObjectMapper mapper;
    private final Validator validator;
    private final Environment env;

    @PostMapping
    public ResponseEntity<ChatCompletionsResp> execute(HttpServletRequest request) throws IOException {
        byte[] raw = request.getInputStream().readNBytes(MAX_BODY + 1);
        if (raw.length > MAX_BODY) {
            throw new CompletionFault(413, "BODY_TOO_LARGE");
        }
        ChatCompletionsReq req;
        try {
            req = mapper.readerFor(ChatCompletionsReq.class)
                    .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readValue(raw);
        } catch (IOException invalid) {
            throw new CompletionFault(400, "INVALID_JSON");
        }
        if (req == null || !validator.validate(req).isEmpty()) {
            throw new CompletionFault(400, "INVALID_REQUEST");
        }
        CallerAuth auth = CallerAuth.of(req.getCode(), req.getSubject(), req.getBusinessType());
        CompletionsInput input = CompletionsInput.of(req.getInput());
        if (req.getImages() != null || isFinanceDomain(req.getBusinessType())) {
            verify(request, req, input, raw);
            if (req.getImages() == null || req.getImages().size() != 1) {
                throw new CompletionFault(400, "ONE_IMAGE_REQUIRED");
            }
            input.setImages(req.getImages());
        }
        return ok(completionsService.execute(auth, input));
    }

    private void verify(HttpServletRequest request, ChatCompletionsReq req, CompletionsInput input, byte[] raw) {
        String key = request.getHeader("Idempotency-Key");
        String user = request.getHeader("X-AS-User");
        String tenant = request.getHeader("X-AS-Tenant");
        String stamp = request.getHeader("X-AS-Ts");
        String service = request.getHeader("X-AS-Service");
        boolean preview = PREVIEW_SERVICE.equals(service);
        boolean invoice = FINANCE_INVOICE.equals(req.getBusinessType())
                && env.getProperty("FINANCE_INVOICE_ENABLED", Boolean.class, false);
        if (invoice && !"PURCHASE_INVOICE".equals(input.getValues().get("expectedDocType"))) {
            throw new CompletionFault(403, "FORBIDDEN");
        }
        if (preview && (request.getRemoteAddr() == null || !LOOPBACK.contains(request.getRemoteAddr())
                || !invoice && (!FINANCE_EXTRACTION.equals(req.getBusinessType())
                || input.getValues().get("expectedDocType") == null
                || !FINANCE_DOCUMENT_TYPES.contains(input.getValues().get("expectedDocType"))))) {
            throw new CompletionFault(403, "FORBIDDEN");
        }
        String token = env.getProperty(preview ? "FINANCE_PREVIEW_SERVICE_TOKEN" : "FINANCE_SERVICE_TOKEN", "");
        String secret = env.getProperty(preview ? "FINANCE_PREVIEW_HMAC_SECRET" : "FINANCE_HMAC_SECRET", "");
        boolean validActor = preview ? PREVIEW_SERVICE.equals(user) : user != null && user.matches("[1-9][0-9]{0,18}");
        if ((!preview && !FINANCE_SERVICE.equals(service)) || token.isBlank() || secret.isBlank()
                || !equal(token, request.getHeader("X-AS-Service-Token")) || key == null
                || !key.matches("[a-zA-Z0-9_.:-]{1,128}")
                || !validActor || tenant == null || !tenant.matches("[1-9][0-9]{0,18}")
                || !tenant.equals(env.getProperty("FINANCE_AS_TENANT"))
                || !req.getCode().equals(env.getProperty("FINANCE_AS_CODE"))
                || !req.getSubject().equals(env.getProperty("FINANCE_AS_SUBJECT"))
                || !invoice && !req.getBusinessType().equals(
                        env.getProperty("FINANCE_AS_BUSINESS_TYPE", FINANCE_EXTRACTION))) {
            throw new CompletionFault(403, "FORBIDDEN");
        }
        try {
            long now = Instant.now().getEpochSecond();
            long time = Long.parseLong(stamp);
            if (time < now - CLOCK_WINDOW || time > now + CLOCK_WINDOW) {
                throw new CompletionFault(401, "EXPIRED");
            }
            String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw));
            String message = String.join("\n", service, user, tenant, stamp, "POST", request.getRequestURI(), key, digest);
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(UTF_8), "HmacSHA256"));
            String signature = Base64.getEncoder().encodeToString(mac.doFinal(message.getBytes(UTF_8)));
            if (!equal(signature, request.getHeader("X-AS-Signature"))) {
                throw new CompletionFault(401, "BAD_SIGNATURE");
            }
            input.setVerifiedTenant(Long.parseLong(tenant));
            input.setRequestKey(key);
            input.setDigest(digest);
        } catch (GeneralSecurityException | NumberFormatException ex) {
            throw new CompletionFault(401, "INVALID_SIGNATURE");
        }
    }

    private static boolean isFinanceDomain(String businessType) {
        return businessType != null && businessType.strip().toLowerCase(Locale.ROOT).startsWith("ap_");
    }

    private static boolean equal(String expected, String actual) {
        return actual != null && MessageDigest.isEqual(expected.getBytes(UTF_8), actual.getBytes(UTF_8));
    }

    public record Failure(String code, boolean retryable) {}

    @ExceptionHandler(CompletionFault.class)
    public ResponseEntity<?> fault(CompletionFault ex) {
        return ResponseEntity.status(ex.status).body(new Failure(ex.getMessage(), ex.retryable));
    }
}
