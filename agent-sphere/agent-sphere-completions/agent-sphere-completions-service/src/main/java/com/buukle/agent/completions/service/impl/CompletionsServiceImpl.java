package com.buukle.agent.completions.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.constant.LlmRoles;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsCall;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.dtvo.CompletionsCallVO;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.dtvo.CompletionsPromptVO;
import com.buukle.agent.completions.dtvo.CompletionsVO;
import com.buukle.agent.completions.dtvo.CreateCompletionsDTO;
import com.buukle.agent.completions.dtvo.enums.CompletionsEnum;
import com.buukle.agent.completions.exception.CompletionsErrorCode;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.CompletionsCallService;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.CompletionsService;
import com.buukle.agent.model.dtvo.dto.LlmSamplingConfigDTO;
import com.buukle.agent.model.dtvo.dto.LlmSamplingConfigMapper;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.model.spi.RouteSpi;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionMeta;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionType;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class CompletionsServiceImpl implements CompletionsService {

    private static final Pattern FIELD_PLACEHOLDER = Pattern.compile("\\{\\{\\s*([\\w.]+)\\s*}}");
    private static final String INPUT_HOLDER = "{{input}}";
    private static final String ROLE_SYSTEM = LlmRoles.SYSTEM;
    private static final String ROLE_USER = LlmRoles.USER;
    private static final String OUTPUT_SCHEMA_HINT = "\n\nReturn the final result strictly according to the following JSON Schema (output only JSON that matches the schema, with no extra explanation):\n";
    private static final String RESPONSE_FORMAT_TYPE_JSON_OBJECT = "json_object";
    private static final String JSON_SCHEMA_NAME = "output";
    private record VisionAudit(String key, long durationMs, String service, Long userId) {}

    private final CompletionsMapper completionsMapper;
    private final CompletionsPromptMapper promptMapper;
    private final CompletionsPromptService completionsPromptService;
    private final CompletionsCallService completionsCallService;
    private final RouteListBuilder routeListBuilder;
    private final ApiKeySpi apiKeySpi;
    private final KernelLlmService llmService;
    private final VisionCalls visionCalls;
    private final SsoIdentitySpi ssoIdentitySpi;
    private final TenantScopeSpi tenantScopeSpi;
    private final ExternalTenantResolver externalTenantResolver;
    private final RouteSpi routeSpi;
    private final CompletionActorResolver actorResolver;

    @Value("${hri-ai.completions.call-timeout:60s}")
    private Duration callTimeout;

    @Override
    public ChatCompletionsResp execute(CallerAuth auth, CompletionsInput input) {
        boolean visual = input != null && input.getImages() != null;
        if (visual && (input.getVerifiedService() == null || input.getVerifiedTenant() == null
                || input.getRequestKey() == null || input.getImages().size() != 1)) {
            throw new CompletionFault(403, "UNVERIFIED_CALLER");
        }
        if (!StringUtils.hasText(auth.businessType())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "businessType must not be empty");
        }
        boolean delegated = visual && input.getVerifiedActor() != null;
        var actor = delegated ? actorResolver.resolve(input) : resolveExternalActor(auth, visual, input);
        ResolvedIdentityVO identity = actor.identity();
        ExternalTenantContext externalTenant = actor.tenant();
        if (externalTenant == null || externalTenant.tenantId() == null
                || externalTenant.enterpriseRootId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant is not available for external completions");
        }
        if (visual) {
            if (!verifiedTenantMatches(input.getVerifiedTenant(), externalTenant)) {
                throw new CompletionFault(403, "FORBIDDEN");
            }
            return visionCalls.once(input, identity.getAgentUserId(), auth.businessType(),
                    () -> executeResolved(auth, identity, externalTenant, input, true));
        }
        return executeResolved(auth, identity, externalTenant, input, false);
    }

    private CompletionActorResolver.Actor resolveExternalActor(CallerAuth auth, boolean visual, CompletionsInput input) {
        var identity = resolveCallerIdentity(auth, visual ? input.getVerifiedService() : null);
        return new CompletionActorResolver.Actor(identity,
                externalTenantResolver.resolveForCaller(auth.code(), identity.getAgentUserId()));
    }

    private ChatCompletionsResp executeResolved(
            CallerAuth auth, ResolvedIdentityVO identity,
            ExternalTenantContext externalTenant, CompletionsInput input, boolean visual) {
        Long enterpriseRootId = externalTenant.enterpriseRootId();
        var query = new LambdaQueryWrapper<AgentCompletions>()
                .eq(AgentCompletions::getTenantId, enterpriseRootId)
                .eq(AgentCompletions::getOwnerScope, ResourceScope.ENTERPRISE)
                .eq(AgentCompletions::getBusinessType, auth.businessType())
                .eq(AgentCompletions::getStatus, CompletionsEnum.STATUS_ACTIVE);
        AgentCompletions c;
        if (visual) {
            var candidates = completionsMapper.selectList(query.last("LIMIT 2"));
            if (candidates.size() != 1) {
                throw new CompletionFault(422, "CAPABILITY_MISSING_OR_AMBIGUOUS");
            }
            c = candidates.getFirst();
            if (c.getModelRouteId() == null) {
                throw new CompletionFault(422, "NO_MODEL_ROUTE");
            }
            visionCalls.validate(c.getInputSchema(), input.getValues(), "INVALID_INPUT");
        } else {
            c = completionsMapper.selectOne(query.last("LIMIT 1"));
        }
        if (c == null) {
            throw new BizException(CompletionsErrorCode.COMPLETIONS_NOT_FOUND);
        }
        return executeWithTenantScope(c, identity, externalTenant, input, visual);
    }

    private static boolean verifiedTenantMatches(Long verifiedTenant, ExternalTenantContext externalTenant) {
        return verifiedTenant.equals(externalTenant.tenantId())
                || verifiedTenant.equals(externalTenant.enterpriseRootId());
    }

    private ChatCompletionsResp executeWithTenantScope(
            AgentCompletions c, ResolvedIdentityVO identity,
            ExternalTenantContext externalTenant, CompletionsInput input, boolean visual) {
        TenantScope previousScope = TenantScopeHolder.get();
        Long previousTenant = TenantContext.get();
        try {
            TenantScopeHolder.start(buildExecutionScope(externalTenant, identity.getUsername()));
            TenantContext.set(externalTenant.tenantId());
            if (c.getModelRouteId() == null) {
                throw visual ? new CompletionFault(422, "NO_MODEL_ROUTE")
                        : new BizException(CompletionsErrorCode.NO_MODEL_ROUTE);
            }
            AgentCompletionsPrompt prompt = c.getActivePromptId() == null
                    ? null : promptMapper.selectOne(
                            new LambdaQueryWrapper<AgentCompletionsPrompt>()
                                    .eq(AgentCompletionsPrompt::getId, c.getActivePromptId())
                                    .eq(AgentCompletionsPrompt::getTenantId, c.getTenantId())
                                    .last("LIMIT 1"));
            if (visual && (prompt == null || !c.getId().equals(prompt.getCompletionsId()))) {
                throw new CompletionFault(422, "NO_ACTIVE_PROMPT");
            }
            if (prompt == null) {
                throw new BizException(CompletionsErrorCode.NO_ACTIVE_PROMPT);
            }

            Long enterpriseRootId = externalTenant.enterpriseRootId();
            assertEnterpriseSharedRoute(c.getModelRouteId(), enterpriseRootId, true);
            List<ModelRouteFullVO> routes = routeListBuilder.fromRouteId(c.getModelRouteId());
            if (routes.isEmpty()) {
                throw new BizException(CompletionsErrorCode.NO_MODEL_ROUTE);
            }
            for (ModelRouteFullVO route : routes) {
                if (route == null || route.getId() == null) {
                    throw new BizException(CompletionsErrorCode.MODEL_ROUTE_NOT_ENTERPRISE_SHARED);
                }
                if (!c.getModelRouteId().equals(route.getId())) {
                    assertEnterpriseSharedRoute(route.getId(), enterpriseRootId, false);
                }
            }

            Map<String, Object> inputMap = input == null || input.getValues() == null
                    ? java.util.Collections.emptyMap() : input.getValues();
            List<ChatMessageDTO> messages = renderPrompt(prompt, inputMap, c.getOutputSchema());
            if (visual) {
                VisionCalls.attach(messages.getLast(), input.getImages().getFirst());
                routes = routes.stream()
                        .filter(route -> Boolean.TRUE.equals(route.getSupportsAttachment())
                                && CompletionsEnum.STATUS_ACTIVE.equals(route.getStatus()))
                        .toList();
                if (routes.isEmpty()) {
                    throw new CompletionFault(422, "NO_MODEL_ROUTE");
                }
            }

            String content = null;
            String model = null;
            com.fasterxml.jackson.databind.JsonNode usage = null;
            String lastError = null;
            long start = System.nanoTime();
            int faultStatus = 422;
            for (ModelRouteFullVO route : routes) {
                if (route.getApiKeyId() == null) {
                    lastError = "route " + route.getId() + " has no apiKey";
                    continue;
                }
                String apiKey = loadSharedApiKey(route.getApiKeyId(), externalTenant);
                if (!StringUtils.hasText(apiKey)) {
                    lastError = "route " + route.getId() + " apiKey is empty";
                    continue;
                }
                ChatCompletionRequestDTO request = new ChatCompletionRequestDTO();
                request.setModel(route.getModelName());
                request.setMessages(messages);
                request.setSensitive(visual);
                applyResponseFormat(request, c.getOutputSchema(), visual);
                applyConfig(request, c.getConfig());
                // usage collection is on by default (fallback when the config does not set it explicitly), so call
                // records have observable usage.
                if (request.getStreamOptions() == null
                        || request.getStreamOptions().getIncludeUsage() == null) {
                    request.setStreamOptions(
                            new com.buukle.agent.model.dtvo.dto.complete.StreamOptionsDTO().setIncludeUsage(true));
                }
                long timeout = callTimeout.getSeconds();
                if (visual) {
                    timeout = Math.min(60, timeout) - Duration.ofNanos(System.nanoTime() - start).toSeconds();
                    if (timeout <= 0) {
                        faultStatus = 503;
                        break;
                    }
                }
                KernelLlmService.InvokeResult result;
                try {
                    result = llmService.invokeSync(
                            route.getCompany(), route.getBaseUrl(), apiKey, route.getModelName(),
                            request,
                            new LlmInteractionMeta(null, null, LlmInteractionType.COMPLETIONS).setSensitive(visual),
                            timeout);
                } catch (Exception e) {
                    if (visual && (e instanceof java.io.UncheckedIOException
                            || e.getCause() instanceof java.io.IOException)) {
                        faultStatus = 503;
                    }
                    lastError = e.getMessage();
                    continue;
                }
                if (result.isSuccess()) {
                    content = result.getContent();
                    model = route.getModelName();
                    usage = result.getUsage();
                    break;
                }
                lastError = result.getError();
                if (visual && lastError != null) {
                    if (lastError.equals("RATE_LIMIT")) {
                        faultStatus = 429;
                    } else if (lastError.equals("TEMPORARY") || lastError.contains("timed out")) {
                        faultStatus = 503;
                    }
                }
            }
            com.fasterxml.jackson.databind.JsonNode result = null;
            if (visual) {
                try {
                    if (content == null) {
                        throw new CompletionFault(faultStatus, "MODEL_UNAVAILABLE");
                    }
                    result = visionCalls.validate(c.getOutputSchema(), content, "INVALID_OUTPUT");
                } catch (CompletionFault failure) {
                    AgentCompletionsCall failed = new AgentCompletionsCall();
                    failed.setCompletionsId(c.getId());
                    failed.setPromptId(prompt.getId());
                    failed.setTenantId(externalTenant.tenantId());
                    failed.setCallerTenantId(externalTenant.tenantId());
                    failed.setCaller(identity.getUsername());
                    failed.setInput(JsonUtils.toJson(new VisionAudit(
                            input.getRequestKey(), Duration.ofNanos(System.nanoTime() - start).toMillis(),
                            input.getVerifiedService(), identity.getAgentUserId())));
                    failed.setOutput("{}");
                    failed.setStatus(CompletionsEnum.CALL_STATUS_FAILED);
                    failed.setRemark(failure.getMessage());
                    completionsCallService.record(failed);
                    throw failure;
                }
            }
            if (content == null) {
                throw new BizException(CompletionsErrorCode.LLM_CALL_FAILED,
                        lastError == null ? "all routes failed" : lastError);
            }

            AgentCompletionsCall call = new AgentCompletionsCall();
            call.setCompletionsId(c.getId());
            call.setPromptId(prompt.getId());
            if (visual) {
                call.setInput(JsonUtils.toJson(new VisionAudit(
                        input.getRequestKey(), Duration.ofNanos(System.nanoTime() - start).toMillis(),
                            input.getVerifiedService(), identity.getAgentUserId())));
                call.setOutput("{}");
            } else {
                call.setInput(input == null ? null : JsonUtils.toJson(inputMap));
                call.setOutput(content);
            }
            call.setModel(model);
            call.setUsage(usage == null ? null : JsonUtils.toJson(usage));
            call.setStatus(CompletionsEnum.CALL_STATUS_SUCCESS);
            call.setCaller(identity.getUsername());
            call.setCallerTenantId(externalTenant.tenantId());
            call.setTenantId(externalTenant.tenantId());
            completionsCallService.record(call);

            ChatCompletionsResp resp = new ChatCompletionsResp();
            if (visual) {
                resp.setCompletionsId(c.getId());
                resp.setPromptId(prompt.getId());
                resp.setResult(result);
            }
            resp.setContent(content);
            resp.setModel(model);
            Map<String, Object> usageMap = usage == null ? new LinkedHashMap<>()
                    : JsonUtils.getMapper().convertValue(usage,
                    new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {
                    });
            resp.setUsage(usageMap);
            return resp;
        } finally {
            TenantContext.clear();
            if (previousTenant != null) {
                TenantContext.set(previousTenant);
            }
            if (previousScope == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previousScope);
            }
        }
    }

    /**
     * Loads an enterprise shared API key with the enterprise root visible in the current
     * tenant scope, so shared key resolution is not narrowed to the execution tenant.
     */
    private String loadSharedApiKey(Long apiKeyId, ExternalTenantContext externalTenant) {
        TenantScope previous = TenantScopeHolder.get();
        try {
            TenantScopeHolder.start(buildSharedResourceScope(previous, externalTenant));
            return apiKeySpi.getApiKeyValue(apiKeyId);
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    private TenantScope buildSharedResourceScope(TenantScope current, ExternalTenantContext tenant) {
        TenantScope widened = ResourceScopeContext.widenForSharedRead(current);
        if (widened != null && widened.visibleTo(tenant.enterpriseRootId())) {
            return widened;
        }
        Set<Long> visible = new LinkedHashSet<>();
        if (current != null) {
            visible.addAll(current.visibleTenantIds());
        }
        if (widened != null) {
            visible.addAll(widened.visibleTenantIds());
        }
        visible.add(tenant.tenantId());
        visible.add(tenant.enterpriseRootId());
        return new TenantScope(
                current == null ? null : current.userId(),
                current == null ? null : current.username(),
                current == null ? tenant.tenantId() : current.currentTenantId(),
                visible,
                false,
                current == null ? Set.of(tenant.tenantId()) : current.manageableTenantIds(),
                false,
                current == null ? tenant.tenantKind() : current.tenantKind(),
                tenant.enterpriseRootId(),
                current == null ? null : current.path(),
                current == null ? null : current.depth());
    }

    private TenantScope buildExecutionScope(ExternalTenantContext tenant, String username) {
        String path = null;
        Integer depth = null;
        try {
            List<Long> ancestors = tenantScopeSpi.ancestorTenantIds(tenant.tenantId());
            if (ancestors != null && !ancestors.isEmpty()) {
                StringBuilder sb = new StringBuilder();
                for (int i = ancestors.size() - 1; i >= 0; i--) {
                    sb.append('/').append(ancestors.get(i));
                }
                sb.append('/');
                path = sb.toString();
                depth = Math.max(0, ancestors.size() - 1);
            }
        } catch (Exception e) {
            log.warn("Failed to resolve tenant ancestors for completions: tenantId={}, error={}",
                    tenant.tenantId(), e.getMessage());
        }
        return TenantScope.tenantOnly(tenant.tenantId(), username,
                tenant.tenantKind(), tenant.enterpriseRootId(), path, depth);
    }

    @Override
    @Transactional
    public CompletionsVO create(CreateCompletionsDTO dto) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertWritable(
                enterpriseRootId, PermissionCodes.ADMIN_COMPLETIONS_CREATE);
        assertUniqueBusinessType(enterpriseRootId, dto.getBusinessType(), null);
        assertEnterpriseRouteForAdmin(dto.getModelRouteId(), enterpriseRootId);
        AgentCompletions c = new AgentCompletions();
        c.setName(dto.getName());
        c.setDescription(dto.getDescription());
        c.setModelRouteId(dto.getModelRouteId());
        c.setInputSchema(dto.getInputSchema());
        c.setOutputSchema(dto.getOutputSchema());
        c.setConfig(dto.getConfig());
        c.setRemark(dto.getRemark());
        c.setBusinessType(dto.getBusinessType());
        c.setStatus(CompletionsEnum.STATUS_ACTIVE);
        c.setOwnerScope(ResourceScope.ENTERPRISE);
        c.setTenantId(enterpriseRootId);
        completionsMapper.insert(c);
        return toVO(c, List.of());
    }

    @Override
    @Transactional
    public CompletionsVO update(Long id, CreateCompletionsDTO dto) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertWritable(
                enterpriseRootId, PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        AgentCompletions c = requireCompletionForRoot(id, enterpriseRootId);
        if (dto.getName() != null) {
            c.setName(dto.getName());
        }
        if (dto.getDescription() != null) {
            c.setDescription(dto.getDescription());
        }
        if (dto.getModelRouteId() != null) {
            assertEnterpriseRouteForAdmin(dto.getModelRouteId(), enterpriseRootId);
            c.setModelRouteId(dto.getModelRouteId());
        }
        if (dto.getInputSchema() != null) {
            c.setInputSchema(dto.getInputSchema());
        }
        if (dto.getOutputSchema() != null) {
            c.setOutputSchema(dto.getOutputSchema());
        }
        if (dto.getConfig() != null) {
            c.setConfig(dto.getConfig());
        }
        if (dto.getRemark() != null) {
            c.setRemark(dto.getRemark());
        }
        if (dto.getBusinessType() != null
                && !Objects.equals(dto.getBusinessType(), c.getBusinessType())) {
            assertUniqueBusinessType(enterpriseRootId, dto.getBusinessType(), id);
            c.setBusinessType(dto.getBusinessType());
        }
        c.setOwnerScope(ResourceScope.ENTERPRISE);
        c.setTenantId(enterpriseRootId);
        completionsMapper.updateById(c);
        return toVO(c, completionsPromptService.listByCompletions(id));
    }

    @Override
    @Transactional
    public void delete(Long id) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertWritable(
                enterpriseRootId, PermissionCodes.ADMIN_COMPLETIONS_DELETE);
        AgentCompletions c = requireCompletionForRoot(id, enterpriseRootId);
        // Logical delete only: call records and prompt history remain auditable.
        completionsMapper.deleteById(c.getId());
    }

    @Override
    public Page<CompletionsVO> list(String keyword, LocalDateTime startTime, LocalDateTime endTime,
                                    int page, int size) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertReadable(enterpriseRootId);
        LambdaQueryWrapper<AgentCompletions> qw = new LambdaQueryWrapper<AgentCompletions>()
                .eq(AgentCompletions::getTenantId, enterpriseRootId)
                .eq(AgentCompletions::getOwnerScope, ResourceScope.ENTERPRISE)
                .like(StringUtils.hasText(keyword), AgentCompletions::getName, keyword)
                .ge(startTime != null, AgentCompletions::getCreatedAt, startTime)
                .le(endTime != null, AgentCompletions::getCreatedAt, endTime)
                .orderByDesc(AgentCompletions::getId);
        var mpPage = completionsMapper.selectPage(new Page<>(page, size), qw);
        var voPage = new Page<CompletionsVO>(mpPage.getCurrent(), mpPage.getSize(), mpPage.getTotal());
        List<CompletionsVO> records = mpPage.getRecords().stream().map(c -> toVO(c, null)).toList();
        fillActivePromptVersions(records);
        voPage.setRecords(records);
        return voPage;
    }

    @Override
    public CompletionsVO detail(Long id) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertReadable(enterpriseRootId);
        AgentCompletions c = requireCompletionForRoot(id, enterpriseRootId);
        return toVO(c, completionsPromptService.listByCompletions(id));
    }

    private void fillActivePromptVersions(List<CompletionsVO> records) {
        List<Long> promptIds = records.stream()
                .map(CompletionsVO::getActivePromptId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (promptIds.isEmpty()) {
            return;
        }
        Map<Long, Integer> versions = new HashMap<>();
        for (AgentCompletionsPrompt prompt : promptMapper.selectBatchIds(promptIds)) {
            if (prompt != null && prompt.getId() != null) {
                versions.put(prompt.getId(), prompt.getVersion());
            }
        }
        for (CompletionsVO record : records) {
            if (record.getActivePromptId() != null) {
                record.setActivePromptVersion(versions.get(record.getActivePromptId()));
            }
        }
    }

    @Override
    public Page<CompletionsCallVO> listCalls(Long id, int page, int size) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertReadable(enterpriseRootId);
        requireCompletionForRoot(id, enterpriseRootId);
        Set<Long> tenantIds = new LinkedHashSet<>();
        tenantIds.add(enterpriseRootId);
        try {
            Set<Long> subtree = tenantScopeSpi.subtreeIds(enterpriseRootId);
            if (subtree != null && !subtree.isEmpty()) {
                tenantIds.addAll(subtree);
            }
        } catch (Exception e) {
            log.warn("Failed to resolve tenant subtree for completions calls: enterpriseRootId={}, error={}",
                    enterpriseRootId, e.getMessage());
        }
        return completionsCallService.pageByCompletions(id, tenantIds, page, size);
    }

    /** Resolve the external caller identity: look up the SSO identity by code+subject; on failure 401. */
    private ResolvedIdentityVO resolveCallerIdentity(CallerAuth auth, String verifiedService) {
        ResolvedIdentityVO identity = verifiedService == null
                ? ssoIdentitySpi.resolveByCodeSubject(auth.code(), auth.subject())
                : ssoIdentitySpi.resolveForSignedService(auth.code(), auth.subject(), verifiedService);
        if (identity == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return identity;
    }

    private AgentCompletions requireCompletionForRoot(Long id, Long enterpriseRootId) {
        AgentCompletions c = completionsMapper.selectOne(
                new LambdaQueryWrapper<AgentCompletions>()
                        .eq(AgentCompletions::getId, id)
                        .eq(AgentCompletions::getTenantId, enterpriseRootId)
                        .eq(AgentCompletions::getOwnerScope, ResourceScope.ENTERPRISE)
                        .last("LIMIT 1"));
        if (c == null) {
            throw new BizException(CompletionsErrorCode.COMPLETIONS_NOT_FOUND);
        }
        return c;
    }

    private void assertUniqueBusinessType(Long enterpriseRootId, String businessType, Long excludeId) {
        if (!StringUtils.hasText(businessType)) {
            return;
        }
        Long count = completionsMapper.selectCount(
                new LambdaQueryWrapper<AgentCompletions>()
                        .eq(AgentCompletions::getTenantId, enterpriseRootId)
                        .eq(AgentCompletions::getOwnerScope, ResourceScope.ENTERPRISE)
                        .eq(AgentCompletions::getBusinessType, businessType)
                        .ne(excludeId != null, AgentCompletions::getId, excludeId));
        if (count != null && count > 0) {
            throw new BizException(CompletionsErrorCode.BUSINESS_TYPE_CONFLICT);
        }
    }

    private void assertEnterpriseRouteForAdmin(Long routeId, Long enterpriseRootId) {
        if (routeId == null) {
            return;
        }
        assertEnterpriseSharedRoute(routeId, enterpriseRootId, false);
    }

    private void assertEnterpriseSharedRoute(Long routeId, Long enterpriseRootId,
                                             boolean missingAsNoRoute) {
        ModelRouteVO route = routeSpi.getRoute(routeId);
        if (route == null) {
            throw new BizException(missingAsNoRoute
                    ? CompletionsErrorCode.NO_MODEL_ROUTE
                    : CompletionsErrorCode.MODEL_ROUTE_NOT_ENTERPRISE_SHARED);
        }
        boolean enterpriseScope = ResourceScope.ENTERPRISE.equals(
                ResourceScope.normalize(route.getOwnerScope()));
        if (!enterpriseScope || !Objects.equals(enterpriseRootId, route.getTenantId())) {
            throw new BizException(CompletionsErrorCode.MODEL_ROUTE_NOT_ENTERPRISE_SHARED);
        }
    }

    private List<ChatMessageDTO> renderPrompt(AgentCompletionsPrompt prompt, Map<String, Object> input, String outputSchema) {
        List<ChatMessageDTO> messages = new ArrayList<>();
        String system = prompt.getPromptSystem() == null ? "" : prompt.getPromptSystem();
        if (StringUtils.hasText(outputSchema)) {
            system += OUTPUT_SCHEMA_HINT + outputSchema;
        }
        if (StringUtils.hasText(system)) {
            messages.add(new ChatMessageDTO().setRole(ROLE_SYSTEM).setContent(system));
        }
        String user = prompt.getPromptUser() == null ? "" : prompt.getPromptUser();
        if (user.contains(INPUT_HOLDER)) {
            user = user.replace(INPUT_HOLDER, input == null ? "{}" : JsonUtils.toJson(input));
        }
        user = renderFieldPlaceholders(user, input);
        messages.add(new ChatMessageDTO().setRole(ROLE_USER).setContent(user));
        return messages;
    }

    /** If outputSchema is configured, set response_format=json_schema / object (when the model does not support it, the LLM layer still follows the prompt hint). */
    private void applyResponseFormat(ChatCompletionRequestDTO request, String outputSchema, boolean visual) {
        if (!StringUtils.hasText(outputSchema)) {
            return;
        }
        try {
            com.buukle.agent.model.dtvo.dto.complete.ResponseFormatDTO responseFormat =
                    new com.buukle.agent.model.dtvo.dto.complete.ResponseFormatDTO();
            responseFormat.setType(RESPONSE_FORMAT_TYPE_JSON_OBJECT);
            // JSON object mode disallows a nested json_schema. Vision validates the result locally.
            if (visual) {
                request.setResponseFormat(responseFormat);
                return;
            }
            com.buukle.agent.model.dtvo.dto.complete.JsonSchemaDTO jsonSchema =
                    new com.buukle.agent.model.dtvo.dto.complete.JsonSchemaDTO();
            jsonSchema.setName(JSON_SCHEMA_NAME);
            jsonSchema.setSchema(JsonUtils.getMapper().readTree(outputSchema));
            responseFormat.setJson_schema(jsonSchema);
            request.setResponseFormat(responseFormat);
        } catch (Exception e) {
            // schema parse failure: ignore response_format and rely on the prompt hint only.
        }
    }

    /** Parse agent_completions.config and map the supported parameters onto the request (reusing the shared mapping layer, covering all fields). */
    private void applyConfig(ChatCompletionRequestDTO request, String configJson) {
        LlmSamplingConfigDTO cfg = LlmSamplingConfigMapper.fromJson(configJson);
        LlmSamplingConfigMapper.apply(request, cfg);
    }

    private String renderFieldPlaceholders(String text, Map<String, Object> input) {
        if (text == null || input == null || !text.contains("{{")) {
            return text;
        }
        Matcher m = FIELD_PLACEHOLDER.matcher(text);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            Object val = resolvePath(input, m.group(1));
            m.appendReplacement(sb, Matcher.quoteReplacement(val == null ? "" : String.valueOf(val)));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    @SuppressWarnings("unchecked")
    private Object resolvePath(Map<String, Object> map, String path) {
        Object cur = map;
        for (String part : path.split("\\.")) {
            if (cur instanceof Map<?, ?> m && m.containsKey(part)) {
                cur = m.get(part);
            } else {
                return null;
            }
        }
        return cur;
    }

    private CompletionsVO toVO(AgentCompletions c, List<CompletionsPromptVO> prompts) {
        CompletionsVO vo = new CompletionsVO();
        vo.setId(c.getId());
        vo.setName(c.getName());
        vo.setDescription(c.getDescription());
        vo.setModelRouteId(c.getModelRouteId());
        vo.setActivePromptId(c.getActivePromptId());
        vo.setInputSchema(c.getInputSchema());
        vo.setOutputSchema(c.getOutputSchema());
        vo.setConfig(c.getConfig());
        vo.setStatus(c.getStatus());
        vo.setRemark(c.getRemark());
        vo.setBusinessType(c.getBusinessType());
        vo.setOwnerScope(c.getOwnerScope());
        vo.setCreatedBy(c.getCreatedBy());
        vo.setTenantId(c.getTenantId());
        vo.setTenantName(tenantName(c.getTenantId()));
        if (c.getActivePromptId() != null && prompts != null) {
            prompts.stream()
                    .filter(prompt -> c.getActivePromptId().equals(prompt.getId()))
                    .findFirst()
                    .ifPresent(prompt -> vo.setActivePromptVersion(prompt.getVersion()));
        }
        vo.setPrompts(prompts);
        vo.setCreatedAt(c.getCreatedAt() == null ? null : c.getCreatedAt().toString());
        vo.setUpdatedAt(c.getUpdatedAt() == null ? null : c.getUpdatedAt().toString());
        return vo;
    }

    private String tenantName(Long tenantId) {
        if (tenantId == null || tenantScopeSpi == null) {
            return null;
        }
        try {
            return tenantScopeSpi.findTenantName(tenantId);
        } catch (Exception e) {
            return null;
        }
    }
}
