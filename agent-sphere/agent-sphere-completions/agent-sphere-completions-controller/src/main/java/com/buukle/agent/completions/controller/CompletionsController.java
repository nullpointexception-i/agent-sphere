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
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

/**
 * One-shot LLM capability call (external open API; the caller identity and capability are resolved by the business layer).
 */
@RestController
@RequestMapping(ApiPrefix.V1 + "/api/completions")
@RequiredArgsConstructor
public class CompletionsController extends BaseController {
    private static final int MAX_BODY = 12 * 1024 * 1024;
    private final CompletionsService completionsService;
    private final ObjectMapper mapper;
    private final Validator validator;
    private final CompletionRequestAuthenticator authenticator;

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
        if (req.getImages() != null || authenticator.requiresSignature(req.getBusinessType())) {
            authenticator.verify(request, req, input, raw);
            if (req.getImages() == null || req.getImages().size() != 1) {
                throw new CompletionFault(400, "ONE_IMAGE_REQUIRED");
            }
            input.setImages(req.getImages());
        } else if (!StringUtils.hasText(req.getCode()) || !StringUtils.hasText(req.getSubject())) {
            throw new CompletionFault(400, "INVALID_REQUEST");
        }
        return ok(completionsService.execute(auth, input));
    }

    public record Failure(String code, boolean retryable) {}

    @ExceptionHandler(CompletionFault.class)
    public ResponseEntity<?> fault(CompletionFault ex) {
        return ResponseEntity.status(ex.status).body(new Failure(ex.getMessage(), ex.retryable));
    }
}
