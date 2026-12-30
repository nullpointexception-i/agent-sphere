import { useIntl } from '@umijs/max';
import type { ReactNode } from 'react';
import {
  type ToolLibraryFailedItem,
  type ToolLibraryGroupItem,
  type ToolLibraryLoadedItem,
  type ToolLibraryToolItem,
  type ToolLibraryView,
  TOOL_LIBRARY_ACTION,
} from '@/features/chat/toolLibraryModel';

const VISIBLE_ITEMS = 6;

const ACTION_LABEL_KEYS: Record<string, string> = {
  [TOOL_LIBRARY_ACTION.GROUPS]: 'chat.toolLibrary.action.groups',
  [TOOL_LIBRARY_ACTION.LIST]: 'chat.toolLibrary.action.list',
  [TOOL_LIBRARY_ACTION.SEARCH]: 'chat.toolLibrary.action.search',
  [TOOL_LIBRARY_ACTION.LOAD]: 'chat.toolLibrary.action.load',
  [TOOL_LIBRARY_ACTION.LOADED]: 'chat.toolLibrary.action.loaded',
  [TOOL_LIBRARY_ACTION.UNLOAD]: 'chat.toolLibrary.action.unload',
};

function visible<T>(items: T[]): { shown: T[]; hidden: number } {
  return {
    shown: items.slice(0, VISIBLE_ITEMS),
    hidden: Math.max(0, items.length - VISIBLE_ITEMS),
  };
}

function ToolTag({
  tone,
  children,
}: {
  tone: 'blue' | 'green' | 'amber' | 'gray' | 'red';
  children: ReactNode;
}) {
  return (
    <span className={`tool-library-pill ${tone}`}>{children}</span>
  );
}

function ToolRow({ item }: { item: ToolLibraryToolItem }) {
  const intl = useIntl();
  return (
    <div className="tool-library-item">
      <div className="tool-library-item-head">
        <strong>{item.displayName || item.name || item.toolId}</strong>
        {item.name && item.displayName && item.name !== item.displayName ? (
          <code className="tool-library-tool-name">{item.name}</code>
        ) : null}
        <div className="tool-library-item-tags">
          <ToolTag tone={item.loaded ? 'green' : 'gray'}>
            {intl.formatMessage({
              id: item.loaded
                ? 'chat.toolLibrary.loadedStatus'
                : 'chat.toolLibrary.deferredStatus',
            })}
          </ToolTag>
          {item.group ? <ToolTag tone="blue">{item.group}</ToolTag> : null}
          {item.access ? <ToolTag tone="gray">{item.access}</ToolTag> : null}
          {item.approvalRequired ? (
            <ToolTag tone="amber">
              {intl.formatMessage({ id: 'chat.toolLibrary.approvalRequired' })}
            </ToolTag>
          ) : null}
        </div>
      </div>
      {item.description ? (
        <div className="tool-library-item-desc">{item.description}</div>
      ) : null}
    </div>
  );
}

function GroupRow({ item }: { item: ToolLibraryGroupItem }) {
  const intl = useIntl();
  return (
    <div className="tool-library-group-row">
      <strong>{item.name || item.groupId}</strong>
      <span className="tool-library-group-count">
        {intl.formatMessage(
          { id: 'chat.toolLibrary.groupTools' },
          {
            loaded: item.loadedCount ?? 0,
            total: item.toolCount ?? 0,
          },
        )}
      </span>
    </div>
  );
}

function LoadedRow({ item }: { item: ToolLibraryLoadedItem }) {
  return (
    <div className="tool-library-loaded-row">
      <strong>{item.name}</strong>
      {item.toolName && item.toolName !== item.name ? (
        <code className="tool-library-tool-name">{item.toolName}</code>
      ) : null}
    </div>
  );
}

function FailedRow({ item }: { item: ToolLibraryFailedItem }) {
  return (
    <div className="tool-library-failed-row">
      <strong>{item.toolId || '—'}</strong>
      <span>{item.error}</span>
    </div>
  );
}

export function ToolLibraryDetails({ view }: { view: ToolLibraryView }) {
  const intl = useIntl();
  const actionKey = ACTION_LABEL_KEYS[view.action];
  const actionLabel = actionKey
    ? intl.formatMessage({ id: actionKey })
    : intl.formatMessage({ id: 'chat.toolLibrary.action.unknown' });
  const tools = visible(view.tools);
  const groups = visible(view.groups);
  const loaded = visible(view.loaded);
  const failed = visible(view.failed);

  return (
    <div className="tool-library-body">
      <div className="tool-library-summary">
        <span className="tool-library-action-pill">{actionLabel}</span>
        {view.query ? (
          <span className="tool-library-chip">
            {intl.formatMessage({ id: 'chat.toolLibrary.query' })}: {view.query}
          </span>
        ) : null}
        {view.group ? (
          <span className="tool-library-chip">
            {intl.formatMessage({ id: 'chat.toolLibrary.group' })}: {view.group}
          </span>
        ) : null}
        {view.total != null ? (
          <span className="tool-library-chip">
            {intl.formatMessage(
              { id: 'chat.toolLibrary.total' },
              { count: view.total },
            )}
          </span>
        ) : null}
        {view.action === TOOL_LIBRARY_ACTION.LOAD && view.requested != null ? (
          <span className="tool-library-chip">
            {intl.formatMessage(
              { id: 'chat.toolLibrary.requested' },
              { count: view.requested },
            )}
          </span>
        ) : null}
        {view.removed != null ? (
          <span className="tool-library-chip">
            {intl.formatMessage(
              { id: 'chat.toolLibrary.removed' },
              { count: view.removed },
            )}
          </span>
        ) : null}
        {view.activeToolCount != null ? (
          <span className="tool-library-chip">
            {intl.formatMessage(
              { id: 'chat.toolLibrary.activeCount' },
              { count: view.activeToolCount },
            )}
          </span>
        ) : null}
      </div>

      {view.error ? (
        <div className="tool-library-error">
          <strong>{view.error}</strong>
          {view.message ? <span>{view.message}</span> : null}
        </div>
      ) : view.message ? (
        <div className="tool-library-message">{view.message}</div>
      ) : null}

      {groups.shown.length ? (
        <div className="tool-library-list">
          {groups.shown.map((item) => (
            <GroupRow key={item.groupId || item.name} item={item} />
          ))}
          {groups.hidden ? (
            <div className="tool-library-more">
              {intl.formatMessage(
                { id: 'chat.toolLibrary.more' },
                { count: groups.hidden },
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {tools.shown.length ? (
        <div className="tool-library-list">
          {tools.shown.map((item) => (
            <ToolRow key={item.toolId || item.name} item={item} />
          ))}
          {tools.hidden ? (
            <div className="tool-library-more">
              {intl.formatMessage(
                { id: 'chat.toolLibrary.more' },
                { count: tools.hidden },
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {loaded.shown.length ? (
        <div className="tool-library-list">
          {loaded.shown.map((item) => (
            <LoadedRow key={item.toolId || item.name} item={item} />
          ))}
          {loaded.hidden ? (
            <div className="tool-library-more">
              {intl.formatMessage(
                { id: 'chat.toolLibrary.more' },
                { count: loaded.hidden },
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {view.alreadyLoaded.length ? (
        <div className="tool-library-already">
          {intl.formatMessage({
            id: 'chat.toolLibrary.alreadyLoaded',
          })}
          {view.alreadyLoaded.map((id) => (
            <code key={id} className="tool-library-tool-name">
              {id}
            </code>
          ))}
        </div>
      ) : null}

      {failed.shown.length ? (
        <div className="tool-library-list">
          {failed.shown.map((item) => (
            <FailedRow key={`${item.toolId}-${item.error}`} item={item} />
          ))}
          {failed.hidden ? (
            <div className="tool-library-more">
              {intl.formatMessage(
                { id: 'chat.toolLibrary.more' },
                { count: failed.hidden },
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {view.hint ? <div className="tool-library-hint">{view.hint}</div> : null}
    </div>
  );
}

export default ToolLibraryDetails;
