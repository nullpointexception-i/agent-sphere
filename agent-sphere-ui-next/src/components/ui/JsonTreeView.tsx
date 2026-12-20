import { CaretDownFilled, CaretRightFilled } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';

const JSON_TREE_ROOT_PATH = '$';
const JSON_TREE_INDENT_PX = 14;

function childPath(path: string, key: string): string {
  return `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`;
}

function tokenClass(value: unknown): string {
  if (typeof value === 'string') return 'run-detail-token-string';
  if (typeof value === 'number') return 'run-detail-token-number';
  return 'run-detail-token-literal';
}

function formatPrimitive(value: unknown): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

interface JsonTreeNodeProps {
  name?: string;
  value: unknown;
  path: string;
  depth: number;
  isLast: boolean;
  isArrayItem: boolean;
  expandedPaths: Set<string>;
  onToggle: (path: string) => void;
}

function JsonTreeNode(props: JsonTreeNodeProps) {
  const intl = useIntl();
  const indent = props.depth * JSON_TREE_INDENT_PX;
  const value = props.value;

  if (value === null || typeof value !== 'object') {
    return (
      <div className="json-tree-row" style={{ paddingLeft: indent }}>
        <span className="json-tree-spacer" />
        {props.name !== undefined ? (
          <>
            <span
              className={
                props.isArrayItem ? 'json-tree-index' : 'run-detail-token-key'
              }
            >
              {props.isArrayItem ? props.name : JSON.stringify(props.name)}
            </span>
            <span className="json-tree-punct">: </span>
          </>
        ) : null}
        <span className={tokenClass(value)}>{formatPrimitive(value)}</span>
        {!props.isLast ? <span className="json-tree-punct">,</span> : null}
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries: Array<[string, unknown]> = isArray
    ? value.map((item: unknown, index: number): [string, unknown] => [
        String(index),
        item,
      ])
    : Object.entries(value as Record<string, unknown>);
  const expanded = props.expandedPaths.has(props.path);
  const toggleLabel = intl.formatMessage({
    id: expanded ? 'chat.runDetailCollapseNode' : 'chat.runDetailExpandNode',
  });
  const countLabel = intl.formatMessage(
    { id: 'chat.runDetailJsonItems' },
    { count: entries.length },
  );
  const openBrace = isArray ? '[' : '{';
  const closeBrace = isArray ? ']' : '}';

  return (
    <div className="json-tree-node">
      <div className="json-tree-row" style={{ paddingLeft: indent }}>
        <button
          type="button"
          className="json-tree-toggle"
          aria-expanded={expanded}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => props.onToggle(props.path)}
        >
          {expanded ? <CaretDownFilled /> : <CaretRightFilled />}
        </button>
        {props.name !== undefined ? (
          <>
            <span
              className={
                props.isArrayItem ? 'json-tree-index' : 'run-detail-token-key'
              }
            >
              {props.isArrayItem ? props.name : JSON.stringify(props.name)}
            </span>
            <span className="json-tree-punct">: </span>
          </>
        ) : null}
        <span className="json-tree-punct">{openBrace}</span>
        {expanded ? null : (
          <>
            <span className="json-tree-punct"> … {closeBrace}</span>
            <span className="json-tree-count">{countLabel}</span>
            {!props.isLast ? <span className="json-tree-punct">,</span> : null}
          </>
        )}
      </div>
      {expanded ? (
        <>
          {entries.length ? (
            <div className="json-tree-children">
              {entries.map(([entryKey, entryValue], index) => (
                <JsonTreeNode
                  key={childPath(props.path, entryKey)}
                  name={entryKey}
                  value={entryValue}
                  path={childPath(props.path, entryKey)}
                  depth={props.depth + 1}
                  isLast={index === entries.length - 1}
                  isArrayItem={isArray}
                  expandedPaths={props.expandedPaths}
                  onToggle={props.onToggle}
                />
              ))}
            </div>
          ) : null}
          <div className="json-tree-row" style={{ paddingLeft: indent }}>
            <span className="json-tree-spacer" />
            <span className="json-tree-punct">{closeBrace}</span>
            {!props.isLast ? <span className="json-tree-punct">,</span> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

interface JsonTreeViewProps {
  value: unknown;
}

export function JsonTreeView(props: JsonTreeViewProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(
    () => new Set([JSON_TREE_ROOT_PATH]),
  );

  useEffect(() => {
    setExpandedPaths(new Set([JSON_TREE_ROOT_PATH]));
  }, [props.value]);

  const handleToggle = (path: string) => {
    setExpandedPaths((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div className="json-tree-view">
      <JsonTreeNode
        value={props.value}
        path={JSON_TREE_ROOT_PATH}
        depth={0}
        isLast
        isArrayItem={false}
        expandedPaths={expandedPaths}
        onToggle={handleToggle}
      />
    </div>
  );
}
