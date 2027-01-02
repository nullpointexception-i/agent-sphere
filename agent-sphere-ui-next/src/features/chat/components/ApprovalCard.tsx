import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DownOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Popconfirm } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { SECURITY_LEVEL, TOOL_APPROVAL_DECISION } from '@/constants/status';
import {
  type ApprovalResultRow,
  approvalDecisionTone,
  buildApprovalResultRows,
  formatApprovalArguments,
} from '@/features/chat/approvalModel';
import { ToolIcon } from '@/features/chat/components/ToolIcon';
import {
  APPROVAL_SCOPE_FALLBACK_LABEL_KEY,
  APPROVAL_SCOPE_LABEL_KEYS,
  APPROVAL_STATE_FALLBACK_LABEL_KEY,
  APPROVAL_STATE_LABEL_KEYS,
  SECURITY_LEVEL_FALLBACK_LABEL_KEY,
  SECURITY_LEVEL_LABEL_KEYS,
  TOOL_APPROVAL_DECISION_LABEL_KEYS,
} from '@/features/chat/constants';
import {
  approvalDecisionOptions,
  localizedToolName,
} from '@/features/chat/model';
import { stateTone } from '@/features/chat/toolModel';
import { resolveToolVisualKey } from '@/features/chat/toolPresentation';
import { rowState, type TimelineRow } from '@/models/timeline';

export interface ApprovalDecisionInput {
  callId: string;
  decision: string;
}

interface ApprovalCardProps {
  row: TimelineRow;
  title: string;
  onResolve?: (decisions: ApprovalDecisionInput[]) => Promise<void> | void;
}

export function ApprovalCard(props: ApprovalCardProps) {
  const intl = useIntl();
  const content = props.row?.content || {};
  const state = rowState(props.row).toUpperCase();
  const tone = stateTone(state);
  const stateKey = APPROVAL_STATE_LABEL_KEYS[state];
  const stateText = stateKey
    ? intl.formatMessage({ id: stateKey })
    : state || intl.formatMessage({ id: APPROVAL_STATE_FALLBACK_LABEL_KEY });
  const rows = useMemo(() => buildApprovalResultRows(content), [content]);
  const pendingApproval = state === 'PENDING';
  const cancelledApproval = state === 'CANCELLED';
  const approvalId = String(content.approvalId || '');
  const source = String(content.source || '').toUpperCase();
  const pendingCalls = useMemo(
    () => rows.filter((item) => item.pending && !item.decision),
    [rows],
  );
  const interactive =
    pendingApproval && Boolean(props.onResolve) && pendingCalls.length > 0;
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [expandedCallIds, setExpandedCallIds] = useState<
    Record<string, boolean>
  >({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setDecisions({});
    setSubmitting(false);
    setExpandedCallIds({});
  }, [approvalId, state]);

  const allSelected =
    pendingCalls.length > 0 &&
    pendingCalls.every((item) => Boolean(decisions[item.callId]));

  const submit = async (forced?: ApprovalDecisionInput[]) => {
    if (!props.onResolve || submitting) return;
    const payload =
      forced ??
      pendingCalls
        .map((item) => ({
          callId: item.callId,
          decision: decisions[item.callId],
        }))
        .filter((item) => Boolean(item.decision));
    if (!payload.length) return;
    if (!forced && payload.length !== pendingCalls.length) return;
    setSubmitting(true);
    try {
      await props.onResolve(payload);
    } catch {
      // The parent reports the localized error and keeps the card actionable.
    } finally {
      setSubmitting(false);
    }
  };

  const renderRow = (row: ApprovalResultRow) => {
    const name = localizedToolName(intl.locale, row.toolFields) || row.callId;
    const pending = row.pending && !row.decision;
    const resultTone = row.decision
      ? approvalDecisionTone(row.decision)
      : pending
        ? 'amber'
        : 'default';
    const labelId = row.decision
      ? TOOL_APPROVAL_DECISION_LABEL_KEYS[row.decision] ||
        TOOL_APPROVAL_DECISION_LABEL_KEYS[TOOL_APPROVAL_DECISION.ALLOW_ONCE]
      : pending
        ? 'chat.approvalResult.pending'
        : cancelledApproval
          ? 'chat.approvalResult.cancelled'
          : 'chat.approvalResult.unhandled';
    const icon =
      resultTone === 'red' ? (
        <CloseCircleOutlined />
      ) : resultTone === 'green' ? (
        <CheckCircleOutlined />
      ) : (
        <ClockCircleOutlined />
      );
    const argumentsText = formatApprovalArguments(row.arguments);
    const expanded = Boolean(expandedCallIds[row.callId]);
    const options =
      interactive && pending ? approvalDecisionOptions(row.approvalScope) : [];
    const securityKey =
      SECURITY_LEVEL_LABEL_KEYS[String(row.securityLevel || '')] ||
      (row.securityLevel === SECURITY_LEVEL.L2
        ? SECURITY_LEVEL_LABEL_KEYS[SECURITY_LEVEL.L2]
        : undefined);
    return (
      <div className={`approval-result-row ${resultTone}`} key={row.callId}>
        <div className="approval-result-main">
          <div className="approval-result-tool">
            <ToolIcon visual={resolveToolVisualKey({ ...row.toolFields })} />
            <span className="approval-result-name">{name}</span>
            {row.action ? (
              <span className="approval-result-action">{row.action}</span>
            ) : null}
            {row.approvalScope ? (
              <TagPill tone="blue">
                {intl.formatMessage({
                  id:
                    APPROVAL_SCOPE_LABEL_KEYS[String(row.approvalScope)] ||
                    APPROVAL_SCOPE_FALLBACK_LABEL_KEY,
                })}
              </TagPill>
            ) : null}
            {row.securityLevel ? (
              <TagPill
                tone={
                  row.securityLevel === SECURITY_LEVEL.L2
                    ? 'amber'
                    : row.securityLevel === SECURITY_LEVEL.L3
                      ? 'red'
                      : 'default'
                }
              >
                {intl.formatMessage({
                  id: securityKey || SECURITY_LEVEL_FALLBACK_LABEL_KEY,
                })}
              </TagPill>
            ) : null}
          </div>
          {argumentsText ? (
            <div className="approval-arguments-block">
              <button
                type="button"
                className="approval-arguments-toggle"
                aria-expanded={expanded}
                onClick={() =>
                  setExpandedCallIds((previous) => ({
                    ...previous,
                    [row.callId]: !expanded,
                  }))
                }
              >
                {expanded ? <DownOutlined /> : <RightOutlined />}
                <span>
                  {intl.formatMessage({ id: 'chat.approvalArguments' })}
                </span>
              </button>
              {expanded ? (
                <pre className="approval-arguments">{argumentsText}</pre>
              ) : null}
            </div>
          ) : null}
          {options.length ? (
            <div className="approval-decision-options">
              {options.map((option) => {
                const active = decisions[row.callId] === option;
                return (
                  <button
                    key={option}
                    type="button"
                    className={`pending-decision-option ${
                      active ? 'is-active' : ''
                    } ${option === TOOL_APPROVAL_DECISION.DENY ? 'deny' : ''}`}
                    disabled={submitting}
                    aria-pressed={active}
                    onClick={() =>
                      setDecisions((previous) => ({
                        ...previous,
                        [row.callId]: option,
                      }))
                    }
                  >
                    {intl.formatMessage({
                      id:
                        TOOL_APPROVAL_DECISION_LABEL_KEYS[option] ||
                        TOOL_APPROVAL_DECISION_LABEL_KEYS[
                          TOOL_APPROVAL_DECISION.ALLOW_ONCE
                        ],
                    })}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <span className={`approval-result-pill ${resultTone}`}>
          {icon}
          <span>{intl.formatMessage({ id: labelId })}</span>
        </span>
      </div>
    );
  };

  return (
    <div className={`tool-card approval-card ${tone}`}>
      <div className="tool-card-head">
        <span className="tool-card-icon">
          <SafetyCertificateOutlined />
        </span>
        <strong>{props.title}</strong>
        {stateText ? (
          <span className={`timeline-state-pill ${tone}`}>{stateText}</span>
        ) : null}
        {source === 'DESKTOP' ? (
          <TagPill tone="blue">
            {intl.formatMessage({ id: 'chat.approvalSourceDesktop' })}
          </TagPill>
        ) : source === 'CLOUD' ? (
          <TagPill tone="default">
            {intl.formatMessage({ id: 'chat.approvalSourceCloud' })}
          </TagPill>
        ) : null}
      </div>
      {rows.length ? (
        <div className="approval-result-list">{rows.map(renderRow)}</div>
      ) : (
        <div className="approval-result-empty">
          {intl.formatMessage({
            id: pendingApproval
              ? 'chat.approvalResult.pending'
              : cancelledApproval
                ? 'chat.approvalResult.cancelled'
                : 'chat.approvalResult.unhandled',
          })}
        </div>
      )}
      {interactive ? (
        <div className="approval-actions">
          <Popconfirm
            title={intl.formatMessage({ id: 'chat.approvalDenyAllConfirm' })}
            disabled={submitting}
            onConfirm={() =>
              submit(
                pendingCalls.map((item) => ({
                  callId: item.callId,
                  decision: TOOL_APPROVAL_DECISION.DENY,
                })),
              )
            }
          >
            <Button size="small" danger disabled={submitting}>
              {intl.formatMessage({ id: 'chat.approvalDenyAll' })}
            </Button>
          </Popconfirm>
          <Button
            size="small"
            type="primary"
            loading={submitting}
            disabled={!allSelected || submitting}
            onClick={() => void submit()}
          >
            {intl.formatMessage({ id: 'chat.approvalSubmit' })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
