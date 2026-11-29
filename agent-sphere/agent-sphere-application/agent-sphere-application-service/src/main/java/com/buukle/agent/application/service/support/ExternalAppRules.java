package com.buukle.agent.application.service.support;

import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import org.springframework.util.StringUtils;

import java.util.regex.Pattern;

/**
 * Conventions shared by every external application entry point.
 *
 * <p>The mount path is part of the host/app contract: AgentSphere passes it to
 * the sub-app as {@code basename} and qiankun derives the asset base from the
 * entry URL. Keeping one validated convention avoids per-app host changes.
 */
public final class ExternalAppRules {

    /** Mount path convention for external apps. */
    private static final Pattern ACTIVE_RULE = Pattern.compile("^/apps/[a-z0-9-]+$");

    private ExternalAppRules() {
    }

    /**
     * Normalizes the external app mount path, defaulting to {@code /apps/{appKey}}.
     */
    public static String normalizeActiveRule(String value, String appKey) {
        String rule = StringUtils.hasText(value) ? value.trim() : "/apps/" + appKey;
        if (rule.length() > 1 && rule.endsWith("/")) {
            rule = rule.substring(0, rule.length() - 1);
        }
        if (!ACTIVE_RULE.matcher(rule).matches()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "activeRule must match ^/apps/[a-z0-9-]+$");
        }
        return rule;
    }
}
