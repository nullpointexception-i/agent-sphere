import { useIntl } from '@umijs/max';
import { useEffect, useRef, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { COLLAB_CARD_COLLAPSE_MAX_HEIGHT } from '../constants';

interface CollapsibleMarkdownProps {
  text: string;
  maxHeight?: number;
}

export function CollapsibleMarkdown({
  text,
  maxHeight = COLLAB_CARD_COLLAPSE_MAX_HEIGHT,
}: CollapsibleMarkdownProps) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = bodyRef.current;
    if (!element) {
      setOverflowing(false);
      return;
    }
    setOverflowing(element.scrollHeight > maxHeight + 8);
  }, [text, maxHeight, expanded]);

  return (
    <div className="collab-card-summary">
      <div
        ref={bodyRef}
        className={`collab-card-summary-body ${expanded ? '' : 'is-collapsed'}`}
        style={{
          maxHeight: expanded ? undefined : maxHeight,
        }}
      >
        <Markdown text={text} />
        {!expanded && overflowing ? (
          <div aria-hidden="true" className="collab-card-summary-fade" />
        ) : null}
      </div>
      {overflowing ? (
        <button
          type="button"
          className="collab-card-summary-toggle"
          onClick={() => setExpanded((previous) => !previous)}
        >
          {intl.formatMessage({
            id: expanded ? 'collab.card.collapse' : 'collab.card.expand',
          })}
        </button>
      ) : null}
    </div>
  );
}
