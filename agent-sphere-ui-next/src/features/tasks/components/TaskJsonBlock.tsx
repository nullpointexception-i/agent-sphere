import { CaretDownOutlined, CaretRightOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useState } from 'react';
import { JsonTreeView } from '@/components/ui/JsonTreeView';
import { parseTaskJson } from '../model';

export interface TaskJsonBlockProps {
  title: string;
  value?: unknown;
  emptyTextId?: string;
  defaultOpen?: boolean;
}

function hasJsonValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  return true;
}

export function TaskJsonBlock({
  title,
  value,
  emptyTextId = 'tasks.json.empty',
  defaultOpen = false,
}: TaskJsonBlockProps) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(defaultOpen);
  const present = hasJsonValue(value);
  const parsed = typeof value === 'string' ? parseTaskJson(value) : value;
  const structured = parsed !== null && typeof parsed === 'object';
  const primitiveText =
    typeof parsed === 'string' ? parsed : String(parsed ?? '');

  if (!present) {
    return (
      <div className="tasks-json-block">
        <div className="tasks-json-static">{title}</div>
        <div className="tasks-json-empty">
          {intl.formatMessage({ id: emptyTextId })}
        </div>
      </div>
    );
  }

  return (
    <div className="tasks-json-block">
      <button
        type="button"
        className="tasks-json-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((previous) => !previous)}
      >
        <span>{title}</span>
        <span aria-hidden="true">
          {expanded ? <CaretDownOutlined /> : <CaretRightOutlined />}
        </span>
      </button>
      {expanded ? (
        <div className="tasks-json-body">
          {structured ? (
            <JsonTreeView value={parsed} />
          ) : (
            <pre className="tasks-json-text">{primitiveText}</pre>
          )}
        </div>
      ) : null}
    </div>
  );
}
