import {
  MessageOutlined,
  RobotOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { imApi, workspaceApi } from '@/services/agentSphere/im';
import { resolvePage } from '@/services/agentSphere/types';
import { toErrorMessage } from '@/services/http';
import { COLLAB_QUERY_KEYS, IM_CONVERSATION_TYPE } from '../constants';
import { contactDisplayName, type WorkspaceContact } from '../model';
import { CollabAvatar } from './CollabAvatar';
import { CollabState } from './CollabState';

interface ContactsTabProps {
  onOpenConversation: (id: number) => void;
  onOpenAvatars?: () => void;
}

export function ContactsTab({
  onOpenConversation,
  onOpenAvatars,
}: ContactsTabProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [busyId, setBusyId] = useState<number>();
  const pageSize = PAGINATION.COMPACT_PAGE_SIZE;

  const contactsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.contacts(page, keyword, pageSize),
    queryFn: () =>
      workspaceApi.contacts({
        page,
        size: pageSize,
        keyword: keyword || undefined,
      }),
  });
  const pageData = resolvePage<WorkspaceContact>(contactsQuery.data);
  const records = pageData.records;

  const openDm = async (contact: WorkspaceContact) => {
    setBusyId(Number(contact.id));
    try {
      const conversation = await imApi.createConversation({
        type: IM_CONVERSATION_TYPE.DM,
        participantUserIds: [Number(contact.id)],
      });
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
      setBusyId(undefined);
    }
  };

  const applySearch = (value: string) => {
    const next = value.trim();
    setSearchInput(value);
    setKeyword(next);
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  return (
    <div className="collab-view">
      <div className="collab-view-head">
        <div>
          <h2 className="collab-view-title">
            {intl.formatMessage({ id: 'collab.contacts' })}
          </h2>
          <p className="collab-view-subtitle">
            {intl.formatMessage({ id: 'collab.contactsSubtitle' })}
          </p>
        </div>
        {onOpenAvatars ? (
          <Button
            icon={<RobotOutlined />}
            onClick={onOpenAvatars}
            title={intl.formatMessage({
              id: 'collab.contactsAvatarShortcutHint',
            })}
          >
            {intl.formatMessage({ id: 'collab.tabAvatars' })}
          </Button>
        ) : null}
      </div>

      <div className="collab-view-toolbar">
        <Input.Search
          allowClear
          value={searchInput}
          placeholder={intl.formatMessage({ id: 'collab.searchContacts' })}
          onSearch={applySearch}
          onChange={(event) => {
            const value = event.target.value;
            setSearchInput(value);
            if (!value) {
              setKeyword('');
              setPage(PAGINATION.DEFAULT_PAGE);
            }
          }}
        />
      </div>

      {contactsQuery.isLoading ? (
        <CollabState kind="loading" />
      ) : contactsQuery.isError ? (
        <CollabState
          kind="error"
          onRetry={() => void contactsQuery.refetch()}
        />
      ) : records.length === 0 ? (
        <CollabState
          kind="empty"
          icon={<UserOutlined />}
          title={intl.formatMessage({
            id: keyword ? 'collab.noMatchingContacts' : 'collab.noContacts',
          })}
        />
      ) : (
        <>
          <div className="collab-contact-grid">
            {records.map((record) => {
              const name =
                contactDisplayName(record) ||
                intl.formatMessage({ id: 'collab.unnamedContact' });
              const id = Number(record.id);
              return (
                <div key={record.id} className="collab-contact-card">
                  <CollabAvatar name={name} src={record.avatar} size="lg" />
                  <div className="collab-contact-main">
                    <div className="collab-contact-name" title={name}>
                      {name}
                    </div>
                    {record.username && record.username !== name ? (
                      <div className="collab-contact-username">
                        {record.username}
                      </div>
                    ) : null}
                    {record.roles?.length ? (
                      <div className="collab-contact-roles">
                        {record.roles.map((role) => (
                          <TagPill key={role} tone="blue">
                            {role}
                          </TagPill>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <Button
                    size="small"
                    icon={<MessageOutlined />}
                    loading={busyId === id}
                    onClick={() => void openDm(record)}
                  >
                    {intl.formatMessage({ id: 'collab.message' })}
                  </Button>
                </div>
              );
            })}
          </div>
          {pageData.total > 0 ? (
            <div className="collab-view-pager">
              <BackendPagination
                page={page}
                pageSize={pageSize}
                total={pageData.total}
                onChange={(next) => setPage(next)}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
