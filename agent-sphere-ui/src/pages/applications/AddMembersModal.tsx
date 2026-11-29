import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { agentApi } from '@/services/agentSphere/api';
import {
  type ApplicationVO,
  applicationManageApi,
} from '@/services/agentSphere/application';

interface Props {
  open: boolean;
  app: ApplicationVO;
  roles: string[];
  existingUserIds: number[];
  onClose: () => void;
  onAdded: () => void;
}

interface Candidate {
  id: number;
  username?: string;
  displayName?: string;
  roles?: string[];
}

export function AddMembersModal({
  open,
  app,
  roles,
  existingUserIds,
  onClose,
  onAdded,
}: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [role, setRole] = useState('MEMBER');
  const [saving, setSaving] = useState(false);
  const t = (id: string) => intl.formatMessage({ id });

  const load = (keyword?: string) => {
    setLoading(true);
    agentApi.workspaceContacts
      .users({ page: 1, size: 200, keyword })
      .then((page) => setCandidates(page?.records || []))
      .catch(() => message.error(t('applications.member.candidatesFailed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!open) return;
    setSelected([]);
    setRole(roles.includes('MEMBER') ? 'MEMBER' : (roles[0] ?? 'MEMBER'));
    load();
  }, [open, roles.join('|')]);

  const roleOptions = useMemo(
    () =>
      roles.map((code) => ({
        value: code,
        label: t(`applications.member.role.${code}`),
      })),
    [roles],
  );

  const existing = useMemo(() => new Set(existingUserIds), [existingUserIds]);
  const available = useMemo(
    () => candidates.filter((candidate) => !existing.has(candidate.id)),
    [candidates, existing],
  );

  const submit = async () => {
    if (!selected.length) return;
    setSaving(true);
    let succeeded = 0;
    let failed = 0;
    for (const userId of selected) {
      try {
        await applicationManageApi.addMember(app.id, userId, role);
        succeeded += 1;
      } catch {
        failed += 1;
      }
    }
    setSaving(false);
    if (succeeded) {
      message.success(
        t('applications.member.addedCount').replace(
          '{count}',
          String(succeeded),
        ),
      );
    }
    if (failed) {
      message.error(
        t('applications.member.addFailedCount').replace(
          '{count}',
          String(failed),
        ),
      );
    }
    onAdded();
    onClose();
  };

  return (
    <Modal
      open={open}
      title={t('applications.member.addTitle')}
      width={640}
      onCancel={onClose}
      destroyOnHidden
      footer={
        <Space>
          <Select
            value={role}
            options={roleOptions}
            onChange={setRole}
            style={{ width: 150 }}
          />
          <Button onClick={onClose}>{t('applications.cancel')}</Button>
          <Button
            type="primary"
            loading={saving}
            disabled={selected.length === 0}
            onClick={() => void submit()}
          >
            {t('applications.member.addSelected').replace(
              '{count}',
              String(selected.length),
            )}
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
        {t('applications.member.addHint')}
      </Typography.Paragraph>
      <Space style={{ marginBottom: 12, width: '100%' }}>
        <Input.Search
          allowClear
          placeholder={t('applications.member.searchPlaceholder')}
          onSearch={(value) => load(value.trim() || undefined)}
          style={{ width: 320 }}
        />
      </Space>
      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={available}
        pagination={false}
        scroll={{ y: 320 }}
        locale={{ emptyText: t('applications.member.noCandidates') }}
        rowSelection={{
          selectedRowKeys: selected,
          onChange: (keys) => setSelected(keys.map(Number)),
        }}
        columns={[
          {
            title: t('applications.member.name'),
            dataIndex: 'displayName',
            render: (value: string | undefined, row: Candidate) =>
              value || row.username || `#${row.id}`,
          },
          {
            title: t('applications.member.username'),
            dataIndex: 'username',
            width: 160,
            render: (value: string | undefined) => value || '-',
          },
          {
            title: t('applications.member.tenantRoles'),
            dataIndex: 'roles',
            width: 180,
            render: (value: string[] | undefined) =>
              (value ?? []).length
                ? value?.map((item) => <Tag key={item}>{item}</Tag>)
                : '-',
          },
        ]}
      />
    </Modal>
  );
}
