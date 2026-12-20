import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  SafetyCertificateOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useMemo } from 'react';
import { TOOL_APPROVAL_DECISION } from '@/constants/status';
import {
  approvalDecisionTone,
  buildApprovalResultRows,
} from '@/features/chat/approvalModel';
import {
  APPROVAL_STATE_FALLBACK_LABEL_KEY,
  APPROVAL_STATE_LABEL_KEYS,
  TOOL_APPROVAL_DECISION_LABEL_KEYS,
} from '@/features/chat/constants';
import { localizedToolName } from '@/features/chat/model';
import { stateTone } from '@/features/chat/toolModel';
import { rowState, type TimelineRow } from '@/models/timeline';

interface ApprovalCardProps {
  row: TimelineRow;
  title: string;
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
      </div>
      {rows.length ? (
        <div className="approval-result-list">
          {rows.map((row) => {
            const name =
              localizedToolName(intl.locale, row.toolFields) || row.callId;
            const resultTone = row.decision
              ? approvalDecisionTone(row.decision)
              : pendingApproval
                ? 'amber'
                : 'default';
            const labelId = row.decision
              ? TOOL_APPROVAL_DECISION_LABEL_KEYS[row.decision] ||
                TOOL_APPROVAL_DECISION_LABEL_KEYS[
                  TOOL_APPROVAL_DECISION.ALLOW_ONCE
                ]
              : pendingApproval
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
            return (
              <div
                className={`approval-result-row ${resultTone}`}
                key={row.callId}
              >
                <div className="approval-result-tool">
                  <ToolOutlined />
                  <span className="approval-result-name">{name}</span>
                  {row.action ? (
                    <span className="approval-result-action">{row.action}</span>
                  ) : null}
                </div>
                <span className={`approval-result-pill ${resultTone}`}>
                  {icon}
                  <span>{intl.formatMessage({ id: labelId })}</span>
                </span>
              </div>
            );
          })}
        </div>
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
    </div>
  );
}
