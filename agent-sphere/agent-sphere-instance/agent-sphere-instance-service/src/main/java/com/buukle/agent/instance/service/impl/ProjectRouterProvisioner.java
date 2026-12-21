package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.buukle.agent.admin.spi.TenantProvisioningSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi.TenantInfo;
import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.vo.CapabilityVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.service.converter.InstanceConverter;
import com.buukle.agent.instance.spi.InstanceCapabilitySpi;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;

/**
 * Idempotent provisioning of the enterprise-level Project Assistant instance.
 *
 * <p>Project Assistants belong to the enterprise root tenant. Organizations resolve their enterprise
 * root at first use and reuse the enterprise {@code PROJECT_ROUTER} instead of creating an
 * organization copy. V191 seeds existing tenants; this component repairs a missing enterprise
 * instance or missing project-tool bindings at first use.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ProjectRouterProvisioner {

    private static final String INSTANCE_NAME = "Project Assistant";
    private static final String INSTANCE_DESCRIPTION = "Enterprise-level assistant for the project space";
    private static final String SYSTEM_OPERATOR = "system";
    private static final List<Integer> PROJECT_TOOL_IDS = List.of(
            BuiltinToolEnum.PROJECT_QUERY.getId(),
            BuiltinToolEnum.PROJECT_MUTATE.getId(),
            BuiltinToolEnum.PROJECT_AVATAR.getId(),
            BuiltinToolEnum.PROJECT_COMMENT.getId());

    private final InstanceMapper instanceMapper;
    private final InstanceCapabilitySpi capabilitySpi;
    private final RouteSpi routeSpi;
    private final InstanceConverter instanceConverter;
    // Resolve lazily: InstanceServiceImpl -> ProjectRouterProvisioner -> TenantService
    // -> TenantResourceProvisioner -> InstanceSpi would otherwise form a constructor cycle.
    private final ObjectProvider<TenantProvisioningSpi> tenantProvisioningSpiProvider;

    /**
     * Ensure the enterprise has exactly one PROJECT_ROUTER with the project tools bound.
     *
     * @param tenantId current tenant; organizations resolve to their enterprise root
     * @return the effective instance, or {@code null} when no model route is configured or the
     *         enterprise root cannot be resolved
     */
    public InstanceVO ensure(Long tenantId) {
        if (tenantId == null) {
            return null;
        }
        TenantProvisioningSpi tenantProvisioningSpi = tenantProvisioningSpiProvider.getIfAvailable();
        TenantInfo tenantInfo = tenantProvisioningSpi == null
                ? null : tenantProvisioningSpi.findTenant(tenantId);
        Long enterpriseId = resolveEnterpriseId(tenantId, tenantInfo);
        if (enterpriseId == null) {
            log.warn("Project assistant skipped: unable to resolve enterprise root for tenant {}", tenantId);
            return null;
        }
        TenantScope previous = TenantScopeHolder.get();
        try {
            // Enterprise instances/bindings may have been created by 'system' or another admin;
            // a self-only request scope would hide them and attempt duplicate inserts.
            TenantScopeHolder.start(TenantScope.tenantOnly(
                    enterpriseId, SYSTEM_OPERATOR, TenantKind.ENTERPRISE, enterpriseId, null, null));
            AgentInstance instance = find(enterpriseId);
            if (instance == null) {
                Long modelRouteId = resolveModelRouteId(enterpriseId);
                if (modelRouteId == null) {
                    log.warn("Project assistant not provisioned: enterprise {} has no model route",
                            enterpriseId);
                    return null;
                }
                instance = create(enterpriseId, modelRouteId);
            }
            bindProjectTools(instance);
            return instanceConverter.toVO(instance);
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    private static Long resolveEnterpriseId(Long tenantId, TenantInfo tenantInfo) {
        if (tenantInfo == null) {
            return tenantId;
        }
        if (TenantKind.isOrganization(tenantInfo.tenantKind())) {
            return tenantInfo.rootEnterpriseId();
        }
        if (TenantKind.isPlatform(tenantInfo.tenantKind())) {
            return null;
        }
        return tenantId;
    }

    public AgentInstance find(Long tenantId) {
        if (tenantId == null) {
            return null;
        }
        return instanceMapper.selectOne(new LambdaQueryWrapper<AgentInstance>()
                .eq(AgentInstance::getTenantId, tenantId)
                .eq(AgentInstance::getInstanceRole, InstanceRole.PROJECT_ROUTER.value())
                .orderByAsc(AgentInstance::getId)
                .last("LIMIT 1"));
    }

    private AgentInstance create(Long enterpriseId, Long modelRouteId) {
        AgentInstance instance = new AgentInstance();
        instance.setName(INSTANCE_NAME);
        instance.setDescription(INSTANCE_DESCRIPTION);
        instance.setTenantId(enterpriseId);
        instance.setInstanceRole(InstanceRole.PROJECT_ROUTER.value());
        instance.setOwnerScope(ResourceScope.ENTERPRISE);
        instance.setModelRouteId(modelRouteId);
        instance.setAllowConsoleSession(true);
        instance.setAllowWidgetSession(false);
        instance.setStatus(InstanceEnum.STATUS_ENABLED);
        instance.setCreatedBy(SYSTEM_OPERATOR);
        instance.setUpdatedBy(SYSTEM_OPERATOR);
        instanceMapper.insert(instance);
        log.info("Project assistant provisioned: enterprise={}, instance={}", enterpriseId, instance.getId());
        return instance;
    }

    private Long resolveModelRouteId(Long enterpriseId) {
        AgentInstance groupRouter = instanceMapper.selectCurrentByTenant(enterpriseId);
        if (groupRouter != null && groupRouter.getModelRouteId() != null) {
            return groupRouter.getModelRouteId();
        }
        ModelRouteVO tenantDefault = routeSpi.getTenantDefaultRoute(enterpriseId);
        if (tenantDefault != null && tenantDefault.getId() != null) {
            return tenantDefault.getId();
        }
        ModelRouteVO fallback = routeSpi.getDefaultRoute();
        return fallback == null ? null : fallback.getId();
    }

    private void bindProjectTools(AgentInstance instance) {
        List<CapabilityVO> existing = capabilitySpi.getCapabilitiesByInstance(instance.getId());
        Set<Integer> bound = existing.stream()
                .filter(cap -> InstanceCapabilityEnum.CAPABILITY_TYPE_BUILTIN.equals(cap.getCapabilityType()))
                .map(cap -> cap.getCapabilityId() == null ? -1 : cap.getCapabilityId().intValue())
                .collect(java.util.stream.Collectors.toSet());
        for (Integer toolId : PROJECT_TOOL_IDS) {
            if (bound.contains(toolId)) {
                continue;
            }
            CreateInstanceCapabilityDTO dto = new CreateInstanceCapabilityDTO();
            dto.setInstanceId(instance.getId());
            dto.setCapabilityType(InstanceCapabilityEnum.CAPABILITY_TYPE_BUILTIN);
            dto.setCapabilityId(toolId.longValue());
            dto.setStatus(InstanceCapabilityEnum.STATUS_ENABLED);
            try {
                capabilitySpi.createCapability(dto);
            } catch (org.springframework.dao.DuplicateKeyException duplicate) {
                // A system-created binding from a migration may be invisible to this user's
                // self-only data scope; the unique key is the source of truth.
                log.debug("Project tool {} already bound to instance {}",
                        toolId, instance.getId());
            }
        }
    }
}
