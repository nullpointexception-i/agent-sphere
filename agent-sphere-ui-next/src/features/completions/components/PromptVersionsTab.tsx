import { PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal, Space, type TableProps } from 'antd';
import { useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { formatDateTime } from '@/features/tenant-admin/tenantAdmin.models';
import {
  type CompletionsPromptVO,
  type CompletionsVO,
  completionApi,
} from '@/services/agentSphere/completions';
import { toErrorMessage } from '@/services/http';
import { promptVersionLabel } from '../completionsModel';
import { PromptFormModal } from './PromptFormModal';

interface PromptVersionsTabProps {
  completion: CompletionsVO | null;
  prompts: CompletionsPromptVO[];
  loading: boolean;
  canUpdate: boolean;
  onRefresh: () => void;
}

export function PromptVersionsTab({
  completion,
  prompts,
  loading,
  canUpdate,
  onRefresh,
}: PromptVersionsTabProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const [promptOpen, setPromptOpen] = useState(false);
  const [detail, setDetail] = useState<CompletionsPromptVO | null>(null);
  const [activatingId, setActivatingId] = useState<number | null>(null);

  const activate = (promptId: number) => {
    if (!completion) return;
    modal.confirm({
      title: intl.formatMessage({
        id: 'tenantAdmin.completions.activatePromptConfirm',
      }),
      onOk: async () => {
        setActivatingId(promptId);
        try {
          await completionApi.activatePrompt(completion.id, promptId);
          message.success(
            intl.formatMessage({
              id: 'tenantAdmin.completions.promptActivated',
            }),
          );
          onRefresh();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
            ),
          );
        } finally {
          setActivatingId(null);
        }
      },
    });
  };

  const columns: TableProps<CompletionsPromptVO>['columns'] = [
    {
      title: intl.formatMessage({
        id: 'tenantAdmin.completions.promptVersion',
      }),
      key: 'version',
      width: 90,
      render: (_: unknown, record) => promptVersionLabel(record.version),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.promptSystem' }),
      dataIndex: 'promptSystem',
      ellipsis: true,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.promptUser' }),
      dataIndex: 'promptUser',
      ellipsis: true,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.createdAt' }),
      dataIndex: 'createdAt',
      width: 160,
      render: (value?: string | null) => formatDateTime(value),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.actions' }),
      key: 'actions',
      width: 170,
      render: (_: unknown, record) => (
        <Space size={4}>
          <Button size="small" type="link" onClick={() => setDetail(record)}>
            {intl.formatMessage({ id: 'tenantAdmin.action.viewDetail' })}
          </Button>
          {completion?.activePromptId === record.id ? (
            <TagPill tone="green">
              {intl.formatMessage({
                id: 'tenantAdmin.completions.activePrompt',
              })}
            </TagPill>
          ) : canUpdate ? (
            <Button
              size="small"
              type="link"
              loading={activatingId === record.id}
              onClick={() => activate(record.id)}
            >
              {intl.formatMessage({ id: 'tenantAdmin.completions.activate' })}
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="completions-tab-toolbar">
        {canUpdate ? (
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setPromptOpen(true)}
          >
            {intl.formatMessage({ id: 'tenantAdmin.completions.addPrompt' })}
          </Button>
        ) : null}
      </div>
      <DataTable<CompletionsPromptVO>
        rowKey="id"
        loading={loading}
        dataSource={prompts}
        columns={columns}
        locale={{
          emptyText: intl.formatMessage({
            id: 'tenantAdmin.completions.promptsEmpty',
          }),
        }}
      />
      <PromptFormModal
        open={promptOpen}
        completionId={completion?.id ?? null}
        onClose={() => setPromptOpen(false)}
        onSaved={() => {
          setPromptOpen(false);
          onRefresh();
        }}
      />
      <Modal
        open={Boolean(detail)}
        title={intl.formatMessage({
          id: 'tenantAdmin.completions.promptDetailTitle',
        })}
        footer={null}
        onCancel={() => setDetail(null)}
        width={760}
        destroyOnHidden
      >
        <div className="completions-detail-modal-body">
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.promptVersion',
              })}
            </span>
            <strong>{promptVersionLabel(detail?.version)}</strong>
          </div>
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.promptSystem',
              })}
            </span>
            <pre>{detail?.promptSystem || '-'}</pre>
          </div>
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({ id: 'tenantAdmin.completions.promptUser' })}
            </span>
            <pre>{detail?.promptUser || '-'}</pre>
          </div>
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({ id: 'tenantAdmin.completions.createdAt' })}
            </span>
            <strong>{formatDateTime(detail?.createdAt)}</strong>
          </div>
        </div>
      </Modal>
    </>
  );
}
