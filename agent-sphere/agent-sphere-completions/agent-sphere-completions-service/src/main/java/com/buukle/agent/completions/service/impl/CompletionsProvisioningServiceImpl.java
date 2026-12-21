package com.buukle.agent.completions.service.impl;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.completions.dtvo.CompletionsPromptVO;
import com.buukle.agent.completions.dtvo.CompletionsVO;
import com.buukle.agent.completions.dtvo.CreateCompletionsDTO;
import com.buukle.agent.completions.dtvo.CreatePromptDTO;
import com.buukle.agent.completions.dtvo.TenantCompletionProvisionDTO;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.CompletionsService;
import com.buukle.agent.completions.spi.CompletionsProvisioningSpi;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CompletionsProvisioningServiceImpl implements CompletionsProvisioningSpi {

    private static final int LOOKUP_PAGE = 1;
    private static final int LOOKUP_SIZE = 20;

    private final CompletionsService completionsService;
    private final CompletionsPromptService completionsPromptService;

    @Override
    @Transactional
    public Long ensureTenantCompletion(TenantCompletionProvisionDTO dto) {
        if (dto == null || !StringUtils.hasText(dto.getName())) {
            return null;
        }
        assertEnterpriseTemplateScope();
        if (existsInTenant(dto)) {
            return null;
        }
        CreateCompletionsDTO create = new CreateCompletionsDTO();
        create.setName(dto.getName());
        create.setDescription(dto.getDescription());
        create.setModelRouteId(dto.getModelRouteId());
        create.setInputSchema(dto.getInputSchema());
        create.setOutputSchema(dto.getOutputSchema());
        create.setConfig(dto.getConfig());
        create.setRemark(dto.getRemark());
        create.setBusinessType(dto.getBusinessType());
        CompletionsVO created = completionsService.create(create);

        if (StringUtils.hasText(dto.getPromptUser())) {
            CreatePromptDTO prompt = new CreatePromptDTO();
            prompt.setPromptSystem(dto.getPromptSystem());
            prompt.setPromptUser(dto.getPromptUser());
            CompletionsPromptVO version = completionsPromptService.addVersion(created.getId(), prompt);
            completionsPromptService.activate(created.getId(), version.getId());
        }
        return created.getId();
    }

    /** Completions provisioning is only used by the enterprise resource template initializer. */
    private void assertEnterpriseTemplateScope() {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope == null || !TenantKind.isEnterprise(scope.tenantKind())
                || scope.selfOnly() || scope.currentTenantId() == null
                || !scope.currentTenantId().equals(scope.enterpriseId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Completions provisioning requires an enterprise tenant scope");
        }
    }

    private boolean existsInTenant(TenantCompletionProvisionDTO dto) {
        Page<CompletionsVO> page = completionsService.list(
                dto.getName(), null, null, LOOKUP_PAGE, LOOKUP_SIZE);
        List<CompletionsVO> records = page == null || page.getRecords() == null
                ? List.of() : page.getRecords();
        return records.stream().anyMatch(item ->
                dto.getName().equals(item.getName())
                        || (StringUtils.hasText(dto.getBusinessType())
                        && dto.getBusinessType().equals(item.getBusinessType())));
    }
}
