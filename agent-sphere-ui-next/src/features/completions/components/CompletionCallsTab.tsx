import { useIntl } from '@umijs/max';
import { Button, Modal, Space, type TableProps } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { formatDateTime } from '@/features/tenant-admin/tenantAdmin.models';
import type { CompletionsCallVO } from '@/services/agentSphere/completions';
import { formatTokens } from '@/utils/format';
import { parseCallUsage } from '../completionsModel';
import { COMPLETIONS_CALLS_PAGE_SIZE } from '../constants';

interface CompletionCallsTabProps {
  calls: CompletionsCallVO[];
  total: number;
  page: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}

export function CompletionCallsTab({
  calls,
  total,
  page,
  loading,
  onPageChange,
}: CompletionCallsTabProps) {
  const intl = useIntl();
  const [detail, setDetail] = useState<CompletionsCallVO | null>(null);

  const columns: TableProps<CompletionsCallVO>['columns'] = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.id' }),
      dataIndex: 'id',
      width: 70,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.calls.model' }),
      dataIndex: 'model',
      width: 150,
      render: (value?: string | null) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.calls.caller' }),
      dataIndex: 'caller',
      width: 130,
      render: (value?: string | null) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.calls.usage' }),
      dataIndex: 'usage',
      width: 150,
      render: (value?: string | null) => {
        const parsed = parseCallUsage(value);
        if (parsed) return formatTokens(parsed.totalTokens);
        return value || '-';
      },
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.calls.output' }),
      dataIndex: 'output',
      ellipsis: true,
      render: (value?: string | null) => value || '-',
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
      width: 100,
      render: (_: unknown, record) => (
        <Button size="small" type="link" onClick={() => setDetail(record)}>
          {intl.formatMessage({ id: 'tenantAdmin.action.viewDetail' })}
        </Button>
      ),
    },
  ];

  const parsedUsage = parseCallUsage(detail?.usage);

  return (
    <>
      <DataTable<CompletionsCallVO>
        rowKey="id"
        loading={loading}
        dataSource={calls}
        columns={columns}
        locale={{
          emptyText: intl.formatMessage({
            id: 'tenantAdmin.completions.callsEmpty',
          }),
        }}
      />
      <BackendPagination
        page={page}
        pageSize={COMPLETIONS_CALLS_PAGE_SIZE}
        total={total}
        onChange={onPageChange}
      />
      <Modal
        open={Boolean(detail)}
        title={intl.formatMessage({
          id: 'tenantAdmin.completions.callDetailTitle',
        })}
        footer={null}
        onCancel={() => setDetail(null)}
        width={820}
        destroyOnHidden
      >
        <div className="completions-detail-modal-body">
          <Space wrap size="large" className="completions-call-meta">
            <span>
              {intl.formatMessage({ id: 'tenantAdmin.completions.id' })}:{' '}
              {detail?.id ?? '-'}
            </span>
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.calls.model',
              })}
              : {detail?.model || '-'}
            </span>
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.calls.caller',
              })}
              : {detail?.caller || '-'}
            </span>
            <span>
              {intl.formatMessage({ id: 'tenantAdmin.completions.createdAt' })}:{' '}
              {formatDateTime(detail?.createdAt)}
            </span>
          </Space>
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.calls.usage',
              })}
            </span>
            {parsedUsage ? (
              <div className="completions-token-grid">
                <span>
                  {intl.formatMessage({
                    id: 'tenantAdmin.completions.promptTokens',
                  })}
                  : <strong>{formatTokens(parsedUsage.promptTokens)}</strong>
                </span>
                <span>
                  {intl.formatMessage({
                    id: 'tenantAdmin.completions.completionTokens',
                  })}
                  :{' '}
                  <strong>{formatTokens(parsedUsage.completionTokens)}</strong>
                </span>
                <span>
                  {intl.formatMessage({
                    id: 'tenantAdmin.completions.totalTokens',
                  })}
                  : <strong>{formatTokens(parsedUsage.totalTokens)}</strong>
                </span>
                {parsedUsage.cacheHitTokens > 0 ? (
                  <span>
                    {intl.formatMessage({
                      id: 'tenantAdmin.completions.cacheTokens',
                    })}
                    :{' '}
                    <strong>
                      {formatTokens(parsedUsage.cacheHitTokens)} /{' '}
                      {formatTokens(parsedUsage.cacheMissTokens)}
                    </strong>
                  </span>
                ) : null}
              </div>
            ) : (
              <pre>{detail?.usage || '-'}</pre>
            )}
          </div>
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.calls.input',
              })}
            </span>
            <pre>{detail?.input || '-'}</pre>
          </div>
          <div className="completions-detail-row">
            <span>
              {intl.formatMessage({
                id: 'tenantAdmin.completions.calls.output',
              })}
            </span>
            <pre>{detail?.output || '-'}</pre>
          </div>
        </div>
      </Modal>
    </>
  );
}
