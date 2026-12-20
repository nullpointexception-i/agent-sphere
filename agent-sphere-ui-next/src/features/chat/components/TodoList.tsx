import { CheckOutlined, LoadingOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import {
  TODO_ITEM_STATUS,
  TODO_ITEM_STATUS_LABEL_KEYS,
  TODO_PRIORITY,
} from '../constants';
import type { TodoView } from '../toolModel';

export function TodoList({ view }: { view: TodoView }) {
  const intl = useIntl();
  const percent =
    view.total > 0
      ? Math.min(100, Math.round((view.done / view.total) * 100))
      : 0;
  const allDone = view.total > 0 && view.done >= view.total;

  return (
    <div className="todo-card">
      <div className="todo-card-head">
        <span className="todo-card-title">
          {intl.formatMessage({ id: 'chat.todo.progressLabel' })}
        </span>
        <span className={`todo-progress-pill ${allDone ? 'is-done' : ''}`}>
          {intl.formatMessage(
            { id: 'chat.todo.progress' },
            { done: view.done, total: view.total },
          )}
        </span>
        {view.total > 0 ? (
          <span className="todo-progress-track" aria-hidden="true">
            <span
              className={`todo-progress-fill ${allDone ? 'is-done' : ''}`}
              style={{ width: `${percent}%` }}
            />
          </span>
        ) : null}
      </div>
      {view.items.length ? (
        <ul className="todo-list">
          {view.items.map((item) => {
            const status = item.status || TODO_ITEM_STATUS.PENDING;
            const statusLabel = intl.formatMessage({
              id:
                TODO_ITEM_STATUS_LABEL_KEYS[status] ||
                'chat.todo.statusPending',
            });
            return (
              <li
                key={`${item.content}-${status}-${item.priority ?? ''}-${item.skillId ?? ''}-${item.stepId ?? ''}`}
                className={`todo-item is-${status}`}
                title={statusLabel}
              >
                <span className="todo-check" aria-hidden="true">
                  {status === TODO_ITEM_STATUS.COMPLETED ? (
                    <CheckOutlined />
                  ) : status === TODO_ITEM_STATUS.IN_PROGRESS ? (
                    <LoadingOutlined spin />
                  ) : null}
                </span>
                <span className="todo-item-copy">
                  <span className="todo-item-text">
                    {item.content ||
                      intl.formatMessage({ id: 'chat.todo.untitled' })}
                  </span>
                  {item.priority === TODO_PRIORITY.HIGH ? (
                    <TagPill tone="red">
                      {intl.formatMessage({ id: 'chat.todo.highPriority' })}
                    </TagPill>
                  ) : null}
                  {item.skillId != null || item.stepId ? (
                    <TagPill tone="purple">
                      {item.skillId != null && item.stepId
                        ? intl.formatMessage(
                            { id: 'chat.todo.skillStep' },
                            { skillId: item.skillId, step: item.stepId },
                          )
                        : item.stepId
                          ? intl.formatMessage(
                              { id: 'chat.todo.step' },
                              { step: item.stepId },
                            )
                          : intl.formatMessage(
                              { id: 'chat.todo.skill' },
                              { skillId: item.skillId },
                            )}
                    </TagPill>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="todo-empty">
          {intl.formatMessage({ id: 'chat.todo.empty' })}
        </div>
      )}
    </div>
  );
}
