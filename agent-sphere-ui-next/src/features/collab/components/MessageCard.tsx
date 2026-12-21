import { useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Input } from 'antd';
import { useState } from 'react';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import {
  approvalDecisionOptions,
  cardStatusLabelId,
  cardStatusTone,
  decisionLabelId,
  isPendingApprovalCall,
  parseCardContent,
  parseClarificationAnswer,
  parseClarificationOptions,
  parseDecisions,
  parseToolCalls,
  toolCallArgsLabel,
  toolCallName,
} from '../cardModel';
import {
  COLLAB_CARD_CLARIFICATION_MODE,
  COLLAB_CARD_STATUS,
  COLLAB_CARD_TEXT_MAX_LENGTH,
  COLLAB_CARD_TYPE,
  COLLAB_QUERY_KEYS,
} from '../constants';
import type { ImMessage } from '../model';
import { CollapsibleMarkdown } from './CollapsibleMarkdown';

interface MessageCardProps {
  message: ImMessage;
  conversationId?: number;
}

export function MessageCard({ message, conversationId }: MessageCardProps) {
  const intl = useIntl();
  const { message: toast } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [freeText, setFreeText] = useState('');
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const card = parseCardContent(message);
  if (!card) return null;

  const isApproval = card.cardType === COLLAB_CARD_TYPE.ROUTER_APPROVAL;
  const isClarification =
    card.cardType === COLLAB_CARD_TYPE.ROUTER_CLARIFICATION;
  const isInputCard = isApproval || isClarification;
  const status = (card.status || '').toUpperCase();
  const pending = status === COLLAB_CARD_STATUS.PENDING;
  const canView = message.canView !== false;
  const canAnswer = message.canAnswer !== false;
  const statusLabel = intl.formatMessage({ id: cardStatusLabelId(status) });
  const statusTone = cardStatusTone(status);
  const toolCalls = parseToolCalls(card);
  const pendingCalls = toolCalls.filter(isPendingApprovalCall);
  const resolvedDecisions = parseDecisions(card);
  const resolvedAnswer = parseClarificationAnswer(card);
  const options = isClarification
    ? parseClarificationOptions(card.options)
    : [];
  const freeTextMode = options.length === 0;
  const multiple = Boolean(card.multiple);
  const disabled = busy || !canAnswer;
  const valid = freeTextMode
    ? freeText.trim().length > 0
    : multiple
      ? picked.length > 0
      : selectedOption !== null;

  const refreshMessages = async () => {
    if (!conversationId) return;
    await queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversationId),
    });
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, conversationId),
    });
  };

  const toggleMultipleOption = (index: number) => {
    if (disabled) return;
    setPicked((previous) =>
      previous.includes(index)
        ? previous.filter((value) => value !== index)
        : [...previous, index],
    );
  };

  const submitClarification = async () => {
    if (
      !valid ||
      disabled ||
      !card.inputId ||
      !conversationId ||
      !isClarification
    ) {
      return;
    }
    setBusy(true);
    try {
      const payload = freeTextMode
        ? {
            mode: COLLAB_CARD_CLARIFICATION_MODE.FREE_TEXT,
            text: freeText.trim(),
          }
        : multiple
          ? {
              mode: COLLAB_CARD_CLARIFICATION_MODE.MULTI_OPTION,
              selectedOptions: picked.map((index) => options[index].value),
            }
          : {
              mode: COLLAB_CARD_CLARIFICATION_MODE.SINGLE_OPTION,
              selectedOptions: [options[selectedOption as number].value],
            };
      await imApi.answerClarification(conversationId, card.inputId, payload);
      toast.success(intl.formatMessage({ id: 'collab.card.actionSubmitted' }));
      await refreshMessages();
    } catch (error) {
      toast.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.card.actionFailed' }),
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const submitApproval = async () => {
    if (!isApproval || !card.inputId || !conversationId || disabled) return;
    const list = pendingCalls
      .map((call) => ({
        callId: call.callId || '',
        decision: decisions[call.callId || ''],
      }))
      .filter((row) => Boolean(row.callId) && Boolean(row.decision));
    if (list.length !== pendingCalls.length || pendingCalls.length === 0) {
      return;
    }
    setBusy(true);
    try {
      await imApi.resolveSessionInputApproval(
        conversationId,
        card.inputId,
        list,
      );
      toast.success(intl.formatMessage({ id: 'collab.card.actionSubmitted' }));
      await refreshMessages();
    } catch (error) {
      toast.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.card.actionFailed' }),
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const renderToolCall = (
    call: (typeof toolCalls)[number],
    index: number,
    interactive: boolean,
  ) => {
    const callId = call.callId || `call-${index}`;
    const decision = interactive
      ? decisions[callId]
      : resolvedDecisions[call.callId || ''];
    const name = toolCallName(call);
    const action = call.action ? ` · ${call.action}` : '';
    const args = toolCallArgsLabel(call);
    const decisionOptions = interactive
      ? approvalDecisionOptions(call.approvalScope)
      : [];
    return (
      <div key={callId} className="collab-card-tool">
        <div className="collab-card-tool-name">
          {name}
          {action}
        </div>
        {args ? <div className="collab-card-tool-args">{args}</div> : null}
        {interactive ? (
          <div className="collab-card-decisions">
            {decisionOptions.map((option) => {
              const active = decision === option;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  className={`collab-card-decision ${active ? 'active' : ''} ${
                    option === 'DENY' ? 'deny' : ''
                  }`}
                  onClick={() => {
                    if (disabled) return;
                    setDecisions((previous) => ({
                      ...previous,
                      [callId]: option,
                    }));
                  }}
                >
                  {intl.formatMessage({ id: decisionLabelId(option) })}
                </button>
              );
            })}
          </div>
        ) : decision ? (
          <div className="collab-card-decision-taken">
            {intl.formatMessage(
              { id: 'collab.card.decisionChosen' },
              {
                decision: intl.formatMessage({
                  id: decisionLabelId(decision),
                }),
              },
            )}
          </div>
        ) : null}
      </div>
    );
  };

  const title =
    card.title ||
    (isInputCard
      ? intl.formatMessage({ id: 'collab.card.fallbackTitle' })
      : intl.formatMessage({ id: 'collab.card.taskFallback' }));

  if (isClarification && !canView) {
    return (
      <div className="collab-card-box">
        <div className="collab-card-head">
          <span className="collab-card-title">
            {intl.formatMessage({ id: 'collab.card.hiddenTitle' })}
          </span>
          <span className="collab-card-status is-pending">{statusLabel}</span>
        </div>
        <div className="collab-card-hint">
          {intl.formatMessage({ id: 'collab.card.hiddenHint' })}
        </div>
      </div>
    );
  }

  if (!isInputCard || !pending) {
    const answerText = resolvedAnswer
      ? [resolvedAnswer, card.respondedBy, card.respondedAt]
          .filter(Boolean)
          .join(' · ')
      : '';
    return (
      <div className="collab-card-box">
        <div className="collab-card-head">
          <span className="collab-card-title">{title}</span>
          <span className={`collab-card-status is-${statusTone}`}>
            {statusLabel}
          </span>
        </div>
        {card.description ? (
          <div className="collab-card-description">{card.description}</div>
        ) : null}
        {isApproval ? (
          toolCalls.length > 0 ? (
            toolCalls.map((call, index) => renderToolCall(call, index, false))
          ) : (
            <div className="collab-card-hint">
              {intl.formatMessage({ id: 'collab.card.toolCallsMissing' })}
            </div>
          )
        ) : null}
        {isClarification && answerText ? (
          <div className="collab-card-answer-taken">
            {intl.formatMessage(
              { id: 'collab.card.answerTaken' },
              { answer: answerText },
            )}
          </div>
        ) : null}
        {!isInputCard ? (
          card.summary ? (
            <CollapsibleMarkdown text={card.summary} />
          ) : (
            <div className="collab-card-hint">
              {intl.formatMessage({ id: 'collab.card.taskCreated' })}
            </div>
          )
        ) : null}
      </div>
    );
  }

  return (
    <div className="collab-card-box">
      <div className="collab-card-head">
        <span className="collab-card-title">{title}</span>
        <span className="collab-card-status is-pending">{statusLabel}</span>
      </div>
      {card.description ? (
        <div className="collab-card-description">{card.description}</div>
      ) : null}
      {isApproval && !canAnswer ? (
        <div className="collab-card-denied">
          {intl.formatMessage({ id: 'collab.card.ownerOnly' })}
        </div>
      ) : null}
      {isClarification ? (
        <>
          {freeTextMode ? (
            <Input.TextArea
              className="collab-card-input"
              value={freeText}
              rows={2}
              maxLength={COLLAB_CARD_TEXT_MAX_LENGTH}
              disabled={disabled}
              placeholder={intl.formatMessage({
                id: 'collab.card.inputPlaceholder',
              })}
              onChange={(event) => setFreeText(event.target.value)}
            />
          ) : (
            <div className="collab-card-options">
              {options.map((option, index) => {
                const active = multiple
                  ? picked.includes(index)
                  : selectedOption === index;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={disabled}
                    className={`collab-card-option ${active ? 'active' : ''}`}
                    onClick={() => {
                      if (disabled) return;
                      if (multiple) {
                        toggleMultipleOption(index);
                      } else {
                        setSelectedOption(index);
                      }
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
          {!canAnswer ? (
            <div className="collab-card-hint">
              {message.deniedReason ||
                intl.formatMessage({ id: 'collab.card.noPermissionHint' })}
            </div>
          ) : (
            <button
              type="button"
              disabled={!valid || disabled}
              className="collab-card-submit"
              onClick={() => void submitClarification()}
            >
              {busy
                ? intl.formatMessage({ id: 'collab.card.submitting' })
                : intl.formatMessage({ id: 'collab.card.submitAnswer' })}
            </button>
          )}
        </>
      ) : null}
      {isApproval ? (
        pendingCalls.length > 0 ? (
          <>
            {pendingCalls.map((call, index) =>
              renderToolCall(call, index, true),
            )}
            <button
              type="button"
              disabled={
                disabled ||
                pendingCalls.some((call) => !decisions[call.callId || ''])
              }
              className="collab-card-submit"
              onClick={() => void submitApproval()}
            >
              {busy
                ? intl.formatMessage({ id: 'collab.card.submitting' })
                : intl.formatMessage({ id: 'collab.card.submitDecisions' })}
            </button>
          </>
        ) : (
          <div className="collab-card-hint">
            {intl.formatMessage({ id: 'collab.card.toolCallsMissing' })}
          </div>
        )
      ) : null}
    </div>
  );
}
