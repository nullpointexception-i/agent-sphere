import {
  MessageOutlined,
  RobotOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Input, Spin } from 'antd';
import { type ReactNode, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import {
  imApi,
  type SuperAgentRecord,
  superAgentApi,
  workspaceApi,
} from '@/services/agentSphere/im';
import { resolvePage } from '@/services/agentSphere/types';
import { toErrorMessage } from '@/services/http';
import {
  AGENT_STATUS_LABEL_KEYS,
  AGENT_STATUS_TONES,
  COLLAB_QUERY_KEYS,
  IM_CONVERSATION_TYPE,
  SUPER_AGENT_STATUS,
} from '../constants';
import {
  contactDisplayName,
  conversationTitle,
  messageText,
  type WorkspaceContact,
} from '../model';
import { CollabAvatar } from './CollabAvatar';
import { CollabState } from './CollabState';

interface ContactsTabProps {
  narrow?: boolean;
  onOpenConversation: (id: number) => void;
}

type ContactCategory = 'agents' | 'groups' | 'users';

const CONTACT_CATEGORIES: ContactCategory[] = ['agents', 'groups', 'users'];

function ContactPanel({
  tone,
  icon,
  title,
  count,
  loading,
  error,
  onRetry,
  empty,
  footer,
  children,
}: {
  tone: 'agents' | 'groups' | 'users';
  icon: ReactNode;
  title: string;
  count: number;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  empty: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`collab-contact-panel tone-${tone}`}>
      <div className="collab-contact-panel-head">
        <div className="collab-contact-panel-title">
          <span className="collab-contact-panel-icon">{icon}</span>
          <span>{title}</span>
        </div>
        <span className="collab-contact-panel-count">{count}</span>
      </div>
      <div className="collab-contact-panel-body">
        {loading ? (
          <CollabState kind="loading" compact />
        ) : error ? (
          <CollabState kind="error" compact onRetry={onRetry} />
        ) : (
          empty || children
        )}
      </div>
      {footer ? (
        <div className="collab-contact-panel-foot">{footer}</div>
      ) : null}
    </section>
  );
}

export function ContactsTab({
  narrow = false,
  onOpenConversation,
}: ContactsTabProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [activeCategory, setActiveCategory] =
    useState<ContactCategory>('agents');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [busyKey, setBusyKey] = useState<string>();
  const pageSize = PAGINATION.COMPACT_PAGE_SIZE;

  const contactsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.contacts(tenantId, page, keyword, pageSize),
    queryFn: () =>
      workspaceApi.contacts({
        page,
        size: pageSize,
        keyword: keyword || undefined,
      }),
  });
  const agentsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.superAgents(tenantId),
    queryFn: () => superAgentApi.list(PAGINATION.SELECTOR_LIMIT),
  });
  const groupsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.contactGroups(tenantId),
    queryFn: () =>
      imApi.conversations({
        limit: PAGINATION.IM_CONVERSATION_LIMIT,
        type: IM_CONVERSATION_TYPE.GROUP,
      }),
  });

  const pageData = resolvePage<WorkspaceContact>(contactsQuery.data);
  const records = pageData.records;
  const normalizedKeyword = keyword.trim().toLowerCase();

  const agents = Array.isArray(agentsQuery.data)
    ? (agentsQuery.data as unknown as SuperAgentRecord[])
    : [];
  const filteredAgents = agents.filter((agent) => {
    if (!normalizedKeyword) return true;
    const text = [
      agent.name,
      agent.description,
      agent.positionNameCn,
      agent.positionNameEn,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return text.includes(normalizedKeyword);
  });

  const groupMap = new Map<number, any>();
  for (const item of [
    ...(groupsQuery.data?.pinned ?? []),
    ...(groupsQuery.data?.rows ?? []),
  ]) {
    if (item?.id == null) continue;
    if (item.type === IM_CONVERSATION_TYPE.DM) continue;
    groupMap.set(Number(item.id), item);
  }
  const groups = Array.from(groupMap.values());
  const filteredGroups = groups.filter((group) => {
    if (!normalizedKeyword) return true;
    const text = [
      conversationTitle(group),
      group.purpose,
      messageText(group.lastMessage),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return text.includes(normalizedKeyword);
  });

  const applySearch = (value: string) => {
    const next = value.trim();
    setSearchInput(value);
    setKeyword(next);
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  const openDm = async (contact: WorkspaceContact) => {
    const id = Number(contact.id);
    const key = `user-${id}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      const conversation = await imApi.createConversation({
        type: IM_CONVERSATION_TYPE.DM,
        participantUserIds: [id],
      });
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
      setBusyKey(undefined);
    }
  };

  const openAgentDm = async (agent: SuperAgentRecord) => {
    const id = Number(agent.id);
    const key = `agent-${id}`;
    if (busyKey === key) return;
    if (agent.status !== SUPER_AGENT_STATUS.ACTIVE) {
      message.warning(intl.formatMessage({ id: 'collab.chatPaused' }));
      return;
    }
    setBusyKey(key);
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
      setBusyKey(undefined);
    }
  };

  const agentPosition = (agent: SuperAgentRecord) =>
    intl.locale === 'en-US'
      ? agent.positionNameEn || agent.positionNameCn
      : agent.positionNameCn || agent.positionNameEn;

  const contactSubtitle = (record: WorkspaceContact) => {
    const roles = (record.roles ?? []).filter(Boolean).join(' / ');
    const username = record.username || '';
    if (roles && username && username !== contactDisplayName(record)) {
      return `${roles} · ${username}`;
    }
    return (
      roles || username || intl.formatMessage({ id: 'collab.noDescription' })
    );
  };

  const actionIcon = (key: string) => (
    <span className="collab-contact-row-action">
      {busyKey === key ? <Spin size="small" /> : <MessageOutlined />}
    </span>
  );

  const agentsEmpty = (
    <CollabState
      kind="empty"
      compact
      icon={<RobotOutlined />}
      title={intl.formatMessage({
        id: normalizedKeyword ? 'collab.noMatchingAvatars' : 'collab.noAvatars',
      })}
    />
  );
  const groupsEmpty = (
    <CollabState
      kind="empty"
      compact
      icon={<TeamOutlined />}
      title={intl.formatMessage({
        id: normalizedKeyword ? 'collab.noMatchingGroups' : 'collab.noGroups',
      })}
    />
  );
  const usersEmpty = (
    <CollabState
      kind="empty"
      compact
      icon={<UserOutlined />}
      title={intl.formatMessage({
        id: normalizedKeyword
          ? 'collab.noMatchingContacts'
          : 'collab.noContacts',
      })}
    />
  );

  const agentsPanel = (
    <ContactPanel
      tone="agents"
      icon={<RobotOutlined />}
      title={intl.formatMessage({ id: 'collab.contactsAgents' })}
      count={filteredAgents.length}
      loading={agentsQuery.isLoading}
      error={agentsQuery.isError}
      onRetry={() => void agentsQuery.refetch()}
      empty={filteredAgents.length === 0 ? agentsEmpty : null}
    >
      {filteredAgents.map((agent) => {
        const id = Number(agent.id);
        const key = `agent-${id}`;
        const name =
          agent.name || intl.formatMessage({ id: 'collab.untitledAvatar' });
        const status = agent.status || '';
        const position = agentPosition(agent);
        const subtitle =
          [position, agent.description].filter(Boolean).join(' · ') ||
          intl.formatMessage({ id: 'collab.noDescription' });
        return (
          <button
            key={agent.id}
            type="button"
            className={`collab-contact-row ${status !== SUPER_AGENT_STATUS.ACTIVE ? 'is-inactive' : ''}`}
            disabled={busyKey === key}
            onClick={() => void openAgentDm(agent)}
          >
            <CollabAvatar name={name} shape="square" size="md" />
            <span className="collab-contact-row-main">
              <span className="collab-contact-row-title">
                <span className="collab-contact-name">{name}</span>
                <TagPill tone={AGENT_STATUS_TONES[status] || 'default'}>
                  {intl.formatMessage({
                    id:
                      AGENT_STATUS_LABEL_KEYS[status] ||
                      'collab.agentStatus.unknown',
                  })}
                </TagPill>
              </span>
              <span className="collab-contact-row-sub">{subtitle}</span>
            </span>
            {actionIcon(key)}
          </button>
        );
      })}
    </ContactPanel>
  );

  const groupsPanel = (
    <ContactPanel
      tone="groups"
      icon={<TeamOutlined />}
      title={intl.formatMessage({ id: 'collab.contactsGroups' })}
      count={filteredGroups.length}
      loading={groupsQuery.isLoading}
      error={groupsQuery.isError}
      onRetry={() => void groupsQuery.refetch()}
      empty={filteredGroups.length === 0 ? groupsEmpty : null}
    >
      {filteredGroups.map((group) => {
        const id = Number(group.id);
        const name =
          conversationTitle(group) ||
          intl.formatMessage({ id: 'collab.untitledConversation' }, { id });
        const preview = messageText(group?.lastMessage);
        const memberCount = Number(
          group?.participantCount ?? group?.participants?.length ?? 0,
        );
        const subtitle =
          preview ||
          intl.formatMessage(
            { id: 'collab.groupConversationMeta' },
            { count: memberCount },
          );
        return (
          <button
            key={id}
            type="button"
            className="collab-contact-row"
            onClick={() => onOpenConversation(id)}
          >
            <CollabAvatar name={name} shape="square" size="md" />
            <span className="collab-contact-row-main">
              <span className="collab-contact-row-title">
                <span className="collab-contact-name">{name}</span>
              </span>
              <span className="collab-contact-row-sub">{subtitle}</span>
            </span>
            {actionIcon(`group-${id}`)}
          </button>
        );
      })}
    </ContactPanel>
  );

  const usersPanel = (
    <ContactPanel
      tone="users"
      icon={<UserOutlined />}
      title={intl.formatMessage({ id: 'collab.contactsUsers' })}
      count={pageData.total}
      loading={contactsQuery.isLoading}
      error={contactsQuery.isError}
      onRetry={() => void contactsQuery.refetch()}
      empty={records.length === 0 ? usersEmpty : null}
      footer={
        pageData.total > 0 ? (
          <BackendPagination
            page={page}
            pageSize={pageSize}
            total={pageData.total}
            onChange={(next) => setPage(next)}
          />
        ) : null
      }
    >
      {records.map((record) => {
        const id = Number(record.id);
        const key = `user-${id}`;
        const name =
          contactDisplayName(record) ||
          intl.formatMessage({ id: 'collab.unnamedContact' });
        return (
          <button
            key={record.id}
            type="button"
            className="collab-contact-row"
            disabled={busyKey === key}
            onClick={() => void openDm(record)}
          >
            <CollabAvatar name={name} src={record.avatar} size="md" />
            <span className="collab-contact-row-main">
              <span className="collab-contact-row-title">
                <span className="collab-contact-name">{name}</span>
              </span>
              <span className="collab-contact-row-sub">
                {contactSubtitle(record)}
              </span>
            </span>
            {actionIcon(key)}
          </button>
        );
      })}
    </ContactPanel>
  );

  const categoryCounts: Record<ContactCategory, number> = {
    agents: filteredAgents.length,
    groups: filteredGroups.length,
    users: pageData.total,
  };
  const categoryLabels: Record<ContactCategory, string> = {
    agents: intl.formatMessage({ id: 'collab.contactsAgents' }),
    groups: intl.formatMessage({ id: 'collab.contactsGroups' }),
    users: intl.formatMessage({ id: 'collab.contactsUsers' }),
  };
  const categoryIcons: Record<ContactCategory, ReactNode> = {
    agents: <RobotOutlined />,
    groups: <TeamOutlined />,
    users: <UserOutlined />,
  };
  const panelByCategory: Record<ContactCategory, ReactNode> = {
    agents: agentsPanel,
    groups: groupsPanel,
    users: usersPanel,
  };

  return (
    <div className="collab-view collab-contacts-view">
      <div className="collab-view-head">
        <div>
          <h2 className="collab-view-title">
            {intl.formatMessage({ id: 'collab.contacts' })}
          </h2>
          <p className="collab-view-subtitle">
            {intl.formatMessage({ id: 'collab.contactsSubtitle' })}
          </p>
        </div>
      </div>

      <div className="collab-view-toolbar collab-contacts-toolbar">
        <Input.Search
          allowClear
          value={searchInput}
          placeholder={intl.formatMessage({
            id: 'collab.searchContacts',
          })}
          onSearch={applySearch}
          onChange={(event) => {
            const value = event.target.value;
            setSearchInput(value);
            setKeyword(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
            if (!value) applySearch('');
          }}
        />
      </div>

      {narrow ? (
        <div
          className="collab-contact-category-tabs"
          role="tablist"
          aria-label={intl.formatMessage({
            id: 'collab.contactsCategoriesAria',
          })}
        >
          {CONTACT_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={activeCategory === category}
              className={`collab-contact-category-tab tone-${category} ${
                activeCategory === category ? 'active' : ''
              }`.trim()}
              onClick={() => setActiveCategory(category)}
            >
              {categoryIcons[category]}
              <span>{categoryLabels[category]}</span>
              <span className="collab-contact-category-count">
                {categoryCounts[category]}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <div
        className={`collab-contacts-grid ${
          narrow ? 'collab-contacts-grid-single' : ''
        }`.trim()}
      >
        {narrow ? (
          panelByCategory[activeCategory]
        ) : (
          <>
            {agentsPanel}
            {groupsPanel}
            {usersPanel}
          </>
        )}
      </div>
    </div>
  );
}
