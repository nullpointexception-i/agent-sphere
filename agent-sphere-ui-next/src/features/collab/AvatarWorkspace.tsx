import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { Button, Spin } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { ROUTES } from '@/constants/routes';
import { useTenantId } from '@/hooks/useTenantId';
import { dictApi } from '@/services/agentSphere/dict';
import {
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import { AvatarDetailDrawer } from './components/AvatarDetailDrawer';
import { CollabAvatar } from './components/CollabAvatar';
import { LocalTaskModal } from './components/LocalTaskModal';
import {
  AGENT_STATUS_LABEL_KEYS,
  AGENT_TYPE_LABEL_KEYS,
  COLLAB_QUERY_KEYS,
  SUPER_AGENT_STATUS,
  SUPER_AGENT_TYPE,
} from './constants';
import type { SuperAgentSummary } from './model';

export interface AvatarDetailTabProps {
  agentId: number;
  onClose?: () => void;
  onTitleChange?: (title: string) => void;
}

interface AvatarDetailTabPropsInternal extends AvatarDetailTabProps {
  variant?: 'docked' | 'floating';
}

export function AvatarDetailTab({
  agentId,
  onClose,
  onTitleChange,
  variant = 'docked',
}: AvatarDetailTabPropsInternal) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [overrideAgent, setOverrideAgent] = useState<SuperAgentRecord | null>(
    null,
  );
  const [taskAgent, setTaskAgent] = useState<SuperAgentSummary | null>(null);
  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;

  useEffect(() => {
    setOverrideAgent(null);
  }, [agentId]);

  const agentQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.avatarDetail(tenantId, agentId),
    queryFn: () => superAgentApi.detail(agentId),
    enabled: Boolean(agentId),
  });
  const positionsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.positions(tenantId),
    queryFn: () => dictApi.listActive(),
  });
  const positions = positionsQuery.data ?? [];
  const agent = (overrideAgent ?? agentQuery.data ?? null) as SuperAgentRecord | null;

  useEffect(() => {
    if (agent?.name) onTitleChangeRef.current?.(agent.name);
  }, [agent?.name]);

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.superAgents(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.avatarDetail(tenantId, agentId),
    });
  };

  if (agentQuery.isLoading && !agent) {
    return (
      <div className={`collab-avatar-detail-view ${variant}`}>
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className={`collab-avatar-detail-view ${variant}`}>
        <div className="empty-block">
          {intl.formatMessage({ id: 'collab.avatarNotFound' })}
        </div>
      </div>
    );
  }

  return (
    <div className={`collab-avatar-detail-view ${variant}`}>
      <AvatarDetailDrawer
        variant="inline"
        open
        agent={agent}
        positions={positions}
        onClose={() => onClose?.()}
        onChanged={refresh}
        onUpdated={(updated) => {
          setOverrideAgent(updated);
          refresh();
        }}
        onOpenChat={(conversationId) =>
          history.push(ROUTES.COLLAB_DETAIL(conversationId))
        }
        onStartTraining={(target) =>
          history.push(ROUTES.AVATAR_TRAINING(Number(target.id)))
        }
        onOpenTasks={(target) =>
          setTaskAgent(target as unknown as SuperAgentSummary)
        }
        onOpenActivity={(target) =>
          history.push(ROUTES.AVATAR_ACTIVITY(Number(target.id)))
        }
      />
      <LocalTaskModal
        open={Boolean(taskAgent)}
        agentId={taskAgent?.id}
        agentName={taskAgent?.name}
        onClose={() => setTaskAgent(null)}
      />
    </div>
  );
}

export function AvatarWorkspaceSidePanel({ agentId }: { agentId?: number }) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const agentQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.avatarDetail(tenantId, agentId),
    queryFn: () => superAgentApi.detail(agentId as number),
    enabled: Boolean(agentId),
  });
  const agent = agentQuery.data as SuperAgentRecord | undefined;

  if (!agentId) {
    return (
      <div className="collab-detail-side">
        <div className="collab-detail-side-empty">
          {intl.formatMessage({ id: 'collab.selectAvatar' })}
        </div>
      </div>
    );
  }

  if (agentQuery.isLoading && !agent) {
    return (
      <div className="collab-detail-side">
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="collab-detail-side">
        <div className="collab-detail-side-empty">
          {intl.formatMessage({ id: 'collab.avatarNotFound' })}
        </div>
      </div>
    );
  }

  const positionLabel = agent.positionNameCn
    ? intl.locale === 'en-US'
      ? agent.positionNameEn || agent.positionNameCn
      : agent.positionNameCn
    : agent.positionCode || intl.formatMessage({ id: 'collab.positionUnset' });
  const isLocal = agent.agentType === SUPER_AGENT_TYPE.LOCAL;
  const archived = agent.status === SUPER_AGENT_STATUS.ARCHIVED;

  return (
    <div className="collab-detail-side">
      <div className="collab-detail-side-card">
        <div className="collab-detail-side-head">
          <CollabAvatar name={agent.name || ''} shape="square" size="lg" />
          <div className="collab-detail-side-title">
            <strong title={agent.name}>
              {agent.name || intl.formatMessage({ id: 'collab.untitledAvatar' })}
            </strong>
            <span>{positionLabel}</span>
          </div>
        </div>
        <div className="collab-detail-side-tags">
          <TagPill
            tone={
              agent.agentType === SUPER_AGENT_TYPE.LOCAL ? 'amber' : 'blue'
            }
          >
            {intl.formatMessage({
              id:
                AGENT_TYPE_LABEL_KEYS[agent.agentType || ''] ||
                'collab.agentType.unknown',
            })}
          </TagPill>
          <TagPill
            tone={
              agent.status === SUPER_AGENT_STATUS.ACTIVE
                ? 'green'
                : agent.status === SUPER_AGENT_STATUS.PAUSED
                  ? 'amber'
                  : 'default'
            }
          >
            {intl.formatMessage({
              id:
                AGENT_STATUS_LABEL_KEYS[agent.status || ''] ||
                'collab.agentStatus.unknown',
            })}
          </TagPill>
        </div>
        <p className="collab-detail-side-desc">
          {agent.description || intl.formatMessage({ id: 'collab.noDescription' })}
        </p>
        <div className="collab-detail-side-meta">
          <span>
            {intl.formatMessage({ id: 'collab.createdAtLabel' })}:{' '}
            {agent.createdAt
              ? dayjs(agent.createdAt).format('YYYY-MM-DD HH:mm')
              : '-'}
          </span>
        </div>
      </div>

      <div className="collab-detail-side-section">
        <div className="collab-detail-side-section-title">
          {intl.formatMessage({ id: 'collab.workspace.avatarInfo' })}
        </div>
        <div className="collab-detail-side-actions">
          {!isLocal ? (
            <Button
              block
              disabled={archived}
              onClick={() =>
                history.push(ROUTES.AVATAR_TRAINING(Number(agent.id)))
              }
            >
              {intl.formatMessage({ id: 'collab.training.mode' })}
            </Button>
          ) : null}
          <Button
            block
            onClick={() =>
              history.push(ROUTES.AVATAR_ACTIVITY(Number(agent.id)))
            }
          >
            {intl.formatMessage({ id: 'collab.activity.entry' })}
          </Button>
        </div>
        <div className="collab-detail-side-hint">
          {intl.formatMessage({ id: 'collab.workspace.avatarInfoHint' })}
        </div>
      </div>
    </div>
  );
}
