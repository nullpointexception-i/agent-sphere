import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Input, Modal, Select, type TableProps } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/api';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  AUDIT_ACTION_LABEL_KEYS,
  AUDIT_ACTION_OPTIONS,
  AUDIT_RESOURCE_TYPE_LABEL_KEYS,
  AUDIT_RESOURCE_TYPE_OPTIONS,
  TENANT_ADMIN_QUERY_KEYS,
} from '../tenantAdmin.constants';
import {
  type AuditLogRecord,
  EMPTY_VALUE,
  formatDateTime,
} from '../tenantAdmin.models';

export function AuditSection() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [username, setUsername] = useState('');
  const [action, setAction] = useState<string | undefined>(undefined);
  const [resourceType, setResourceType] = useState<string | undefined>(
    undefined,
  );
  const [detailItem, setDetailItem] = useState<AuditLogRecord | null>(null);

  const canReadAudit = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_AUDIT_LOG_READ,
  );
  const auditQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.AUDIT(
      tenantId,
      page,
      username,
      action,
      resourceType,
    ),
    queryFn: () =>
      adminApi.auditLogs({
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        username: username || undefined,
        action: action || undefined,
        resourceType: resourceType || undefined,
      }),
    enabled: canReadAudit,
  });

  const rows = (auditQuery.data?.records || []) as AuditLogRecord[];
  const total = auditQuery.data?.total || 0;

  const actionLabel = (value?: string) => {
    if (!value) return EMPTY_VALUE;
    const key = AUDIT_ACTION_LABEL_KEYS[value];
    return key ? intl.formatMessage({ id: key }) : value;
  };

  const resourceLabel = (value?: string) => {
    if (!value) return EMPTY_VALUE;
    const key = AUDIT_RESOURCE_TYPE_LABEL_KEYS[value];
    return key ? intl.formatMessage({ id: key }) : value;
  };

  const actionOptions = AUDIT_ACTION_OPTIONS.map((item) => ({
    value: item,
    label: actionLabel(item),
  }));
  const resourceOptions = AUDIT_RESOURCE_TYPE_OPTIONS.map((item) => ({
    value: item,
    label: resourceLabel(item),
  }));

  const columns: TableProps<AuditLogRecord>['columns'] = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.audit.columnTime' }),
      dataIndex: 'createdAt',
      width: 180,
      render: (value: string) => formatDateTime(value, intl.locale),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.audit.columnUser' }),
      dataIndex: 'username',
      width: 130,
      render: (value: string) => value || EMPTY_VALUE,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.audit.columnAction' }),
      dataIndex: 'action',
      width: 170,
      render: (value: string) => (
        <TagPill tone="blue">{actionLabel(value)}</TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.audit.columnResourceType' }),
      dataIndex: 'resourceType',
      width: 130,
      render: (value: string) => resourceLabel(value),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.audit.columnResourceId' }),
      dataIndex: 'resourceId',
      width: 130,
      ellipsis: true,
      render: (value: string) => value || EMPTY_VALUE,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.audit.columnStatus' }),
      dataIndex: 'success',
      width: 100,
      render: (value: boolean) => (
        <TagPill tone={value ? 'green' : 'red'}>
          {intl.formatMessage({
            id: value
              ? 'tenantAdmin.audit.success'
              : 'tenantAdmin.audit.failure',
          })}
        </TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.members.actions' }),
      width: 130,
      render: (_: unknown, record: AuditLogRecord) => (
        <div className="table-actions">
          <Button size="small" onClick={() => setDetailItem(record)}>
            {intl.formatMessage({ id: 'tenantAdmin.action.viewDetail' })}
          </Button>
        </div>
      ),
    },
  ];

  const detailSuccess = Boolean(detailItem?.success);

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'tenantAdmin.nav.audit' })}</span>
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.audit.sectionDescription' })}
      </p>
      <div className="color-card soft tenant-admin-filters">
        <Input.Search
          size="small"
          allowClear
          style={{ width: 220 }}
          placeholder={intl.formatMessage({
            id: 'tenantAdmin.audit.usernamePlaceholder',
          })}
          onSearch={(value) => {
            setUsername(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
        <Select
          size="small"
          allowClear
          style={{ width: 190 }}
          placeholder={intl.formatMessage({
            id: 'tenantAdmin.audit.actionPlaceholder',
          })}
          value={action}
          options={actionOptions}
          onChange={(value) => {
            setAction(value);
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
        <Select
          size="small"
          allowClear
          style={{ width: 190 }}
          placeholder={intl.formatMessage({
            id: 'tenantAdmin.audit.resourcePlaceholder',
          })}
          value={resourceType}
          options={resourceOptions}
          onChange={(value) => {
            setResourceType(value);
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
      </div>
      <QueryFeedback
        loading={auditQuery.isLoading}
        error={auditQuery.error}
        onRetry={() => void auditQuery.refetch()}
      >
        <div className="color-card">
          <DataTable<AuditLogRecord>
            rowKey="id"
            dataSource={rows}
            columns={columns}
            locale={{
              emptyText: intl.formatMessage({ id: 'tenantAdmin.audit.empty' }),
            }}
          />
          <BackendPagination
            page={page}
            pageSize={PAGINATION.COMPACT_PAGE_SIZE}
            total={total}
            onChange={(next) => setPage(next)}
          />
        </div>
      </QueryFeedback>

      <Modal
        open={Boolean(detailItem)}
        title={intl.formatMessage({ id: 'tenantAdmin.audit.detailTitle' })}
        onCancel={() => setDetailItem(null)}
        footer={
          <Button onClick={() => setDetailItem(null)}>
            {intl.formatMessage({ id: 'tenantAdmin.action.close' })}
          </Button>
        }
        width={680}
        destroyOnHidden
      >
        {detailItem ? (
          <>
            <div className="color-card soft">
              <div className="obs-row">
                <span>
                  {intl.formatMessage({ id: 'tenantAdmin.audit.detailId' })}
                </span>
                <strong>{detailItem.id}</strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({ id: 'tenantAdmin.audit.detailTime' })}
                </span>
                <strong>
                  {formatDateTime(detailItem.createdAt, intl.locale)}
                </strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({ id: 'tenantAdmin.audit.detailUser' })}
                </span>
                <strong>{detailItem.username || EMPTY_VALUE}</strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({ id: 'tenantAdmin.audit.detailUserId' })}
                </span>
                <strong>{detailItem.userId ?? EMPTY_VALUE}</strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({ id: 'tenantAdmin.audit.detailAction' })}
                </span>
                <strong>{actionLabel(detailItem.action)}</strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({
                    id: 'tenantAdmin.audit.detailResourceType',
                  })}
                </span>
                <strong>{resourceLabel(detailItem.resourceType)}</strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({
                    id: 'tenantAdmin.audit.detailResourceId',
                  })}
                </span>
                <strong>{detailItem.resourceId || EMPTY_VALUE}</strong>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({
                    id: 'tenantAdmin.audit.detailSuccess',
                  })}
                </span>
                <TagPill tone={detailSuccess ? 'green' : 'red'}>
                  {intl.formatMessage({
                    id: detailSuccess
                      ? 'tenantAdmin.audit.success'
                      : 'tenantAdmin.audit.failure',
                  })}
                </TagPill>
              </div>
              <div className="obs-row">
                <span>
                  {intl.formatMessage({ id: 'tenantAdmin.audit.detailIp' })}
                </span>
                <strong>{detailItem.ipAddress || EMPTY_VALUE}</strong>
              </div>
            </div>
            <div className="section-title">
              <span>
                {intl.formatMessage({ id: 'tenantAdmin.audit.detailPayload' })}
              </span>
            </div>
            {detailItem.detail ? (
              <pre className="code-output tenant-admin-audit-detail">
                {detailItem.detail}
              </pre>
            ) : (
              <div className="empty-block">
                {intl.formatMessage({ id: 'tenantAdmin.audit.noDetail' })}
              </div>
            )}
            {detailItem.errorMessage ? (
              <>
                <div className="section-title">
                  <span>
                    {intl.formatMessage({
                      id: 'tenantAdmin.audit.detailError',
                    })}
                  </span>
                </div>
                <pre className="code-output tenant-admin-audit-detail">
                  {detailItem.errorMessage}
                </pre>
              </>
            ) : null}
          </>
        ) : null}
      </Modal>
    </>
  );
}
