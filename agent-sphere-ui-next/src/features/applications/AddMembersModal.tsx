import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Input, Modal, Select } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { workspaceApi } from '@/services/agentSphere/im';
import type { PageResult } from '@/services/agentSphere/types';
import { toErrorMessage } from '@/services/http';
import { ApplicationsErrorState } from './ErrorState';
import { DEFAULT_MEMBER_ROLE, memberRoleLabelKey } from './model';
import { applicationQueryKeys } from './queryKeys';
import type { ApplicationMemberCandidateVO } from './types';

interface AddMembersModalProps {
  open: boolean;
  appId: number;
  roles: string[];
  existingUserIds: number[];
  onClose: () => void;
  onAdded: () => void;
}

export function AddMembersModal({
  open,
  appId,
  roles,
  existingUserIds,
  onClose,
  onAdded,
}: AddMembersModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [role, setRole] = useState<string>(DEFAULT_MEMBER_ROLE);
  const [saving, setSaving] = useState(false);

  const contactsQuery = useQuery({
    queryKey: applicationQueryKeys.memberCandidates(tenantId, page, keyword),
    queryFn: async () =>
      (await workspaceApi.contacts({
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      })) as PageResult<ApplicationMemberCandidateVO>,
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setPage(PAGINATION.DEFAULT_PAGE);
    setSearchText('');
    setKeyword('');
    setSelectedIds([]);
    setRole(
      roles.includes(DEFAULT_MEMBER_ROLE)
        ? DEFAULT_MEMBER_ROLE
        : roles[0] || DEFAULT_MEMBER_ROLE,
    );
  }, [open, roles]);

  const records = (contactsQuery.data?.records ??
    []) as ApplicationMemberCandidateVO[];
  const existing = useMemo(() => new Set(existingUserIds), [existingUserIds]);
  const available = useMemo(
    () => records.filter((item) => !existing.has(item.id)),
    [existing, records],
  );

  const roleOptions = roles.map((code) => ({
    value: code,
    label: intl.formatMessage({ id: memberRoleLabelKey(code) }),
  }));

  const search = (value: string) => {
    setSearchText(value);
    setKeyword(value.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  const submit = async () => {
    if (!selectedIds.length) return;
    setSaving(true);
    let succeeded = 0;
    const failedIds: number[] = [];
    for (const userId of selectedIds) {
      try {
        await applicationApi.manageAddMember(appId, {
          userId,
          memberRole: role,
        });
        succeeded += 1;
      } catch {
        failedIds.push(userId);
      }
    }
    setSaving(false);
    if (succeeded > 0) {
      message.success(
        intl.formatMessage(
          { id: 'apps.memberAddedCount' },
          { count: succeeded },
        ),
      );
      onAdded();
    }
    if (failedIds.length > 0) {
      message.error(
        intl.formatMessage(
          { id: 'apps.memberAddFailedCount' },
          { count: failedIds.length },
        ),
      );
      setSelectedIds(failedIds);
    } else {
      onClose();
    }
  };

  const renderCandidates = () => {
    if (contactsQuery.isError && !records.length) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            contactsQuery.error,
            intl.formatMessage({ id: 'apps.memberCandidatesFailed' }),
          )}
          onRetry={() => void contactsQuery.refetch()}
        />
      );
    }
    return (
      <>
        <DataTable
          rowKey="id"
          loading={contactsQuery.isLoading}
          dataSource={available}
          scroll={{ y: 320 }}
          locale={{
            emptyText: intl.formatMessage({ id: 'apps.memberNoCandidates' }),
          }}
          rowSelection={{
            selectedRowKeys: selectedIds,
            onChange: (keys) => setSelectedIds(keys.map(Number)),
          }}
          columns={[
            {
              title: intl.formatMessage({ id: 'common.name' }),
              dataIndex: 'displayName',
              render: (
                value: string | undefined,
                record: ApplicationMemberCandidateVO,
              ) =>
                value ||
                record.englishName ||
                record.username ||
                `#${record.id}`,
            },
            {
              title: intl.formatMessage({ id: 'apps.memberUsername' }),
              dataIndex: 'username',
              width: 160,
              render: (value: string | undefined) => value || '-',
            },
            {
              title: intl.formatMessage({ id: 'apps.memberTenantRoles' }),
              dataIndex: 'roles',
              width: 180,
              render: (value: string[] | undefined) =>
                value?.length
                  ? value.map((item) => (
                      <TagPill key={item} tone="blue">
                        {item}
                      </TagPill>
                    ))
                  : '-',
            },
          ]}
        />
        <BackendPagination
          page={page}
          pageSize={PAGINATION.COMPACT_PAGE_SIZE}
          total={contactsQuery.data?.total ?? 0}
          onChange={(next) => setPage(next)}
        />
      </>
    );
  };

  return (
    <Modal
      className="app-add-members-modal c-end-form-modal"
      open={open}
      title={intl.formatMessage({ id: 'apps.memberAddTitle' })}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage(
        { id: 'apps.memberAddSelected' },
        { count: selectedIds.length },
      )}
      cancelText={intl.formatMessage({ id: 'apps.cancel' })}
      okButtonProps={{ disabled: selectedIds.length === 0 }}
      width={720}
      destroyOnHidden
    >
      <div className="hint-banner">
        {intl.formatMessage({ id: 'apps.memberAddHint' })}
      </div>
      <div className="inline-actions" style={{ marginBottom: 12 }}>
        <Input.Search
          size="small"
          allowClear
          style={{ width: 280 }}
          value={searchText}
          placeholder={intl.formatMessage({
            id: 'apps.memberSearchPlaceholder',
          })}
          onChange={(event) => {
            const value = event.target.value;
            setSearchText(value);
            if (!value) search('');
          }}
          onSearch={search}
        />
        <span className="faint">
          {intl.formatMessage({ id: 'apps.memberRole' })}
        </span>
        <Select
          size="small"
          style={{ width: 150 }}
          value={role}
          options={roleOptions}
          onChange={setRole}
        />
      </div>
      {renderCandidates()}
    </Modal>
  );
}
