import {
  CloseCircleOutlined,
  DownOutlined,
  LoadingOutlined,
  SyncOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useEffect, useRef, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { CHAT_COMPACTION_PREVIEW_MAX_HEIGHT } from '@/features/chat/constants';
import { COMPACTION_STATE } from '@/models/chatStream';
import { rowState, type TimelineRow } from '@/models/timeline';

interface CompactionCardProps {
  row: TimelineRow;
  title: string;
  stateText: string;
}

export function CompactionCard(props: CompactionCardProps) {
  const intl = useIntl();
  const content = props.row?.content || {};
  const state = rowState(props.row).toUpperCase();
  const running = state === COMPACTION_STATE.RUNNING;
  const failed = state === COMPACTION_STATE.FAILED;
  const completed = state === COMPACTION_STATE.COMPLETED;
  const text = typeof content.text === 'string' ? content.text.trim() : '';
  const error =
    typeof content.errorMessage === 'string' ? content.errorMessage.trim() : '';
  const body = text || error;
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = bodyRef.current;
    if (!element) {
      setOverflowing(false);
      return;
    }
    setOverflowing(
      element.scrollHeight > CHAT_COMPACTION_PREVIEW_MAX_HEIGHT + 8,
    );
  }, [body, expanded]);

  const tone = failed ? 'red' : running ? 'blue' : completed ? 'green' : '';
  const cardTone = failed ? 'failed' : running ? 'running' : '';

  return (
    <section className={`compaction-card ${cardTone}`}>
      <header className="compaction-card-head">
        <span className="compaction-card-icon">
          {running ? (
            <LoadingOutlined spin />
          ) : failed ? (
            <CloseCircleOutlined />
          ) : (
            <SyncOutlined />
          )}
        </span>
        <strong className="compaction-card-title">{props.title}</strong>
        {props.stateText ? (
          <span className={`compaction-card-state ${tone}`}>
            {props.stateText}
          </span>
        ) : null}
      </header>
      {body ? (
        <div className="compaction-card-body">
          <div
            ref={bodyRef}
            className={`compaction-markdown ${expanded ? '' : 'is-collapsed'}`}
            style={
              expanded
                ? undefined
                : { maxHeight: CHAT_COMPACTION_PREVIEW_MAX_HEIGHT }
            }
          >
            <Markdown text={body} />
            {!expanded && overflowing ? (
              <span aria-hidden="true" className="compaction-fade" />
            ) : null}
          </div>
          {overflowing ? (
            <div className="compaction-card-foot">
              <button
                type="button"
                className="compaction-toggle"
                aria-expanded={expanded}
                onClick={() => setExpanded((open) => !open)}
              >
                {intl.formatMessage({
                  id: expanded
                    ? 'chat.compactionCollapse'
                    : 'chat.compactionExpand',
                })}
                {expanded ? <UpOutlined /> : <DownOutlined />}
              </button>
            </div>
          ) : null}
        </div>
      ) : running ? (
        <div className="compaction-card-body">
          <div className="compaction-hint">
            <LoadingOutlined spin />
            <span>{intl.formatMessage({ id: 'chat.compacting' })}</span>
          </div>
        </div>
      ) : failed ? (
        <div className="compaction-card-body">
          <div className="compaction-hint failed">
            <CloseCircleOutlined />
            <span>{intl.formatMessage({ id: 'chat.compactionFailed' })}</span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
