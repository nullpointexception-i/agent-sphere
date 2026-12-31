package com.buukle.agent.completions.service.impl;

import com.buukle.agent.completions.dtvo.*;
import com.buukle.agent.model.dtvo.dto.complete.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.*;
import javax.imageio.ImageIO;
import static org.junit.jupiter.api.Assertions.*;

class VisionCallsTest {
    @Test
    void separatesImageAndRejectsMimeSpoofing() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2,2,BufferedImage.TYPE_INT_RGB),"png",out);
        String encoded = Base64.getEncoder().encodeToString(out.toByteArray());
        var msg = new ChatMessageDTO().setContent("extract");
        VisionCalls.attach(msg,new CompletionImage("image/png",encoded));
        var parts=(List<?>)msg.getContent();
        assertEquals("extract",((ChatMessagePartDTO)parts.getFirst()).getText());
        assertEquals("data:image/png;base64,"+encoded,((ChatMessagePartDTO)parts.getLast()).getImageUrl().getUrl());
        assertThrows(CompletionFault.class,()->VisionCalls.attach(msg,new CompletionImage("image/jpeg",encoded)));
        assertThrows(CompletionFault.class,()->VisionCalls.attach(msg,new CompletionImage("image/png","invalid!")));
    }

    @Test
    void validatesStructuredResult() {
        VisionCalls calls=new VisionCalls(null,new ObjectMapper());
        String schema="{\"type\":\"object\",\"required\":[\"pages\"],\"properties\":{\"pages\":{\"type\":\"array\",\"minItems\":1}}}";
        calls.validate(schema,"{\"pages\":[{}]}","INVALID_OUTPUT");
        assertThrows(CompletionFault.class,()->calls.validate(schema,"{\"pages\":[]}","INVALID_OUTPUT"));
        assertThrows(CompletionFault.class,()->calls.validate(schema,"{}","INVALID_OUTPUT"));
    }
}
