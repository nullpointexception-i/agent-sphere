package com.buukle.agent.application.service;

import com.buukle.agent.application.domain.ApplicationSigningCredential;
import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationSigning;
import com.buukle.agent.application.dtvo.ApplicationSigningCredentialVO;
import com.buukle.agent.application.dtvo.ApplicationSigningDTO;
import com.buukle.agent.application.dtvo.ApplicationSigningVO;
import com.buukle.agent.application.repository.ApplicationSigningMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.service.support.ApplicationAccessPolicy;
import com.buukle.agent.application.service.support.ApplicationSigningCache;
import com.buukle.agent.application.service.support.ApplicationSigningCache.Configuration;
import com.buukle.agent.common.config.ApplicationSigningRegistry;
import com.buukle.agent.common.config.ServiceAuthProperties;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.security.CryptoService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;


import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class ApplicationSigningService implements ApplicationSigningRegistry {
    private static final String EXTERNAL_APP = "EXTERNAL";
    private static final int MINIMUM_KEY_BYTES = 32;

    private final ApplicationSigningMapper signingMapper;
    private final BizApplicationMapper applications;
    private final BizApplicationMemberMapper members;
    private final CryptoService crypto;
    private final ApplicationSigningCache signingCache;

    @Value("${buukle.agent.service-auth.application-encryption-key:}")
    private String encryptionKey;

    public ApplicationSigningVO detail(Long appId) {
        var app = requireManage(appId);
        return view(app, signingMapper.find(appId));
    }

    public ApplicationSigningCredentialVO reveal(Long appId,
                                                 ApplicationSigningCredential credential, long revision) {
        requireManage(appId);
        var signing = signingMapper.find(appId);
        if (signing == null || signing.getRevision() != revision) throw stale();
        String ciphertext = switch (credential) {
            case HMAC -> signing.getHmacCiphertext();
        };
        if (ciphertext == null || !keyAvailable()) {
            throw invalid("The saved credential is not available for display");
        }
        try {
            return new ApplicationSigningCredentialVO(crypto.decryptWithKey(ciphertext, encryptionKey));
        } catch (RuntimeException unreadable) {
            throw invalid("The saved credential could not be read");
        }
    }

    @Transactional
    public ApplicationSigningVO save(Long appId, ApplicationSigningDTO dto) {
        var app = requireManage(appId);
        var previous = signingMapper.find(appId);
        long revision = previous == null ? 0 : previous.getRevision();
        if (revision != dto.getRevision()) throw stale();

        var signing = previous == null ? new BizApplicationSigning() : previous;
        signing.setApplicationId(appId);
        if (previous == null) signing.setServiceName(MANAGED_PREFIX + appId);
        signing.setUpdatedBy(ApplicationAccessPolicy.currentUsername());
        signing.setStatus(dto.isEnabled() ? ApplicationAccessPolicy.STATUS_ACTIVE : ApplicationAccessPolicy.STATUS_DISABLED);
        updateCredentials(signing, dto);
        if (dto.isEnabled()) validateEnabled(signing);

        int changed = previous == null ? signingMapper.insert(signing) : signingMapper.update(signing);
        if (changed != 1) throw stale();
        signingCache.invalidateOnCommit();
        signing.setRevision(revision + 1);
        return view(app, signing);
    }

    private void validateEnabled(BizApplicationSigning signing) {
        if (!keyAvailable() || signing.getHmacCiphertext() == null) {
            throw invalid("An application HMAC secret and an encryption key are required");
        }
    }

    private void updateCredentials(BizApplicationSigning signing, ApplicationSigningDTO dto) {
        String secret = dto.getHmacSecret();
        if (secret == null) return;
        if (!StringUtils.hasText(secret)) {
            throw invalid("Enter an HMAC secret to replace the saved credential");
        }
        if (!keyAvailable()) throw invalid("The application signing encryption key is not configured");
        signing.setHmacCiphertext(crypto.encryptWithKey(secret, encryptionKey));
    }

    @Override
    public ServiceAuthProperties.Client lookup(String serviceName) {
        var configuration = signingCache.get(serviceName, this::loadConfiguration);
        if (configuration == null) return null;
        var client = new ServiceAuthProperties.Client();
        client.setHmacSecret(configuration.hmacSecret());
        client.setIntrospection(true);
        client.setIntrospectionTenantId(configuration.tenantId());
        var access = new ServiceAuthProperties.CompletionAccess();
        access.setTenantId(configuration.tenantId());
        access.setActorRoles(List.of());
        access.setGrants(List.of());
        client.setCompletions(access);
        return client;
    }

    private Configuration loadConfiguration(String serviceName) {
        var signing = signingMapper.active(serviceName);
        if (signing == null || signing.getHmacCiphertext() == null || !keyAvailable()) return null;
        var application = applications.selectById(signing.getApplicationId());
        if (application == null || application.getTenantId() == null) return null;
        try {
            return new Configuration(crypto.decryptWithKey(signing.getHmacCiphertext(), encryptionKey),
                    application.getTenantId());
        } catch (RuntimeException unreadable) {
            return null;
        }
    }

    private BizApplication requireManage(Long id) {
        ApplicationAccessPolicy.assertSharedManagePermission();
        var application = applications.selectById(id);
        var current = ApplicationAccessPolicy.currentScope();
        if (application == null || !EXTERNAL_APP.equals(application.getAppType())
                || !Objects.equals(current.currentTenantId(), application.getTenantId())
                || ApplicationAccessPolicy.enterpriseRootId(current) == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "External application signing is unavailable in this tenant");
        }
        ApplicationAccessPolicy.assertCanManage(application, members);
        return application;
    }

    private ApplicationSigningVO view(BizApplication app, BizApplicationSigning signing) {
        if (signing == null) {
            return new ApplicationSigningVO(MANAGED_PREFIX + app.getId(), app.getTenantId(), false,
                    false, keyAvailable(), 0);
        }
        return new ApplicationSigningVO(signing.getServiceName(), app.getTenantId(),
                ApplicationAccessPolicy.STATUS_ACTIVE.equals(signing.getStatus()),
                signing.getHmacCiphertext() != null, keyAvailable(), signing.getRevision());
    }

    private boolean keyAvailable() {
        try {
            return StringUtils.hasText(encryptionKey)
                    && java.util.Base64.getDecoder().decode(encryptionKey).length == MINIMUM_KEY_BYTES;
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private static BizException invalid(String text) {
        return new BizException(CommonErrorCode.PARAM_INVALID, text);
    }

    private static BizException stale() {
        return invalid("Application signing settings changed; reload before saving");
    }
}
