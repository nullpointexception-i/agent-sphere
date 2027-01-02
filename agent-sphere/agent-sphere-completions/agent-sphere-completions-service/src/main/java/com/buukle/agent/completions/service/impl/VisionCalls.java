package com.buukle.agent.completions.service.impl;

import com.buukle.agent.completions.dtvo.*;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessagePartDTO;
import com.fasterxml.jackson.databind.*;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import lombok.RequiredArgsConstructor;
import org.redisson.api.*;
import org.redisson.client.codec.StringCodec;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.io.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Component
@RequiredArgsConstructor
public class VisionCalls {
    private record Cached(String digest, ChatCompletionsResp result) {}
    private static final int LIMIT_BYTES = 8 * 1024 * 1024;
    private static final int LIMIT_PIXELS = 24_000_000;
    private static final Duration TTL = Duration.ofMinutes(30);
    private final RedissonClient redis;
    private final ObjectMapper mapper;

    ChatCompletionsResp once(CompletionsInput input, Long owner, String domain, Supplier<ChatCompletionsResp> action) {
        String scope = "completions:vision:" + input.getVerifiedService() + ":" + input.getVerifiedTenant() + ":" + owner + ":" + domain + ":" + input.getRequestKey();
        RLock lock = redis.getLock(scope + ":lock");
        try {
            if (!lock.tryLock(0,90,TimeUnit.SECONDS)) throw new CompletionFault(409,"IN_PROGRESS");
            try {
                RBucket<String> cache = redis.getBucket(scope+":response",StringCodec.INSTANCE);
                String previous = cache.get();
                if (previous != null) {
                    var entry = mapper.readTree(previous);
                    if(!input.getDigest().equals(entry.path("digest").asText())) throw new CompletionFault(409,"KEY_CONFLICT");
                    return mapper.treeToValue(entry.path("result"),ChatCompletionsResp.class);
                }
                // The completed response owns the digest for its entire cache lifetime.
                // Keep the separate reservation only for requests without a completed response.
                RBucket<String> hash = redis.getBucket(scope+":digest",StringCodec.INSTANCE);
                if (!hash.setIfAbsent(input.getDigest(),TTL) && !input.getDigest().equals(hash.get()))
                    throw new CompletionFault(409,"KEY_CONFLICT");
                ChatCompletionsResp result = action.get();
                cache.set(mapper.writeValueAsString(new Cached(input.getDigest(),result)),TTL);
                return result;
            } finally {
                if(lock.isHeldByCurrentThread()) lock.unlock();
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new CompletionFault(503,"INTERRUPTED");
        } catch (IOException | org.redisson.client.RedisException ex) {
            throw new CompletionFault(503,"CACHE_UNAVAILABLE");
        }
    }

    static void attach(ChatMessageDTO user, CompletionImage image) {
        if (image==null || image.base64()==null || image.base64().length()>4*((LIMIT_BYTES+2)/3)
                || !("image/jpeg".equals(image.mimeType()) || "image/png".equals(image.mimeType())))
            throw new CompletionFault(400,"INVALID_IMAGE");
        try {
            byte[] bytes=Base64.getDecoder().decode(image.base64());
            if (bytes.length>LIMIT_BYTES) throw new CompletionFault(413,"IMAGE_TOO_LARGE");
            try (var stream=new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers=ImageIO.getImageReaders(stream);
                if(!readers.hasNext()) throw new CompletionFault(400,"INVALID_IMAGE");
                var reader=readers.next();
                try {
                    reader.setInput(stream,true,true);
                    if(!image.mimeType().equals("image/"+reader.getFormatName().toLowerCase(Locale.ROOT))
                            || (long)reader.getHeight(0)*reader.getWidth(0)>LIMIT_PIXELS)
                        throw new CompletionFault(400,"IMAGE_MISMATCH");
                    reader.read(0).flush();
                } finally {reader.dispose();}
            }
        } catch (IOException | IllegalArgumentException ex) {
            throw new CompletionFault(400,"INVALID_IMAGE");
        }
        String url="data:"+image.mimeType()+";base64,"+image.base64();
        user.setContent(List.of(
                new ChatMessagePartDTO().setType(ChatMessagePartDTO.TYPE_TEXT).setText((String)user.getContent()),
                new ChatMessagePartDTO().setType(ChatMessagePartDTO.TYPE_IMAGE_URL)
                        .setImageUrl(new ChatMessagePartDTO.ImageUrl().setUrl(url))));
    }

    JsonNode validate(String schema, Object value, String code) {
        try {
            JsonNode definition = mapper.readTree(schema);
            if(!definition.isObject() || !definition.path("type").asText().equals("object")
                    || !definition.findValues("$ref").isEmpty() || !definition.findValues("$dynamicRef").isEmpty())
                throw new CompletionFault(422,"INVALID_SCHEMA");
            JsonNode data=value instanceof String text ? mapper.reader()
                    .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(text) : mapper.valueToTree(value);
            if(!JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012).getSchema(definition).validate(data).isEmpty())
                throw new CompletionFault(422,code);
            return data;
        } catch (CompletionFault fault) {
            throw fault;
        } catch (Exception invalid) {
            throw new CompletionFault(422,code);
        }
    }
}
