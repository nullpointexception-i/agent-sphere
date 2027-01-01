package com.buukle.agent.application.service;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationSigning;
import com.buukle.agent.application.dtvo.ApplicationSigningDTO;
import com.buukle.agent.application.repository.ApplicationSigningMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.service.support.ApplicationSigningCache;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.exception.GlobalExceptionHandler;
import com.buukle.agent.common.security.CryptoService;
import com.buukle.agent.common.config.SystemConfigSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.redisson.api.RBucket;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static com.buukle.agent.application.domain.ApplicationSigningCredential.HMAC;
import static java.util.concurrent.TimeUnit.SECONDS;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ApplicationSigningServiceTest {
    private static final long APP = 4L;
    private static final long TENANT = 2L;
    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);
    private static final String HMAC_VALUE = "test-hmac-key-only-for-unit-tests";

    private final ApplicationSigningMapper mapper = mock(ApplicationSigningMapper.class);
    private final BizApplicationMapper applications = mock(BizApplicationMapper.class);
    private final CryptoService crypto = spy(new CryptoService(mock(SystemConfigSpi.class)));
    private final RedissonClient redis = mock(RedissonClient.class);
    private final RBucket<String> generation = mock();
    private final RLock lock = mock(RLock.class);
    private ApplicationSigningService service;
    private ApplicationSigningService otherReplica;

    private ApplicationSigningService newService() {
        var instance = new ApplicationSigningService(mapper, applications, mock(BizApplicationMemberMapper.class),
                crypto,
                new ApplicationSigningCache(redis));
        ReflectionTestUtils.setField(instance, "encryptionKey", KEY);
        return instance;
    }

    private final BizApplication app = new BizApplication();

    @BeforeEach
    void setUp() throws InterruptedException {
        AuthContext.setUserId(9L);
        AuthContext.setUsername("manager");
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        TenantContext.set(TENANT);
        TenantScopeHolder.start(new TenantScope(9L, "manager", TENANT, Set.of(TENANT),
                false, Set.of(TENANT), true, TenantKind.ENTERPRISE, TENANT, "/1/2/", 1));
        app.setId(APP);
        app.setTenantId(TENANT);
        app.setOwnerScope("ENTERPRISE");
        app.setAppType("EXTERNAL");
        when(applications.selectById(APP)).thenReturn(app);
        var version = new AtomicReference<>("initial");
        when(redis.<String>getBucket(anyString(), any(org.redisson.client.codec.Codec.class))).thenReturn(generation);
        when(redis.getLock(anyString())).thenReturn(lock);
        when(generation.get()).thenAnswer(call -> version.get());
        doAnswer(call -> {
            version.set(call.getArgument(0));
            return null;
        }).when(generation).set(anyString());
        when(lock.tryLock(anyLong(), eq(SECONDS))).thenReturn(true);
        service = newService();
        otherReplica = newService();
        TransactionSynchronizationManager.initSynchronization();
    }

    @AfterEach
    void resetContext() {
        TransactionSynchronizationManager.clearSynchronization();
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    private BizApplicationSigning saveDelegatedProfile() {
        var request = new ApplicationSigningDTO();
        request.setEnabled(true);
        request.setHmacSecret(HMAC_VALUE);
        when(mapper.insert(any())).thenReturn(1);
        var saved = service.save(APP, request);
        assertEquals(1L, saved.revision());
        assertTrue(saved.credentialsConfigured());

        var captured = ArgumentCaptor.forClass(BizApplicationSigning.class);
        verify(mapper).insert(captured.capture());
        return captured.getValue();
    }

    @Test
    void savesEncryptedHmacWithoutCallAuthorizationLimits() {
        var signing = saveDelegatedProfile();

        assertNotEquals(HMAC_VALUE, signing.getHmacCiphertext());

        when(mapper.active("app-signing-4")).thenReturn(signing);
        var access = service.lookup("app-signing-4");
        assertNull(access.getTokenDigest());
        assertNull(access.getServiceToken());
        assertEquals(HMAC_VALUE, access.getHmacSecret());
        assertTrue(access.isIntrospection());
        assertEquals(TENANT, access.getCompletions().getTenantId());
        assertEquals(List.of(), access.getCompletions().getActorRoles());
        assertEquals(List.of(), access.getCompletions().getGrants());
        assertEquals(TENANT, access.getIntrospectionTenantId());
    }

    @Test
    void cachesTheWholeProfileAndInvalidatesItAcrossReplicasWhenCredentialsChange() {
        var signing = saveDelegatedProfile();
        commitCacheInvalidation();
        String serviceName = signing.getServiceName();
        String originalCiphertext = signing.getHmacCiphertext();
        when(mapper.active(serviceName)).thenReturn(signing);

        assertEquals(HMAC_VALUE, otherReplica.lookup(serviceName).getHmacSecret());
        assertEquals(HMAC_VALUE, otherReplica.lookup(serviceName).getHmacSecret());
        verify(mapper).active(serviceName);
        verify(crypto).decryptWithKey(originalCiphertext, KEY);

        String rotatedKey = "test-rotated-hmac-key";
        when(mapper.find(APP)).thenReturn(signing);
        when(mapper.update(any())).thenReturn(1);
        var request = new ApplicationSigningDTO();
        request.setRevision(1);
        request.setEnabled(true);
        request.setHmacSecret(rotatedKey);
        service.save(APP, request);
        commitCacheInvalidation();

        var refreshed = otherReplica.lookup(serviceName);
        assertEquals(rotatedKey, refreshed.getHmacSecret());
        assertEquals(List.of(), refreshed.getCompletions().getGrants());
        verify(mapper, times(2)).active(serviceName);
    }

    @Test
    void loadsTheCurrentProfileWhenRedisIsUnavailable() {
        var signing = saveDelegatedProfile();
        String serviceName = signing.getServiceName();
        when(mapper.active(serviceName)).thenReturn(signing, (BizApplicationSigning) null);
        assertNotNull(service.lookup(serviceName));

        when(generation.get()).thenThrow(new RedisException("unavailable"));
        assertNull(service.lookup(serviceName));
        verify(mapper, times(2)).active(serviceName);
    }

    @Test
    void doesNotCacheABeforeCommitReadOrTakeTheWriteLockDuringDatabaseLoad() {
        var signed = saveDelegatedProfile();
        var pending = TransactionSynchronizationManager.getSynchronizations().getFirst();
        pending.beforeCommit(false);
        when(lock.isLocked()).thenReturn(true);
        when(mapper.active(signed.getServiceName())).thenReturn(signed, (BizApplicationSigning) null);

        assertNotNull(otherReplica.lookup(signed.getServiceName()));

        pending.afterCompletion(TransactionSynchronization.STATUS_COMMITTED);
        when(lock.isLocked()).thenReturn(false);
        assertNull(otherReplica.lookup(signed.getServiceName()));
        verify(mapper, times(2)).active(signed.getServiceName());
        verify(lock, never()).tryLock();
        verify(lock).unlock();
    }

    @Test
    void reportsLockTimeoutAsServiceUnavailableAndKeepsTheCurrentGeneration() throws Exception {
        saveDelegatedProfile();
        when(lock.tryLock(anyLong(), eq(SECONDS))).thenReturn(false);
        var pending = TransactionSynchronizationManager.getSynchronizations().getFirst();

        var error = assertThrows(BizException.class, () -> pending.beforeCommit(false));
        pending.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);

        assertEquals(CommonErrorCode.SERVICE_UNAVAILABLE.getCode(), error.getErrorCode());
        assertTrue(error.getMessage().contains("cache lock"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, new GlobalExceptionHandler().handleBizException(error).getStatusCode());
        verify(generation, never()).set(anyString());
        verify(lock, never()).unlock();
    }

    private void commitCacheInvalidation() {
        var synchronizations = TransactionSynchronizationManager.getSynchronizations();
        synchronizations.forEach(sync -> sync.beforeCommit(false));
        synchronizations.forEach(sync -> sync.afterCompletion(TransactionSynchronization.STATUS_COMMITTED));
        TransactionSynchronizationManager.clearSynchronization();
        TransactionSynchronizationManager.initSynchronization();
    }

    @Test
    void revealsSavedHmacOnlyForTheCurrentRevisionAndTenant() {
        var signing = saveDelegatedProfile();
        when(mapper.find(APP)).thenReturn(signing);
        assertEquals(HMAC_VALUE, service.reveal(APP, HMAC, 1).value());
        assertThrows(BizException.class, () -> service.reveal(APP, HMAC, 0));
        app.setTenantId(3L);
        assertThrows(BizException.class, () -> service.reveal(APP, HMAC, 1));
    }

    @Test
    void disablingKeepsRegisteredNameAndHmacWithoutAllowingCalls() {
        var signing = saveDelegatedProfile();
        signing.setServiceName("configured-app");
        commitCacheInvalidation();
        when(mapper.active("configured-app")).thenReturn(signing);
        assertNotNull(otherReplica.lookup("configured-app"));
        String ciphertext = signing.getHmacCiphertext();
        when(mapper.find(APP)).thenReturn(signing);
        when(mapper.update(any())).thenReturn(1);
        var request = new ApplicationSigningDTO();
        request.setRevision(1);
        var saved = service.save(APP, request);

        assertFalse(saved.enabled());
        assertEquals("configured-app", saved.serviceName());
        assertEquals("DISABLED", signing.getStatus());
        assertEquals(ciphertext, signing.getHmacCiphertext());
        when(mapper.active("configured-app")).thenReturn(null);
        commitCacheInvalidation();
        assertNull(otherReplica.lookup("configured-app"));
    }

    @Test
    void lookupUsesTheApplicationTenantRatherThanAStoredSigningTenant() {
        var signing = saveDelegatedProfile();
        when(mapper.active("app-signing-4")).thenReturn(signing);

        var access = service.lookup("app-signing-4");
        assertEquals(HMAC_VALUE, access.getHmacSecret());
        assertEquals(TENANT, access.getIntrospectionTenantId());
        assertNull(access.getTokenDigest());
    }

    @Test
    void rejectsBlankHmacChangesAndEnablingWithoutASecret() {
        var request = new ApplicationSigningDTO();
        request.setHmacSecret(" ");
        assertThrows(BizException.class, () -> service.save(APP, request));
        request.setHmacSecret(null);
        request.setEnabled(true);
        assertThrows(BizException.class, () -> service.save(APP, request));
        verify(mapper, never()).insert(any());
        verify(mapper, never()).update(any());
    }
}
