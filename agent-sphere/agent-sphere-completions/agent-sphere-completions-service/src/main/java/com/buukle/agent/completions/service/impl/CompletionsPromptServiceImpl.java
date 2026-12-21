package com.buukle.agent.completions.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.CompletionsPromptVO;
import com.buukle.agent.completions.dtvo.CreatePromptDTO;
import com.buukle.agent.completions.dtvo.enums.CompletionsEnum;
import com.buukle.agent.completions.exception.CompletionsErrorCode;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.CompletionsPromptService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class CompletionsPromptServiceImpl implements CompletionsPromptService {

    private final CompletionsMapper completionsMapper;
    private final CompletionsPromptMapper promptMapper;

    @Override
    @Transactional
    public CompletionsPromptVO addVersion(Long completionsId, CreatePromptDTO dto) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertWritable(
                enterpriseRootId, PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        AgentCompletions c = requireCompletion(completionsId, enterpriseRootId);
        Integer maxVersion = promptMapper.selectList(
                        new LambdaQueryWrapper<AgentCompletionsPrompt>()
                                .eq(AgentCompletionsPrompt::getCompletionsId, completionsId)
                                .eq(AgentCompletionsPrompt::getTenantId, c.getTenantId())
                                .orderByDesc(AgentCompletionsPrompt::getVersion))
                .stream().findFirst().map(AgentCompletionsPrompt::getVersion).orElse(0);

        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setCompletionsId(completionsId);
        prompt.setVersion(maxVersion + 1);
        prompt.setPromptSystem(dto.getPromptSystem());
        prompt.setPromptUser(dto.getPromptUser());
        prompt.setStatus(CompletionsEnum.STATUS_ACTIVE);
        prompt.setTenantId(c.getTenantId());
        promptMapper.insert(prompt);
        return toVO(prompt);
    }

    @Override
    public List<CompletionsPromptVO> listByCompletions(Long completionsId) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertReadable(enterpriseRootId);
        AgentCompletions c = requireCompletion(completionsId, enterpriseRootId);
        return promptMapper.selectList(
                        new LambdaQueryWrapper<AgentCompletionsPrompt>()
                                .eq(AgentCompletionsPrompt::getCompletionsId, completionsId)
                                .eq(AgentCompletionsPrompt::getTenantId, c.getTenantId())
                                .orderByAsc(AgentCompletionsPrompt::getVersion))
                .stream().map(this::toVO).toList();
    }

    @Override
    @Transactional
    public void activate(Long completionsId, Long promptId) {
        Long enterpriseRootId = CompletionsEnterpriseGuard.requireEnterpriseRoot();
        CompletionsEnterpriseGuard.assertWritable(
                enterpriseRootId, PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        AgentCompletions c = requireCompletion(completionsId, enterpriseRootId);
        AgentCompletionsPrompt prompt = promptMapper.selectOne(
                new LambdaQueryWrapper<AgentCompletionsPrompt>()
                        .eq(AgentCompletionsPrompt::getId, promptId)
                        .eq(AgentCompletionsPrompt::getTenantId, c.getTenantId())
                        .last("LIMIT 1"));
        if (prompt == null) {
            throw new BizException(CompletionsErrorCode.PROMPT_NOT_FOUND);
        }
        if (!completionsId.equals(prompt.getCompletionsId())) {
            throw new BizException(CompletionsErrorCode.PROMPT_NOT_BELONG);
        }
        if (!Objects.equals(prompt.getTenantId(), c.getTenantId())) {
            throw new BizException(CompletionsErrorCode.PROMPT_NOT_BELONG);
        }
        c.setActivePromptId(promptId);
        completionsMapper.updateById(c);
    }

    private AgentCompletions requireCompletion(Long completionsId, Long enterpriseRootId) {
        AgentCompletions c = completionsMapper.selectOne(
                new LambdaQueryWrapper<AgentCompletions>()
                        .eq(AgentCompletions::getId, completionsId)
                        .eq(AgentCompletions::getTenantId, enterpriseRootId)
                        .eq(AgentCompletions::getOwnerScope, ResourceScope.ENTERPRISE)
                        .last("LIMIT 1"));
        if (c == null) {
            throw new BizException(CompletionsErrorCode.COMPLETIONS_NOT_FOUND);
        }
        return c;
    }

    private CompletionsPromptVO toVO(AgentCompletionsPrompt p) {
        CompletionsPromptVO vo = new CompletionsPromptVO();
        vo.setId(p.getId());
        vo.setVersion(p.getVersion());
        vo.setPromptSystem(p.getPromptSystem());
        vo.setPromptUser(p.getPromptUser());
        vo.setRemark(p.getRemark());
        vo.setCreatedAt(p.getCreatedAt() == null ? null : p.getCreatedAt().toString());
        vo.setUpdatedAt(p.getUpdatedAt() == null ? null : p.getUpdatedAt().toString());
        return vo;
    }
}
