import { RobotOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { imApi, superAgentApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import {
  AVATAR_BUSY_ACTION,
  type AvatarBusyAction,
  COLLAB_QUERY_KEYS,
  SUPER_AGENT_ACTION,
} from '../constants';
import { agentActionForStatus, type SuperAgentSummary } from '../model';
import { AvatarCard } from './AvatarCard';
import { CollabState } from './CollabState';

interface BusyAction {
  id: number;
  action: AvatarBusyAction;
}

interface AvatarsTabProps {
  onOpenConversation: (id: number) => void;
}

export function AvatarsTab({ onOpenConversation }: AvatarsTabProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<BusyAction>();

  const avatarsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.superAgents,
    queryFn: () => superAgentApi.list(PAGINATION.SELECTOR_LIMIT),
  });

  const openChat = async (agent: SuperAgentSummary) => {
    const id = Number(agent.id);
    setBusy({ id, action: AVATAR_BUSY_ACTION.CHAT });
    try {
      const conversation = await imApi.createAgentDm(id);
      void queryClient.resetQueries({
        queryKey: COLLAB_QUERY_KEYS.conversations,
      });
      if (conversation?.id) onOpenConversation(Number(conversation.id));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.openChatFailed' }),
        ),
      );
    } finally {
      setBusy(undefined);
    }
  };

  const toggleStatus = async (agent: SuperAgentSummary) => {
    const id = Number(agent.id);
    const action = agentActionForStatus(agent.status);
    if (!action) return;
    setBusy({ id, action: AVATAR_BUSY_ACTION.STATUS });
    try {
      if (action === SUPER_AGENT_ACTION.PAUSE) {
        await superAgentApi.pause(id);
      } else {
        await superAgentApi.resume(id);
      }
      message.success(intl.formatMessage({ id: 'collab.statusUpdated' }));
      void queryClient.invalidateQueries({
        queryKey: COLLAB_QUERY_KEYS.superAgents,
      });
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.actionFailed' }),
        ),
      );
    } finally {
      setBusy(undefined);
    }
  };

  const rows: SuperAgentSummary[] = Array.isArray(avatarsQuery.data)
    ? avatarsQuery.data
    : [];
  const english = intl.locale === 'en-US';

  return (
    <div className="collab-view">
      <div className="collab-view-head">
        <div>
          <h2 className="collab-view-title">
            {intl.formatMessage({ id: 'collab.tabAvatars' })}
          </h2>
          <p className="collab-view-subtitle">
            {intl.formatMessage({ id: 'collab.avatarsSubtitle' })}
          </p>
        </div>
      </div>

      {avatarsQuery.isLoading ? (
        <CollabState kind="loading" />
      ) : avatarsQuery.isError ? (
        <CollabState kind="error" onRetry={() => void avatarsQuery.refetch()} />
      ) : rows.length === 0 ? (
        <CollabState
          kind="empty"
          icon={<RobotOutlined />}
          title={intl.formatMessage({ id: 'collab.noAvatars' })}
        />
      ) : (
        <div className="collab-avatar-grid">
          {rows.map((agent) => {
            const id = Number(agent.id);
            const busyAction = busy?.id === id ? busy.action : undefined;
            return (
              <AvatarCard
                key={agent.id}
                agent={agent}
                english={english}
                busyAction={busyAction}
                onChat={() => void openChat(agent)}
                onToggleStatus={() => void toggleStatus(agent)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
