package com.buukle.agent.sso.spi;

import java.util.Collection;
import com.buukle.agent.common.value.KeyedList;

/**
 * Resolve the caller from an SSO identity (provider code + subject).
 * Used by the external capability API (completions / tasks) for authentication at the business layer.
 */
public interface SsoIdentitySpi {

    /**
     * Look up an agent-sphere user by third-party identity code + subject.
     *
     * @return the resolved identity; null when not found
     */
    ResolvedIdentityVO resolveByCodeSubject(String providerCode, String subject);

    /** Resolve a managed subject using the service name from a verified request. */
    ResolvedIdentityVO resolveForSignedService(String providerCode, String subject, String verifiedService);

    /**
     * Look up an identity provider's tenant binding. The caller validates enabled/status and
     * resolves the effective tenant and membership.
     */
    SsoProviderTenantBinding resolveProviderTenant(String providerCode);

    /**
     * Batch display labels for user ids. Each user's latest identity wins; the label subject is the
     * IdP display username (preferred_username), falling back to the raw subject.
     */
    KeyedList<Long, SsoUserLabelVO> labelsByUserIds(Collection<Long> userIds);
}
