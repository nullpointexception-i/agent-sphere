import {
  DownOutlined,
  RightOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useState } from 'react';
import type { TocItem } from '../wikiModel';

interface DocumentTocProps {
  items: TocItem[];
  onJump: (index: number) => void;
}

const MIN_HEADING_LEVEL = 1;
const MAX_HEADING_LEVEL = 6;

export function DocumentToc({ items, onJump }: DocumentTocProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(true);
  const toggleLabel = intl.formatMessage({
    id: open ? 'documents.toc.collapse' : 'documents.toc.expand',
  });
  return (
    <aside className="doc-toc">
      <button
        type="button"
        className="doc-toc-head"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={toggleLabel}
        title={toggleLabel}
      >
        <UnorderedListOutlined />
        <span>{intl.formatMessage({ id: 'documents.toc.title' })}</span>
        {open ? <DownOutlined /> : <RightOutlined />}
      </button>
      {open ? (
        items.length ? (
          <nav
            className="doc-toc-list"
            aria-label={intl.formatMessage({ id: 'documents.toc.title' })}
          >
            {items.map((item) => (
              <button
                key={`${item.index}-${item.text}`}
                type="button"
                className={`doc-toc-item doc-toc-level-${Math.min(
                  MAX_HEADING_LEVEL,
                  Math.max(MIN_HEADING_LEVEL, item.level),
                )}`}
                onClick={() => onJump(item.index)}
                title={item.text}
              >
                {item.text}
              </button>
            ))}
          </nav>
        ) : (
          <div className="doc-toc-empty">
            {intl.formatMessage({ id: 'documents.toc.empty' })}
          </div>
        )
      ) : null}
    </aside>
  );
}
