package com.buukle.agent.completions.controller;

import com.buukle.agent.completions.dtvo.*;
import com.buukle.agent.completions.service.CompletionsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.buukle.agent.common.constant.ApiPrefix;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;
import java.time.Instant;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CompletionsControllerTest {
    private final CompletionsService service=mock(CompletionsService.class);
    private final MockEnvironment env=new MockEnvironment().withProperty("FINANCE_AS_TENANT","9")
            .withProperty("FINANCE_AS_CODE","demo").withProperty("FINANCE_AS_SUBJECT","owner")
            .withProperty("FINANCE_SERVICE_TOKEN","sample").withProperty("FINANCE_HMAC_SECRET","test-key");
    private final CompletionsController controller=new CompletionsController(service,new ObjectMapper(),
            Validation.buildDefaultValidatorFactory().getValidator(),env);

    private MockHttpServletRequest request(String domain,String extra){
        var req=new MockHttpServletRequest("POST",ApiPrefix.V1+"/api/completions");
        req.setContent(("{\"code\":\"demo\",\"subject\":\"owner\",\"businessType\":\""+domain+"\""+extra+"}").getBytes(UTF_8));
        return req;
    }

    @Test void legacyTextAndProtectedDomains() throws Exception {
        controller.execute(request("legacy",""));
        verify(service).execute(any(),argThat(x->x.getImages()==null));
        assertThrows(CompletionFault.class,()->controller.execute(request("ap_extract_v1","")));
        assertThrows(CompletionFault.class,()->controller.execute(request("legacy",",\"images\":[]")));
    }

    private MockHttpServletRequest signed(String service, String actor, String token, String secret, String kind) throws Exception {
        var r=request(kind.equals("PURCHASE_INVOICE")?"ap_invoice_extract_v1":"ap_extract_v1",",\"input\":{\"expectedDocType\":\""+kind+"\"},\"images\":[{\"base64\":\"aA==\",\"mimeType\":\"image/jpeg\"}]");
        String ts=Long.toString(Instant.now().getEpochSecond());
        String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(r.getContentAsByteArray()));
        String data=String.join("\n",service,actor,"9",ts,"POST",r.getRequestURI(),"key",hash);
        var mac=Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(UTF_8),"HmacSHA256"));
        r.addHeader("X-AS-Service",service);r.addHeader("X-AS-Service-Token",token);
        r.addHeader("X-AS-User",actor);r.addHeader("X-AS-Tenant","9");r.addHeader("X-AS-Ts",ts);
        r.addHeader("Idempotency-Key","key");
        r.addHeader("X-AS-Signature",Base64.getEncoder().encodeToString(mac.doFinal(data.getBytes(UTF_8))));
        return r;
    }

    @Test void localServiceAcceptsBothApDocumentTypesOnLoopback() throws Exception {
        String name="finance-preview";
        var r=signed(name,name,"local","local-key","DELIVERY");
        assertThrows(CompletionFault.class,()->controller.execute(r));
        env.setProperty("FINANCE_PREVIEW_SERVICE_TOKEN","local");
        env.setProperty("FINANCE_PREVIEW_HMAC_SECRET","local-key");
        assertThrows(CompletionFault.class,()->controller.execute(signed(name,name,"sample","test-key","DELIVERY")));
        assertThrows(CompletionFault.class,()->controller.execute(signed(name,name,"local","local-key","OTHER")));
        assertThrows(CompletionFault.class,()->controller.execute(signed(name,"8","local","local-key","DELIVERY")));
        r.setRemoteAddr("192.0.2.1");
        assertThrows(CompletionFault.class,()->controller.execute(r));
        verifyNoInteractions(service);
        controller.execute(signed(name,name,"local","local-key","DELIVERY"));
        controller.execute(signed(name,name,"local","local-key","SUPPLIER_STATEMENT"));
        verify(service,times(2)).execute(any(),argThat(x->x.getVerifiedTenant()==9));
    }

    @Test void invoiceDomainRequiresExplicitEnablement() throws Exception {
        String name="finance-preview";
        env.setProperty("FINANCE_PREVIEW_SERVICE_TOKEN","local");
        env.setProperty("FINANCE_PREVIEW_HMAC_SECRET","local-key");
        assertThrows(CompletionFault.class,()->controller.execute(signed(name,name,"local","local-key","PURCHASE_INVOICE")));
        env.setProperty("FINANCE_INVOICE_ENABLED","true");
        controller.execute(signed(name,name,"local","local-key","PURCHASE_INVOICE"));
        controller.execute(signed(name,name,"local","local-key","DELIVERY"));
        verify(service,times(2)).execute(any(),argThat(x->x.getVerifiedTenant()==9));
    }

    @Test void verifiesOriginalBytesAndTenant() throws Exception {
        var r=signed("finance","8","sample","test-key","DELIVERY");
        controller.execute(r);
        verify(service).execute(any(),argThat(x->x.getVerifiedTenant()==9 && x.getImages().size()==1));
        r.setContent(r.getContentAsByteArray());r.removeHeader("X-AS-Tenant");r.addHeader("X-AS-Tenant","10");
        assertEquals(403,assertThrows(CompletionFault.class,()->controller.execute(r)).status);
    }
}
