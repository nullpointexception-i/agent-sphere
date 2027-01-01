package com.buukle.agent.completions.service.impl;

import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsCall;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.dtvo.CompletionImage;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.CompletionsCallService;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.model.spi.RouteSpi;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.redisson.api.RBucket;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.redisson.client.codec.StringCodec;
import org.springframework.test.util.ReflectionTestUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Duration;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.endsWith;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class VisionRoutingTest {
    @Test
    @SuppressWarnings("unchecked")
    void ignoresTextFallbackAndReplaysWithoutLeakingContent() throws Exception {
        var redis = mock(RedissonClient.class);
        RBucket<String> digest = mock(RBucket.class), response = mock(RBucket.class);
        var saved = new AtomicReference<String>();
        var storedDigest = new AtomicReference<String>();
        when(redis.<String>getBucket(endsWith(":digest"), eq(StringCodec.INSTANCE))).thenReturn(digest);
        when(redis.<String>getBucket(endsWith(":response"), eq(StringCodec.INSTANCE))).thenReturn(response);
        when(digest.setIfAbsent(anyString(), any(Duration.class))).thenAnswer(call -> {
            if (storedDigest.get() == null) {
                storedDigest.set(call.getArgument(0));
                return true;
            }
            return false;
        });
        when(digest.get()).thenAnswer(call -> storedDigest.get());
        when(response.get()).thenAnswer(call -> saved.get());
        doAnswer(call -> {
            saved.set(call.getArgument(0));
            return null;
        }).when(response).set(anyString(), any(Duration.class));
        var lock = mock(RLock.class);
        when(redis.getLock(anyString())).thenReturn(lock);
        when(lock.tryLock(anyLong(), anyLong(), any())).thenReturn(true);
        when(lock.isHeldByCurrentThread()).thenReturn(true);

        var configs = mock(CompletionsMapper.class);
        var prompts = mock(CompletionsPromptMapper.class);
        var routes = mock(RouteListBuilder.class);
        var keys = mock(ApiKeySpi.class);
        var model = mock(KernelLlmService.class);
        var calls = mock(CompletionsCallService.class);
        var sso = mock(SsoIdentitySpi.class);
        var tenants = mock(TenantScopeSpi.class);
        var resolver = mock(ExternalTenantResolver.class);
        var routeSpi = mock(RouteSpi.class);
        var service = new CompletionsServiceImpl(configs, prompts, null, calls, routes, keys, model,
                new VisionCalls(redis, new ObjectMapper()), sso, tenants, resolver, routeSpi, mock(CompletionActorResolver.class));
        ReflectionTestUtils.setField(service, "callTimeout", Duration.ofSeconds(60));
        var auth = CallerAuth.of("demo", "subject", "document_read");
        when(sso.resolveForSignedService("demo", "subject", "document-reader")).thenReturn(ResolvedIdentityVO.of(5L, "owner", "Owner"));
        when(resolver.resolveForCaller("demo", 5L)).thenReturn(
                new ExternalTenantContext(3L, "acme", "Acme", "ENTERPRISE", 3L));
        var config = new AgentCompletions();
        config.setId(7L);
        config.setActivePromptId(8L);
        config.setModelRouteId(1L);
        config.setTenantId(3L);
        config.setOwnerScope(ResourceScope.ENTERPRISE);
        config.setInputSchema("{\"type\":\"object\"}");
        config.setOutputSchema("{\"type\":\"object\"}");
        when(configs.selectList(any())).thenReturn(List.of(config));
        var prompt = new AgentCompletionsPrompt();
        prompt.setId(8L);
        prompt.setCompletionsId(7L);
        prompt.setTenantId(3L);
        prompt.setPromptUser("{{input}}");
        when(prompts.selectOne(any())).thenReturn(prompt);
        var owned = new ModelRouteVO();
        owned.setId(1L);
        owned.setTenantId(3L);
        owned.setOwnerScope(ResourceScope.ENTERPRISE);
        when(routeSpi.getRoute(1L)).thenReturn(owned);
        var route = new ModelRouteFullVO();
        route.setId(1L);
        route.setTenantId(3L);
        route.setStatus("ACTIVE");
        route.setOwnerScope(ResourceScope.ENTERPRISE);
        route.setApiKeyId(10L);
        route.setModelName("vision");
        route.setCompany("openai");
        route.setBaseUrl("https://vision.example");
        when(routes.fromRouteId(1L)).thenReturn(List.of(route));
        when(keys.getApiKeyValue(10L)).thenReturn("test");
        var data = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB), "png", data);
        var input = CompletionsInput.of(Collections.singletonMap("period", "2026-11"));
        input.setImages(List.of(new CompletionImage("image/png", Base64.getEncoder().encodeToString(data.toByteArray()))));
        input.setRequestKey("doc");
        input.setDigest("hash");
        input.setVerifiedTenant(3L);
        input.setVerifiedService("document-reader");
        assertEquals("NO_MODEL_ROUTE", assertThrows(CompletionFault.class, () -> service.execute(auth, input)).getMessage());
        route.setSupportsAttachment(true);
        var output = new KernelLlmService.InvokeResult();
        output.setSuccess(true);
        output.setContent("{\"sensitive\":true}");
        when(model.invokeSync(any(), any(), any(), eq("vision"), any(ChatCompletionRequestDTO.class), any(), anyLong()))
                .thenReturn(output);
        ChatCompletionsResp first = service.execute(auth, input);
        assertEquals(8L, first.getPromptId());
        assertEquals(output.getContent(), first.getContent());
        assertTrue(first.getResult().path("sensitive").asBoolean());
        assertEquals(first.getResult(), service.execute(auth, input).getResult());
        verify(model).invokeSync(any(), any(), any(), eq("vision"), argThat(request -> request.isSensitive()
                && "json_object".equals(request.getResponseFormat().getType())
                && request.getResponseFormat().getJson_schema() == null
                && request.getMessages().getLast().getContent() instanceof List<?>), argThat(meta -> meta.isSensitive()), anyLong());
        verify(calls).record(argThat((AgentCompletionsCall c) -> "{}".equals(c.getOutput()) && !c.getInput().contains("2026-11")));
        // The original reservation can expire before the completed response does.
        storedDigest.set(null);
        String originalDigest = input.getDigest();
        input.setDigest("different");
        var conflict = assertThrows(CompletionFault.class, () -> service.execute(auth, input));
        assertEquals(409, conflict.status);
        assertEquals("KEY_CONFLICT", conflict.getMessage());
        assertNull(storedDigest.get());

        input.setDigest(originalDigest);
        assertEquals(first.getResult(), service.execute(auth, input).getResult());
        assertNull(storedDigest.get());
    }
}
