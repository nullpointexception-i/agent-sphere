import { useIntl } from '@umijs/max';
import { memo, useEffect, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import type { AgentStreamState } from '../agentStreamStore';
import {
  AGENT_STREAM_PHASE,
  AGENT_STREAM_PHASE_LABEL_KEYS,
} from '../constants';
import { CollabAvatar } from './CollabAvatar';

function statusLabel(
  intl: ReturnType<typeof useIntl>,
  state: AgentStreamState,
): string {
  if (state.phase === AGENT_STREAM_PHASE.FAILED && state.errorMessage) {
    return `${intl.formatMessage({ id: 'collab.stream.failed' })} · ${state.errorMessage}`;
  }
  if (state.phase === AGENT_STREAM_PHASE.TOOL) {
    const tool = state.displayName || state.toolName || '';
    return tool
      ? intl.formatMessage({ id: 'collab.stream.toolCalling' }, { tool })
      : intl.formatMessage({ id: 'collab.stream.waiting' });
  }
  const key = AGENT_STREAM_PHASE_LABEL_KEYS[state.phase];
  return key
    ? intl.formatMessage({ id: key })
    : intl.formatMessage({ id: 'collab.stream.waiting' });
}

export const AgentStreamBubble = memo(function AgentStreamBubble({
  state,
  agentName,
  agentAvatar,
}: {
  state: AgentStreamState;
  agentName?: string;
  agentAvatar?: string;
}) {
  const intl = useIntl();
  const [elapsed, setElapsed] = useState(0);
  const [thinkingSeconds, setThinkingSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (state.finalized) return undefined;
    const timer = window.setInterval(() => {
      setElapsed(
        Math.max(0, Math.round((Date.now() - state.startedAt) / 1000)),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.startedAt, state.finalized]);

  useEffect(() => {
    if (state.phase === AGENT_STREAM_PHASE.THINKING) return;
    setThinkingSeconds((previous) => {
      if (previous !== null) return previous;
      return Math.max(0, Math.round((Date.now() - state.startedAt) / 1000));
    });
  }, [state.phase, state.startedAt]);

  if (
    (state.phase === AGENT_STREAM_PHASE.DONE ||
      state.phase === AGENT_STREAM_PHASE.CANCELLED) &&
    !state.thinking &&
    !state.reply
  ) {
    return null;
  }

  const displayName =
    agentName || intl.formatMessage({ id: 'collab.stream.agentFallback' });
  const streaming = !state.finalized;
  const showPlaceholder =
    !state.reply &&
    state.phase !== AGENT_STREAM_PHASE.FAILED &&
    state.phase !== AGENT_STREAM_PHASE.CANCELLED &&
    state.phase !== AGENT_STREAM_PHASE.DONE;

  return (
    <div className="collab-stream-row">
      <CollabAvatar
        name={displayName}
        src={agentAvatar}
        shape="circle"
        size="sm"
      />
      <div className="collab-stream-main">
        <div className="collab-stream-meta">
          <strong>{displayName}</strong>
          <span>·</span>
          <span>{statusLabel(intl, state)}</span>
          {streaming && elapsed > 0 ? <span>· {elapsed}s</span> : null}
          {state.thinking ? (
            streaming ? (
              <span className="collab-stream-thinking">{state.thinking}</span>
            ) : (
              <span>
                {intl.formatMessage(
                  { id: 'collab.stream.thoughtFor' },
                  { seconds: thinkingSeconds ?? 0 },
                )}
              </span>
            )
          ) : null}
        </div>
        {state.reply ? (
          <div className="collab-stream-reply">
            <Markdown text={state.reply} />
          </div>
        ) : null}
        {showPlaceholder ? (
          <div className="collab-stream-placeholder">
            {statusLabel(intl, state)}
          </div>
        ) : null}
        {state.phase === AGENT_STREAM_PHASE.FAILED && state.errorMessage ? (
          <div className="collab-stream-error">{state.errorMessage}</div>
        ) : null}
      </div>
    </div>
  );
});
