import {
  CheckCircleOutlined,
  CheckOutlined,
  QuestionCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { SECURITY_LEVEL, TOOL_APPROVAL_DECISION } from '@/constants/status';
import {
  APPROVAL_SCOPE_FALLBACK_LABEL_KEY,
  APPROVAL_SCOPE_LABEL_KEYS,
  SECURITY_LEVEL_FALLBACK_LABEL_KEY,
  SECURITY_LEVEL_LABEL_KEYS,
  TOOL_APPROVAL_DECISION_LABEL_KEYS,
} from '@/features/chat/constants';
import {
  approvalDecisionOptions,
  buildClarificationOptions,
  defaultApprovalDecision,
  localizedToolName,
  pendingApprovalCalls,
} from '@/features/chat/model';
import { useTenantId } from '@/hooks/useTenantId';
import { sessionApi } from '@/services/agentSphere/sessions';
import { toErrorMessage } from '@/services/http';
import { tenantQueryKey } from '@/utils/queryKeys';

interface PendingActionsProps {
  sessionId: number;
  disabled?: boolean;
  onResolved: () => void;
}

function ClarificationRunCard({
  sessionId,
  runId,
  clarifications,
  disabled,
  onResolved,
}: {
  sessionId: number;
  runId: number;
  clarifications: any[];
  disabled: boolean;
  onResolved: () => void;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [submitting, setSubmitting] = useState(false);
  const [answers, setAnswers] = useState<
    Record<string, { selected: string[]; text: string }>
  >({});

  useEffect(() => {
    setAnswers((previous) => {
      const next: Record<string, { selected: string[]; text: string }> = {};
      for (const item of clarifications) {
        const id = String(item.clarificationId);
        next[id] = previous[id] || { selected: [], text: '' };
      }
      return next;
    });
  }, [clarifications]);

  const submit = async () => {
    if (disabled) return;
    const payload = clarifications.map((item) => {
      const id = String(item.clarificationId);
      const answer = answers[id] || { selected: [], text: '' };
      return {
        clarificationId: id,
        selected: answer.selected.length ? answer.selected : undefined,
        text: answer.text.trim() ? answer.text.trim() : undefined,
      };
    });
    if (payload.some((item) => !item.selected?.length && !item.text)) {
      message.warning(intl.formatMessage({ id: 'chat.clarificationRequired' }));
      return;
    }
    setSubmitting(true);
    try {
      await sessionApi.resolveClarifications(sessionId, runId, payload);
      message.success(
        intl.formatMessage({ id: 'chat.clarificationSubmitted' }),
      );
      setAnswers({});
      onResolved();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pending-card">
      <div className="pending-card-head">
        <span className="pending-icon clarification">
          <QuestionCircleOutlined />
        </span>
        <strong>{intl.formatMessage({ id: 'chat.clarificationTitle' })}</strong>
      </div>
      {clarifications.map((item) => {
        const id = String(item.clarificationId);
        const options = buildClarificationOptions(
          item,
          intl.formatMessage({ id: 'chat.clarificationConfirm' }),
          intl.formatMessage({ id: 'chat.clarificationReject' }),
        );
        const current = answers[id] || { selected: [], text: '' };
        return (
          <div className="pending-item" key={id}>
            <div className="pending-item-title">
              {item.title ||
                intl.formatMessage({ id: 'chat.clarificationFallbackTitle' })}
            </div>
            {item.description ? (
              <div className="faint cell-sub">{item.description}</div>
            ) : null}
            <Input
              style={{ marginTop: 6 }}
              disabled={disabled || submitting}
              value={current.text}
              placeholder={intl.formatMessage({
                id: 'chat.clarificationInput',
              })}
              onChange={(event) =>
                setAnswers((previous) => ({
                  ...previous,
                  [id]: {
                    ...(previous[id] || { selected: [], text: '' }),
                    text: event.target.value,
                  },
                }))
              }
            />
            {options.length ? (
              <div
                className={`clarification-options ${item.multiple ? 'multiple' : 'single'}`}
                role={item.multiple ? 'group' : 'radiogroup'}
              >
                {options.map((option) => {
                  const active = current.selected.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`clarification-option ${active ? 'selected' : ''}`}
                      disabled={disabled || submitting}
                      aria-pressed={active}
                      onClick={() => {
                        const selected = item.multiple
                          ? active
                            ? current.selected.filter(
                                (value) => value !== option.value,
                              )
                            : [...current.selected, option.value]
                          : active
                            ? []
                            : [option.value];
                        setAnswers((previous) => ({
                          ...previous,
                          [id]: {
                            ...(previous[id] || { selected: [], text: '' }),
                            selected,
                          },
                        }));
                      }}
                    >
                      <span className="clarification-option-mark">
                        {active ? <CheckOutlined /> : null}
                      </span>
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
      <div className="pending-actions">
        <Button
          type="primary"
          size="small"
          disabled={disabled}
          loading={submitting}
          onClick={() => void submit()}
        >
          {intl.formatMessage({ id: 'chat.clarificationSubmit' })}
        </Button>
      </div>
    </div>
  );
}

export function PendingActions({
  sessionId,
  disabled = false,
  onResolved,
}: PendingActionsProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, string>>({});

  const approvalsQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-pending-approvals', sessionId),
    queryFn: ({ signal }) => sessionApi.pendingApprovals(sessionId, { signal }),
  });
  const clarificationsQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'session-pending-clarifications',
      sessionId,
    ),
    queryFn: ({ signal }) =>
      sessionApi.pendingClarifications(sessionId, { signal }),
  });

  const approval = approvalsQuery.data;
  const toolCalls = useMemo(() => pendingApprovalCalls(approval), [approval]);

  useEffect(() => {
    setDecisions((previous) => {
      const next: Record<string, string> = {};
      for (const call of toolCalls) {
        const callId = String(call.callId);
        const allowed = approvalDecisionOptions(call.approvalScope);
        const fallback = defaultApprovalDecision();
        next[callId] =
          previous[callId] && allowed.includes(previous[callId])
            ? previous[callId]
            : fallback;
      }
      return next;
    });
  }, [toolCalls]);

  const clarifyRuns = useMemo(() => {
    const groups = new Map<number, any[]>();
    for (const item of clarificationsQuery.data || []) {
      const runId = Number(item.runId);
      if (!Number.isFinite(runId)) continue;
      if (!groups.has(runId)) groups.set(runId, []);
      groups.get(runId)?.push(item);
    }
    return [...groups.entries()].map(([runId, items]) => ({ runId, items }));
  }, [clarificationsQuery.data]);

  const invalidatePending = () => {
    void queryClient.invalidateQueries({
      queryKey: tenantQueryKey(
        tenantId,
        'session-pending-approvals',
        sessionId,
      ),
    });
    void queryClient.invalidateQueries({
      queryKey: tenantQueryKey(
        tenantId,
        'session-pending-clarifications',
        sessionId,
      ),
    });
    void queryClient.invalidateQueries({
      queryKey: tenantQueryKey(tenantId, 'runtime-state', sessionId),
    });
    onResolved();
  };

  const resolveApproval = async () => {
    if (disabled || !approval?.approvalId || approval.runId == null) return;
    const payload = toolCalls.map((call) => ({
      callId: String(call.callId),
      decision: decisions[String(call.callId)] || defaultApprovalDecision(),
    }));
    if (!payload.length) return;
    setSubmittingApproval(true);
    try {
      await sessionApi.resolveApproval(
        sessionId,
        Number(approval.runId),
        String(approval.approvalId),
        payload,
      );
      message.success(intl.formatMessage({ id: 'chat.approvalSubmitted' }));
      setDecisions({});
      invalidatePending();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    } finally {
      setSubmittingApproval(false);
    }
  };

  if (!toolCalls.length && !clarifyRuns.length) return null;

  return (
    <div className="pending-stack">
      {toolCalls.length ? (
        <div className="pending-card">
          <div className="pending-card-head">
            <span className="pending-icon approval">
              <CheckCircleOutlined />
            </span>
            <strong>{intl.formatMessage({ id: 'chat.approvalTitle' })}</strong>
          </div>
          <div className="pending-item-list">
            {toolCalls.map((call) => {
              const callId = String(call.callId);
              const allowed = approvalDecisionOptions(call.approvalScope);
              const securityKey =
                SECURITY_LEVEL_LABEL_KEYS[String(call.securityLevel || '')] ||
                (call.securityLevel === SECURITY_LEVEL.L2
                  ? SECURITY_LEVEL_LABEL_KEYS[SECURITY_LEVEL.L2]
                  : undefined);
              return (
                <div className="pending-item approval-item" key={callId}>
                  <div className="pending-item-main">
                    <div className="pending-item-title">
                      {localizedToolName(intl.locale, call) || callId}
                    </div>
                    <div className="inline-actions" style={{ marginTop: 4 }}>
                      {call.toolRef ? (
                        <span className="faint cell-sub">{call.toolRef}</span>
                      ) : null}
                      {call.securityLevel ? (
                        <TagPill
                          tone={
                            call.securityLevel === SECURITY_LEVEL.L2
                              ? 'amber'
                              : call.securityLevel === SECURITY_LEVEL.L3
                                ? 'red'
                                : 'default'
                          }
                        >
                          {intl.formatMessage({
                            id:
                              securityKey || SECURITY_LEVEL_FALLBACK_LABEL_KEY,
                          })}
                        </TagPill>
                      ) : null}
                      {call.approvalScope ? (
                        <TagPill tone="blue">
                          {intl.formatMessage({
                            id:
                              APPROVAL_SCOPE_LABEL_KEYS[
                                String(call.approvalScope)
                              ] || APPROVAL_SCOPE_FALLBACK_LABEL_KEY,
                          })}
                        </TagPill>
                      ) : null}
                    </div>
                  </div>
                  <div className="pending-decision-options">
                    {allowed.map((item) => {
                      const active =
                        (decisions[callId] || defaultApprovalDecision()) ===
                        item;
                      const labelKey =
                        TOOL_APPROVAL_DECISION_LABEL_KEYS[item] ||
                        TOOL_APPROVAL_DECISION_LABEL_KEYS[
                          TOOL_APPROVAL_DECISION.ALLOW_ONCE
                        ];
                      return (
                        <button
                          key={item}
                          type="button"
                          className={`pending-decision-option ${
                            active ? 'is-active' : ''
                          } ${item === TOOL_APPROVAL_DECISION.DENY ? 'deny' : ''}`}
                          disabled={disabled || submittingApproval}
                          aria-pressed={active}
                          onClick={() =>
                            setDecisions((previous) => ({
                              ...previous,
                              [callId]: item,
                            }))
                          }
                        >
                          <span className="pending-decision-check">
                            {active ? <CheckOutlined /> : null}
                          </span>
                          <span>{intl.formatMessage({ id: labelKey })}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pending-actions">
            <Button
              type="primary"
              size="small"
              disabled={disabled}
              loading={submittingApproval}
              onClick={() => void resolveApproval()}
            >
              {intl.formatMessage({ id: 'chat.approvalSubmit' })}
            </Button>
          </div>
        </div>
      ) : null}
      {clarifyRuns.map((group) => (
        <ClarificationRunCard
          key={group.runId}
          sessionId={sessionId}
          runId={group.runId}
          clarifications={group.items}
          disabled={disabled}
          onResolved={invalidatePending}
        />
      ))}
    </div>
  );
}
