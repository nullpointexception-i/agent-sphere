import {
  CheckOutlined,
  CloseOutlined,
  SearchOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Input } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { workspaceApi } from '@/services/agentSphere/im';
import { resolvePage } from '@/services/agentSphere/types';
import { COLLAB_QUERY_KEYS } from '../constants';
import { contactDisplayName, type WorkspaceContact } from '../model';
import { CollabAvatar } from './CollabAvatar';
import { CollabState } from './CollabState';

const EMPTY_IDS: number[] = [];

interface ContactMultiPickerProps {
  value?: number[];
  onChange?: (value: number[]) => void;
  onSelectedRecordsChange?: (records: WorkspaceContact[]) => void;
  excludeUserId?: number;
  excludeUserIds?: number[];
}

export function ContactMultiPicker({
  value,
  onChange,
  onSelectedRecordsChange,
  excludeUserId,
  excludeUserIds,
}: ContactMultiPickerProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedMap, setSelectedMap] = useState<
    Record<number, WorkspaceContact>
  >({});
  const selectedIds = value ?? EMPTY_IDS;
  const pageSize = PAGINATION.COMPACT_PAGE_SIZE;

  const contactsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.contactPicker(
      tenantId,
      page,
      keyword,
      pageSize,
    ),
    queryFn: () =>
      workspaceApi.contacts({
        page,
        size: pageSize,
        keyword: keyword || undefined,
      }),
  });
  const pageData = resolvePage<WorkspaceContact>(contactsQuery.data);
  const records = pageData.records;

  useEffect(() => {
    setSelectedMap((previous) => {
      const keys = Object.keys(previous).map(Number);
      if (
        keys.length === selectedIds.length &&
        keys.every((key) => selectedIds.includes(key))
      ) {
        return previous;
      }
      const next: Record<number, WorkspaceContact> = {};
      for (const id of selectedIds) {
        if (previous[id]) next[id] = previous[id];
      }
      return next;
    });
  }, [selectedIds]);

  const selectedRecords = useMemo(
    () => selectedIds.map((id) => ({ id, record: selectedMap[id] })),
    [selectedIds, selectedMap],
  );

  useEffect(() => {
    onSelectedRecordsChange?.(
      selectedIds
        .map((id) => selectedMap[id])
        .filter((record): record is WorkspaceContact => Boolean(record)),
    );
  }, [onSelectedRecordsChange, selectedIds, selectedMap]);

  const updateSelection = (next: number[]) => {
    onChange?.(Array.from(new Set(next)));
  };

  const isExcluded = (id: number) =>
    (excludeUserId !== undefined && id === Number(excludeUserId)) ||
    Boolean(excludeUserIds?.includes(id));

  const toggleRecord = (record: WorkspaceContact) => {
    const id = Number(record.id);
    if (isExcluded(id)) return;
    const selected = selectedIds.includes(id);
    if (selected) {
      setSelectedMap((previous) => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
      updateSelection(selectedIds.filter((item) => Number(item) !== id));
    } else {
      setSelectedMap((previous) => ({ ...previous, [id]: record }));
      updateSelection([...selectedIds, id]);
    }
  };

  const removeSelected = (id: number) => {
    setSelectedMap((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    updateSelection(selectedIds.filter((item) => Number(item) !== id));
  };

  const applySearch = (next: string) => {
    setSearchInput(next);
    setKeyword(next.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  return (
    <div className="collab-picker">
      <div className="collab-picker-list-pane">
        <div className="collab-picker-search">
          <Input
            allowClear
            value={searchInput}
            prefix={<SearchOutlined />}
            placeholder={intl.formatMessage({ id: 'collab.searchMembers' })}
            onChange={(event) => {
              const next = event.target.value;
              setSearchInput(next);
              if (!next) {
                setKeyword('');
                setPage(PAGINATION.DEFAULT_PAGE);
              }
            }}
            onPressEnter={() => applySearch(searchInput)}
          />
        </div>
        <div className="collab-picker-list">
          {contactsQuery.isLoading ? (
            <CollabState kind="loading" compact />
          ) : contactsQuery.isError ? (
            <CollabState
              kind="error"
              compact
              onRetry={() => void contactsQuery.refetch()}
            />
          ) : records.length === 0 ? (
            <CollabState
              kind="empty"
              compact
              icon={<UserOutlined />}
              title={intl.formatMessage({
                id: keyword ? 'collab.noMatchingContacts' : 'collab.noContacts',
              })}
            />
          ) : (
            records.map((record) => {
              const id = Number(record.id);
              const selected = selectedIds.includes(id);
              const disabled = isExcluded(id);
              const name =
                contactDisplayName(record) ||
                intl.formatMessage({ id: 'collab.unnamedContact' });
              return (
                <button
                  key={record.id}
                  type="button"
                  disabled={disabled}
                  className={`collab-picker-row ${selected ? 'selected' : ''}`}
                  onClick={() => toggleRecord(record)}
                >
                  <span
                    className={`collab-picker-check ${selected ? 'checked' : ''}`}
                  >
                    {selected ? <CheckOutlined /> : null}
                  </span>
                  <CollabAvatar name={name} src={record.avatar} size="md" />
                  <span className="collab-picker-row-main">
                    <strong title={name}>{name}</strong>
                    {record.username ? <small>{record.username}</small> : null}
                  </span>
                </button>
              );
            })
          )}
        </div>
        {pageData.total > 0 ? (
          <div className="collab-picker-pager">
            <BackendPagination
              page={page}
              pageSize={pageSize}
              total={pageData.total}
              onChange={(next) => setPage(next)}
            />
          </div>
        ) : null}
      </div>

      <div className="collab-picker-selected-pane">
        <div className="collab-picker-selected-head">
          <span>
            {intl.formatMessage({ id: 'collab.selectedMembersTitle' })}
          </span>
          <span className="collab-picker-count">
            {intl.formatMessage(
              { id: 'collab.selectedMembers' },
              { count: selectedIds.length },
            )}
          </span>
        </div>
        <div className="collab-picker-selected-list">
          {selectedRecords.length === 0 ? (
            <div className="collab-picker-selected-empty">
              <UserAddOutlined />
              <span>
                {intl.formatMessage({ id: 'collab.selectedMembersEmpty' })}
              </span>
            </div>
          ) : (
            selectedRecords.map(({ id, record }) => {
              const name = record
                ? contactDisplayName(record) ||
                  intl.formatMessage({ id: 'collab.unnamedContact' })
                : `#${id}`;
              return (
                <div key={id} className="collab-picker-selected-row">
                  <CollabAvatar name={name} src={record?.avatar} size="sm" />
                  <span className="collab-picker-selected-name" title={name}>
                    {name}
                  </span>
                  <button
                    type="button"
                    className="collab-picker-remove"
                    title={intl.formatMessage({ id: 'collab.removeMember' })}
                    aria-label={intl.formatMessage({
                      id: 'collab.removeMember',
                    })}
                    onClick={() => removeSelected(id)}
                  >
                    <CloseOutlined />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
