import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Input, Modal } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { EntityNameCell } from '../components/EntityNameCell';
import {
  FILTER_INPUT_WIDTH,
  MODAL_WIDTH_MEDIUM,
  PLATFORM_ADMIN_QUERY_KEYS,
  PLATFORM_PAGE_SIZE,
  platformAdminQueryKey,
} from '../constants';
import type { AuditLogItem } from '../types';
import { formatDateTime, formatText } from '../utils';

interface AuditFilters {
  username: string;
  action: string;
  resourceType: string;
}

const EMPTY_FILTERS: AuditFilters = {
  username: '',
  action: '',
  resourceType: '',
};

export function AuditLogsSection() {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [draft, setDraft] = useState<AuditFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<AuditFilters>(EMPTY_FILTERS);
  const [detail, setDetail] = useState<AuditLogItem | null>(null);

  const auditQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.AUDIT_LOGS,
      page,
      applied,
    ),
    queryFn: () =>
      adminApi.auditLogs({
        page,
        size: PLATFORM_PAGE_SIZE,
        username: applied.username || undefined,
        action: applied.action || undefined,
        resourceType: applied.resourceType || undefined,
      }),
  });
  const logs = (auditQuery.data?.records || []) as AuditLogItem[];
  const total = auditQuery.data?.total || 0;
  const hasFilters = Boolean(
    applied.username || applied.action || applied.resourceType,
  );

  const applyFilters = () => {
    setPage(PAGINATION.DEFAULT_PAGE);
    setApplied({
      username: draft.username.trim(),
      action: draft.action.trim(),
      resourceType: draft.resourceType.trim(),
    });
  };

  const resetFilters = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  const updateDraft = (key: keyof AuditFilters, value: string) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  return (
    <>
      <div className="platform-admin-toolbar">
        <div className="platform-admin-filters">
          <Input
            size="small"
            allowClear
            style={{ width: FILTER_INPUT_WIDTH }}
            value={draft.username}
            placeholder={intl.formatMessage({
              id: 'platformAdmin.audit.filterUsernamePlaceholder',
            })}
            onChange={(event) => updateDraft('username', event.target.value)}
            onPressEnter={applyFilters}
          />
          <Input
            size="small"
            allowClear
            style={{ width: FILTER_INPUT_WIDTH }}
            value={draft.action}
            placeholder={intl.formatMessage({
              id: 'platformAdmin.audit.filterActionPlaceholder',
            })}
            onChange={(event) => updateDraft('action', event.target.value)}
            onPressEnter={applyFilters}
          />
          <Input
            size="small"
            allowClear
            style={{ width: FILTER_INPUT_WIDTH }}
            value={draft.resourceType}
            placeholder={intl.formatMessage({
              id: 'platformAdmin.audit.filterResourceTypePlaceholder',
            })}
            onChange={(event) =>
              updateDraft('resourceType', event.target.value)
            }
            onPressEnter={applyFilters}
          />
          <Button size="small" type="primary" onClick={applyFilters}>
            {intl.formatMessage({ id: 'common.search' })}
          </Button>
          {hasFilters ? (
            <Button size="small" onClick={resetFilters}>
              {intl.formatMessage({ id: 'platformAdmin.reset' })}
            </Button>
          ) : null}
        </div>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={auditQuery.isFetching}
          onClick={() => void auditQuery.refetch()}
        >
          {intl.formatMessage({ id: 'common.refresh' })}
        </Button>
      </div>

      <div className="color-card">
        <DataTable
          rowKey="id"
          loading={auditQuery.isLoading}
          dataSource={logs}
          locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({
                id: 'platformAdmin.audit.createdAt',
              }),
              dataIndex: 'createdAt',
              width: 170,
              render: (value?: string | null) => formatDateTime(value),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.audit.username' }),
              dataIndex: 'username',
              width: 130,
              render: (value?: string | null) => formatText(value),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.audit.action' }),
              dataIndex: 'action',
              width: 150,
              render: (value?: string | null) => value || '-',
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.audit.resourceType',
              }),
              dataIndex: 'resourceType',
              render: (_: unknown, record: AuditLogItem) => (
                <EntityNameCell
                  title={record.resourceType}
                  subtitle={record.resourceId}
                />
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'success',
              width: 110,
              render: (value?: boolean) => (
                <TagPill tone={value ? 'green' : 'red'}>
                  {intl.formatMessage({
                    id: value
                      ? 'platformAdmin.audit.success'
                      : 'platformAdmin.audit.failed',
                  })}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.audit.ipAddress',
              }),
              dataIndex: 'ipAddress',
              width: 130,
              render: (value?: string | null) => value || '-',
            },
            {
              title: intl.formatMessage({ id: 'common.actions' }),
              width: 100,
              render: (_: unknown, record: AuditLogItem) => (
                <div className="table-actions">
                  <Button size="small" onClick={() => setDetail(record)}>
                    {intl.formatMessage({ id: 'platformAdmin.detail' })}
                  </Button>
                </div>
              ),
            },
          ]}
        />
        <BackendPagination
          page={page}
          pageSize={PLATFORM_PAGE_SIZE}
          total={total}
          onChange={(next) => setPage(next)}
        />
      </div>

      <Modal
        open={Boolean(detail)}
        title={intl.formatMessage({ id: 'platformAdmin.audit.detailTitle' })}
        onCancel={() => setDetail(null)}
        width={MODAL_WIDTH_MEDIUM}
        destroyOnHidden
        footer={
          <Button onClick={() => setDetail(null)}>
            {intl.formatMessage({ id: 'common.close' })}
          </Button>
        }
      >
        {detail ? (
          <div className="color-card soft">
            <div className="obs-row">
              <span>{intl.formatMessage({ id: 'platformAdmin.id' })}</span>
              <strong>{formatText(detail.id)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.username' })}
              </span>
              <strong>{formatText(detail.username)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.userId' })}
              </span>
              <strong>{formatText(detail.userId)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.action' })}
              </span>
              <strong>{formatText(detail.action)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.resourceType' })}
              </span>
              <strong>{formatText(detail.resourceType)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.resourceId' })}
              </span>
              <strong>{formatText(detail.resourceId)}</strong>
            </div>
            <div className="obs-row">
              <span>{intl.formatMessage({ id: 'common.status' })}</span>
              <strong>
                <TagPill tone={detail.success ? 'green' : 'red'}>
                  {intl.formatMessage({
                    id: detail.success
                      ? 'platformAdmin.audit.success'
                      : 'platformAdmin.audit.failed',
                  })}
                </TagPill>
              </strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.ipAddress' })}
              </span>
              <strong>{formatText(detail.ipAddress)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.createdAt' })}
              </span>
              <strong>{formatDateTime(detail.createdAt)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.errorMessage' })}
              </span>
              <strong>{formatText(detail.errorMessage)}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'platformAdmin.audit.detail' })}
              </span>
            </div>
            <pre className="code-output">{detail.detail || '-'}</pre>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
