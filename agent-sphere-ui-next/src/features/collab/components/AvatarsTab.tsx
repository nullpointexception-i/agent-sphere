import { PlusOutlined, RobotOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import { useTenantId } from '@/hooks/useTenantId';
import { dictApi } from '@/services/agentSphere/dict';
import {
  imApi,
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { isDesktop } from '@/utils/runtimeEnv';
import {
  AVATAR_BUSY_ACTION,
  type AvatarBusyAction,
  COLLAB_QUERY_KEYS,
  SUPER_AGENT_ACTION,
  SUPER_AGENT_TYPE,
} from '../constants';
import { agentActionForStatus, type SuperAgentSummary } from '../model';
import { AvatarCard } from './AvatarCard';
import { AvatarCreateModal } from './AvatarCreateModal';
import { AvatarDetailDrawer } from './AvatarDetailDrawer';
import { CollabState } from './CollabState';
import { LocalTaskModal } from './LocalTaskModal';

interface BusyAction {
  id: number;
  action: AvatarBusyAction;
}

interface AvatarsTabProps {
  onOpenConversation: (id: number) => void;
  onOpenAvatar?: (id: number) => void;
  initialAgentId?: number;
}

export function AvatarsTab({
  onOpenConversation,
  onOpenAvatar,
  initialAgentId,
}: AvatarsTabProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [busy, setBusy] = useState<BusyAction>();
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<SuperAgentRecord | null>(
    null,
  );
  const [taskAgent, setTaskAgent] = useState<SuperAgentSummary | null>(null);
  const bridge = getDesktopBridge();
  const desktop = isDesktop() || Boolean(bridge);

  const avatarsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.superAgents(tenantId),
    queryFn: () => superAgentApi.list(PAGINATION.SELECTOR_LIMIT),
  });
  const positionsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.positions(tenantId),
    queryFn: () => dictApi.listActive(),
  });
  const positions = positionsQuery.data ?? [];

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.superAgents(tenantId),
    });
  };

  const createAvatar = async (values: {
    name: string;
    positionCode: string;
    description?: string;
    agentType: string;
  }) => {
    setCreating(true);
    try {
      const created = await superAgentApi.create({
        name: values.name,
        description: values.description,
        positionCode: values.positionCode,
        ...(desktop && values.agentType === SUPER_AGENT_TYPE.LOCAL
          ? { agentType: SUPER_AGENT_TYPE.LOCAL }
          : {}),
      });
      message.success(intl.formatMessage({ id: 'collab.avatarCreated' }));
      setCreateOpen(false);
      refresh();
      if (created?.agentType === SUPER_AGENT_TYPE.LOCAL) {
        setSelectedAgent(created);
      }
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.avatarCreateFailed' }),
        ),
      );
    } finally {
      setCreating(false);
    }
  };

  const openChat = async (agent: SuperAgentSummary) => {
    const id = Number(agent.id);
    setBusy({ id, action: AVATAR_BUSY_ACTION.CHAT });
    try {
      const conversation = await imApi.createAgentDm(id);
      void queryClient.resetQueries({
        queryKey: COLLAB_QUERY_KEYS.conversations(tenantId),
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
      refresh();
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
    ? (avatarsQuery.data as unknown as SuperAgentSummary[])
    : [];
  const handledInitialAgentRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (
      initialAgentId == null ||
      handledInitialAgentRef.current === initialAgentId
    ) {
      return;
    }
    if (!Array.isArray(avatarsQuery.data)) return;
    const match = rows.find((item) => Number(item.id) === initialAgentId);
    handledInitialAgentRef.current = initialAgentId;
    if (match) {
      setSelectedAgent(match as SuperAgentRecord);
      return;
    }
    superAgentApi
      .detail(initialAgentId)
      .then(setSelectedAgent)
      .catch(() => undefined);
  }, [initialAgentId, avatarsQuery.data, rows]);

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
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateOpen(true)}
        >
          {intl.formatMessage({ id: 'collab.createAvatar' })}
        </Button>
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
                onOpen={() => {
                  if (onOpenAvatar) {
                    onOpenAvatar(id);
                    return;
                  }
                  setSelectedAgent(agent as SuperAgentRecord);
                }}
                onChat={() => void openChat(agent)}
                onToggleStatus={() => void toggleStatus(agent)}
                onTraining={() =>
                  history.push(ROUTES.AVATAR_TRAINING(Number(agent.id)))
                }
                onTasks={bridge ? () => setTaskAgent(agent) : undefined}
              />
            );
          })}
        </div>
      )}

      <AvatarCreateModal
        open={createOpen}
        creating={creating}
        positions={positions}
        desktop={desktop}
        onCancel={() => setCreateOpen(false)}
        onCreate={createAvatar}
      />

      {onOpenAvatar ? null : (
        <AvatarDetailDrawer
          open={Boolean(selectedAgent)}
          agent={selectedAgent}
          positions={positions}
          onClose={() => setSelectedAgent(null)}
          onChanged={refresh}
          onUpdated={(updated) => {
            setSelectedAgent(updated);
            refresh();
          }}
          onOpenChat={(id) => onOpenConversation(id)}
          onStartTraining={(agent) =>
            history.push(ROUTES.AVATAR_TRAINING(agent.id))
          }
          onOpenTasks={(agent) => setTaskAgent(agent as SuperAgentSummary)}
          onOpenActivity={(agent) =>
            history.push(ROUTES.AVATAR_ACTIVITY(Number(agent.id)))
          }
        />
      )}

      <LocalTaskModal
        open={Boolean(taskAgent)}
        agentId={taskAgent?.id}
        agentName={taskAgent?.name}
        onClose={() => setTaskAgent(null)}
      />
    </div>
  );
}
