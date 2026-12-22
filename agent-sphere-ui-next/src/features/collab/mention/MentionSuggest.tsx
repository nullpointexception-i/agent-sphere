import { useIntl } from '@umijs/max';
import { useEffect, useRef } from 'react';
import { CollabAvatar } from '../components/CollabAvatar';
import type { MentionRow } from './mentionModel';
import type { MentionPosition } from './useMentionSuggest';

interface Props {
  open: boolean;
  items: MentionRow[];
  activeIndex: number;
  position: MentionPosition | null;
  onHover: (index: number) => void;
  onSelect: (candidate: MentionRow['candidate']) => void;
}

/**
 * Caret-anchored `@` suggestion list.
 *
 * Members are top-level rows; their avatars are nested underneath, so it is
 * always clear who a digital avatar belongs to. Positioned as a fixed layer so
 * it is not clipped by the scrollable message column.
 */
export function MentionSuggest({
  open,
  items,
  activeIndex,
  position,
  onHover,
  onSelect,
}: Props) {
  const intl = useIntl();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const active = listRef.current?.querySelector<HTMLElement>(
      `[data-mention-index="${activeIndex}"]`,
    );
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open || !position) {
    return null;
  }

  return (
    <div
      data-mention-popup="true"
      ref={listRef}
      role="listbox"
      className={`collab-mention-popup ${
        position.placement === 'above' ? 'is-above' : ''
      }`}
      style={{ left: position.left, top: position.top }}
    >
      {items.map((row, index) => {
        const candidate = row.candidate;
        const active = index === activeIndex;
        return (
          <button
            key={row.key}
            type="button"
            data-mention-index={index}
            role="option"
            aria-selected={active}
            className={`collab-mention-row ${
              active ? 'is-active' : ''
            } ${row.depth > 0 ? 'is-nested' : ''}`}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => onHover(index)}
            onClick={() => onSelect(candidate)}
          >
            {row.depth > 0 ? (
              <span aria-hidden="true" className="collab-mention-branch">
                └
              </span>
            ) : null}
            <CollabAvatar
              name={candidate.name}
              src={candidate.avatar}
              shape={candidate.type === 'AGENT' ? 'square' : 'circle'}
              size="sm"
            />
            <span className="collab-mention-name" title={candidate.name}>
              {candidate.name}
            </span>
            <span className="collab-mention-kind">
              {intl.formatMessage({
                id:
                  candidate.type === 'AGENT'
                    ? 'collab.mentionCandidateAgent'
                    : candidate.isSelf
                      ? 'collab.mentionCandidateSelf'
                      : 'collab.mentionCandidateUser',
              })}
            </span>
          </button>
        );
      })}
    </div>
  );
}
