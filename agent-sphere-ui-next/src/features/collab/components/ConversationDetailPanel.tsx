import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Spin } from 'antd';
import { TagPill } from '@/components/ui/TagPill';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import {
  COLLAB_QUERY_KEYS,
  IM_CONVERSATION_TYPE,
  IM_PARTICIPANT_ROLE,
  IM_SENDER_TYPE,
} from '../constants';
import {
  conversationTitle,
  type ImConversationSummary,
  type ImParticipant,
} from '../model';
import { CollabAvatar } from './CollabAvatar';

export interface ConversationDetailPanelProps {
  conversationId?: number;
}

function participantRoleLabelId(member: ImParticipant): string {
  if (member.role === IM_PARTICIPANT_ROLE.OWNER) return 'collab.roleOwner';
  if (member.role === IM_PARTICIPANT_ROLE.ADMIN) return 'collab.roleAdmin';
  if (member.participantType === IM_SENDER_TYPE.AGENT) {
    return 'collab.agentSender';
  }
  return 'collab.roleMember';
}

function participantAvatarSrc(member: ImParticipant): string | undefined {
  return member.avatar || undefined;
}

export function ConversationDetailPanel({
  conversationId,
}: ConversationDetailPanelProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const detailQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, conversationId),
    queryFn: () => imApi.conversation(conversationId as number),
    enabled: Boolean(conversationId),
  });
  const detail = detailQuery.data as ImConversationSummary | undefined;

  if (!conversationId) {
    return (
      <div className="collab-detail-side">
        <div className="collab-detail-side-empty">
          {intl.formatMessage({ id: 'collab.selectConversation' })}
        </div>
      </div>
    );
  }

  if (detailQuery.isLoading && !detail) {
    return (
      <div className="collab-detail-side">
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  const title =
    conversationTitle(detail) ||
    intl.formatMessage(
      { id: 'collab.untitledConversation' },
      { id: conversationId },
    );
  const isGroup = detail?.type === IM_CONVERSATION_TYPE.GROUP;
  const selfChat = detail?.selfConversation === true;
  const participants = detail?.participants ?? [];
  const meta = isGroup
    ? intl.formatMessage(
        { id: 'collab.groupConversationMeta' },
        {
          count:
            detail?.participantCount ?? detail?.participants?.length ?? 0,
        },
      )
    : selfChat
      ? intl.formatMessage({ id: 'collab.selfConversationMeta' })
      : intl.formatMessage({ id: 'collab.directChat' });

  return (
    <div className="collab-detail-side">
      <div className="collab-detail-side-card">
        <div className="collab-detail-side-head">
          <CollabAvatar
            name={title}
            src={detail?.avatar || undefined}
            shape={isGroup ? 'square' : 'circle'}
            size="md"
          />
          <div className="collab-detail-side-title">
            <strong title={title}>{title}</strong>
            <span>{meta}</span>
          </div>
        </div>
        <div className="collab-detail-side-tags">
          <TagPill tone={isGroup ? 'purple' : selfChat ? 'default' : 'blue'}>
            {isGroup
              ? intl.formatMessage({ id: 'collab.groupSettings' })
              : selfChat
                ? intl.formatMessage({ id: 'collab.selfTag' })
                : intl.formatMessage({ id: 'collab.directChat' })}
          </TagPill>
        </div>
        {detail?.purpose ? (
          <p className="collab-detail-side-desc">{detail.purpose}</p>
        ) : null}
      </div>

      <div className="collab-detail-side-section">
        <div className="collab-detail-side-section-title">
          {intl.formatMessage(
            { id: 'collab.membersLabel' },
            { count: participants.length },
          )}
        </div>
        {participants.length ? (
          <ul className="collab-detail-side-members">
            {participants.map((member) => {
              const name =
                member.displayName ||
                member.username ||
                (member.participantId != null
                  ? `#${member.participantId}`
                  : '-');
              return (
                <li
                  key={`${member.participantType}-${member.participantId}`}
                  className="collab-detail-side-member"
                >
                  <CollabAvatar
                    name={name}
                    src={participantAvatarSrc(member)}
                    shape={
                      member.participantType === IM_SENDER_TYPE.AGENT
                        ? 'square'
                        : 'circle'
                    }
                    size="sm"
                  />
                  <span className="collab-detail-side-member-name">{name}</span>
                  <span className="collab-detail-side-member-role">
                    {intl.formatMessage({
                      id: participantRoleLabelId(member),
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="collab-detail-side-empty">
            {intl.formatMessage({ id: 'collab.noMatchedMembers' })}
          </div>
        )}
      </div>
    </div>
  );
}
