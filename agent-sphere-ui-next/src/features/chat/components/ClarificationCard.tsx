import { CheckOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useMemo } from 'react';
import { TIMELINE_STATE_LABEL_KEYS } from '@/features/chat/constants';
import {
  parseClarificationOptions,
  parseClarificationResponse,
} from '@/features/chat/model';
import { stateTone } from '@/features/chat/toolModel';
import { rowState, type TimelineRow } from '@/models/timeline';

interface ClarificationCardProps {
  row: TimelineRow;
  title: string;
}

export function ClarificationCard(props: ClarificationCardProps) {
  const intl = useIntl();
  const content = props.row?.content || {};
  const state = rowState(props.row);
  const normalizedState = state.toUpperCase();
  const stateKey = TIMELINE_STATE_LABEL_KEYS[normalizedState];
  const stateText = stateKey ? intl.formatMessage({ id: stateKey }) : state;
  const tone = stateTone(normalizedState);
  const pending = normalizedState === 'PENDING';
  const cancelled = normalizedState === 'CANCELLED';
  const description =
    typeof content.description === 'string' ? content.description.trim() : '';
  const response = useMemo(
    () => parseClarificationResponse(content.response),
    [content.response],
  );
  const options = useMemo(
    () => parseClarificationOptions(content.options),
    [content.options],
  );
  const optionLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const option of options) map.set(option.value, option.label);
    return map;
  }, [options]);
  const selectedLabels = response.selected.map(
    (value) => optionLabels.get(value) || value,
  );
  const answerText = response.text.trim();
  const isCancelled = cancelled || response.dismissed;

  return (
    <div
      className={`tool-card clarification-card ${tone} ${
        pending ? 'is-active' : ''
      }`}
    >
      <div className="tool-card-head">
        <span className="tool-card-icon">
          <QuestionCircleOutlined />
        </span>
        <strong>{props.title}</strong>
        {stateText ? (
          <span className={`timeline-state-pill ${tone}`}>{stateText}</span>
        ) : null}
      </div>
      {description ? (
        <p className="clarification-description">{description}</p>
      ) : null}
      {pending ? (
        <p className="clarification-note">
          {intl.formatMessage({ id: 'chat.clarificationAnswerInPanel' })}
        </p>
      ) : (
        <div className="clarification-answer-list">
          {selectedLabels.length ? (
            <div className="clarification-answer-line">
              <span className="clarification-answer-label">
                {intl.formatMessage({ id: 'chat.clarificationYourAnswer' })}
              </span>
              <span className="clarification-answer-values">
                {selectedLabels.map((label) => (
                  <span className="clarification-answer-chip" key={label}>
                    <CheckOutlined />
                    {label}
                  </span>
                ))}
              </span>
            </div>
          ) : null}
          {answerText ? (
            <div className="clarification-answer-line">
              <span className="clarification-answer-label">
                {intl.formatMessage({
                  id: selectedLabels.length
                    ? 'chat.clarificationExtraAnswer'
                    : 'chat.clarificationYourAnswer',
                })}
              </span>
              <span className="clarification-answer-text">{answerText}</span>
            </div>
          ) : null}
          {isCancelled ? (
            <div className="clarification-note">
              {intl.formatMessage({ id: 'chat.clarificationCancelledHint' })}
            </div>
          ) : null}
          {!isCancelled && !selectedLabels.length && !answerText ? (
            <div className="clarification-note">{stateText}</div>
          ) : null}
        </div>
      )}
    </div>
  );
}
