import {
  ExperimentOutlined,
  MessageOutlined,
  OrderedListOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import {
  AGENT_STATUS_LABEL_KEYS,
  AGENT_TYPE_LABEL_KEYS,
  AVATAR_BUSY_ACTION,
  type AvatarBusyAction,
  SUPER_AGENT_ACTION,
  SUPER_AGENT_STATUS,
  SUPER_AGENT_TYPE,
} from '../constants';
import {
  agentActionForStatus,
  agentPositionLabel,
  canChatWithAgent,
  type SuperAgentSummary,
} from '../model';
import { CollabAvatar } from './CollabAvatar';

interface AvatarCardProps {
  agent: SuperAgentSummary;
  english: boolean;
  busyAction?: AvatarBusyAction;
  onOpen: () => void;
  onChat: () => void;
  onToggleStatus: () => void;
  onTraining: () => void;
  onTasks?: () => void;
}

export function AvatarCard({
  agent,
  english,
  busyAction,
  onOpen,
  onChat,
  onToggleStatus,
  onTraining,
  onTasks,
}: AvatarCardProps) {
  const intl = useIntl();
  const name =
    agent.name ||
    agent.agentKey ||
    intl.formatMessage({ id: 'collab.untitledAvatar' });
  const agentType = agent.agentType || SUPER_AGENT_TYPE.CLOUD;
  const status = agent.status || SUPER_AGENT_STATUS.ARCHIVED;
  const position = agentPositionLabel(agent, english);
  const statusAction = agentActionForStatus(agent.status);
  const chatDisabled = !canChatWithAgent(agent.status);
  const description = agent.description || '';
  const typing = busyAction === AVATAR_BUSY_ACTION.CHAT;
  const statusBusy = busyAction === AVATAR_BUSY_ACTION.STATUS;
  const isLocal = agentType === SUPER_AGENT_TYPE.LOCAL;
  const archived = status === SUPER_AGENT_STATUS.ARCHIVED;
  const statusLabel = intl.formatMessage({
    id: AGENT_STATUS_LABEL_KEYS[status] || 'collab.agentStatus.unknown',
  });
  const statusActionLabel = statusAction
    ? intl.formatMessage({
        id:
          statusAction === SUPER_AGENT_ACTION.PAUSE
            ? 'collab.pause'
            : 'collab.resume',
      })
    : undefined;

  return (
    <article
      className="collab-avatar-card collab-avatar-card-clickable"
      onClick={onOpen}
    >
      <div className="collab-avatar-card-head">
        <CollabAvatar name={name} shape="square" size="lg" />
        <div className="collab-avatar-card-main">
          <div className="collab-avatar-card-name" title={name}>
            {name}
          </div>
          <div className="collab-avatar-card-tags">
            <span className="collab-avatar-type">
              {intl.formatMessage({
                id:
                  AGENT_TYPE_LABEL_KEYS[agentType] ||
                  'collab.agentType.unknown',
              })}
            </span>
            <span
              className="collab-avatar-status"
              data-status={status}
              title={statusLabel}
            >
              <span className="collab-avatar-status-dot" aria-hidden="true" />
              {statusLabel}
            </span>
            {position ? (
              <span className="collab-avatar-meta" title={position}>
                {position}
              </span>
            ) : null}
            {agent.publicVisible ? (
              <span className="collab-avatar-meta">
                {intl.formatMessage({ id: 'collab.publicVisible' })}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <p className={`collab-avatar-card-desc ${description ? '' : 'is-empty'}`}>
        {description || intl.formatMessage({ id: 'collab.noDescription' })}
      </p>
      <div
        className="collab-avatar-card-actions"
        onClick={(event) => event.stopPropagation()}
      >
        <Button
          type="primary"
          className="collab-avatar-chat-btn"
          icon={<MessageOutlined />}
          disabled={chatDisabled}
          title={
            chatDisabled
              ? intl.formatMessage({ id: 'collab.agentNotActive' })
              : undefined
          }
          loading={typing}
          onClick={onChat}
        >
          {intl.formatMessage({ id: 'collab.chatWithAgent' })}
        </Button>
        {statusAction ? (
          <Button
            type="text"
            className="collab-avatar-icon-btn"
            icon={
              statusAction === SUPER_AGENT_ACTION.PAUSE ? (
                <PauseCircleOutlined />
              ) : (
                <PlayCircleOutlined />
              )
            }
            loading={statusBusy}
            title={statusActionLabel}
            aria-label={statusActionLabel}
            onClick={onToggleStatus}
          />
        ) : null}
        {!isLocal ? (
          <Button
            type="text"
            className="collab-avatar-icon-btn"
            icon={<ExperimentOutlined />}
            disabled={archived}
            title={intl.formatMessage({ id: 'collab.training.entry' })}
            aria-label={intl.formatMessage({ id: 'collab.training.entry' })}
            onClick={onTraining}
          />
        ) : null}
        {isLocal && onTasks ? (
          <Button
            type="text"
            className="collab-avatar-icon-btn"
            icon={<OrderedListOutlined />}
            title={intl.formatMessage({ id: 'collab.tasks.open' })}
            aria-label={intl.formatMessage({ id: 'collab.tasks.open' })}
            onClick={onTasks}
          />
        ) : null}
      </div>
    </article>
  );
}
