import {
  ArrowLeftOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { TENANT_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  TENANT_ADMIN_QUERY_KEYS,
  TENANT_STATUS_LABEL_KEYS,
  TENANT_STATUS_UNKNOWN_KEY,
} from '../tenantAdmin.constants';
import {
  EMPTY_VALUE,
  type OrganizationItem,
  resolveLabelKey,
} from '../tenantAdmin.models';

const STATUS_OPTIONS = [TENANT_STATUS.ACTIVE, TENANT_STATUS.DISABLED];
const DEFAULT_SORT_ORDER = 0;

export function OrganizationsSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [parentId, setParentId] = useState<number | undefined>(undefined);
  const [parentName, setParentName] = useState<string | undefined>(undefined);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<OrganizationItem | null>(null);
  const [form] = Form.useForm();

  const canCreate = hasPermission(permissions, [
    PERMISSIONS.ADMIN_ORGANIZATION_CREATE,
    PERMISSIONS.ORG_CREATE_CHILD,
  ]);
  const canUpdate = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_ORGANIZATION_UPDATE,
  );
  const canDelete = hasPermission(permissions, [
    PERMISSIONS.ADMIN_ORGANIZATION_DELETE,
    PERMISSIONS.ORG_CREATE_CHILD,
  ]);

  const orgsQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.ORGANIZATIONS(
      tenantId,
      page,
      keyword,
      parentId,
    ),
    queryFn: () =>
      adminApi.organizationsPage({
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        parentId,
        keyword: keyword || undefined,
      }),
  });
  const rows = (orgsQuery.data?.records || []) as OrganizationItem[];
  const total = orgsQuery.data?.total || 0;

  const parentOptionsQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.ORGANIZATIONS(tenantId, 'parent-options'),
    queryFn: () =>
      adminApi.organizationsPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.SELECTOR_LIMIT,
        all: true,
        status: TENANT_STATUS.ACTIVE,
      }),
    enabled: editorOpen && Boolean(editing) && canUpdate,
  });
  const parentOptions = useMemo(() => {
    const options: Array<{ value: number; label: string }> = [];
    if (editing?.rootEnterpriseId) {
      options.push({
        value: editing.rootEnterpriseId,
        label: intl.formatMessage({
          id: 'tenantAdmin.organizations.enterpriseRoot',
        }),
      });
    }
    const editingPath = editing?.path || '';
    const records = (parentOptionsQuery.data?.records ||
      []) as OrganizationItem[];
    for (const item of records) {
      if (item.id === editing?.id) continue;
      if (editingPath && item.path?.startsWith(editingPath)) continue;
      options.push({
        value: item.id,
        label: item.path ? `${item.name} (${item.path})` : item.name,
      });
    }
    return options;
  }, [editing, intl, parentOptionsQuery.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: TENANT_ADMIN_QUERY_KEYS.ORGANIZATIONS(tenantId),
    });
  };

  useEffect(() => {
    if (!editorOpen) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        code: editing.code,
        name: editing.name,
        pid: editing.pid ?? editing.rootEnterpriseId ?? undefined,
        sortOrder: editing.sortOrder ?? DEFAULT_SORT_ORDER,
        status: editing.status || TENANT_STATUS.ACTIVE,
        remark: editing.remark,
      });
    } else {
      form.setFieldsValue({
        sortOrder: DEFAULT_SORT_ORDER,
        status: TENANT_STATUS.ACTIVE,
      });
    }
  }, [editing, editorOpen, form]);

  const submit = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        code: values.code.trim(),
        name: values.name.trim(),
        pid: editing ? values.pid : (parentId ?? null),
        sortOrder: values.sortOrder ?? DEFAULT_SORT_ORDER,
        status: values.status || TENANT_STATUS.ACTIVE,
        remark: values.remark?.trim() || null,
      };
      if (editing) {
        await adminApi.updateOrganization(editing.id, payload);
        message.success(
          intl.formatMessage({ id: 'tenantAdmin.organizations.updated' }),
        );
      } else {
        await adminApi.createOrganization(payload);
        message.success(
          intl.formatMessage({ id: 'tenantAdmin.organizations.created' }),
        );
      }
      setEditorOpen(false);
      invalidate();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
          ),
        );
      }
    }
  };

  const toggleStatus = async (record: OrganizationItem) => {
    try {
      const next =
        record.status === TENANT_STATUS.ACTIVE
          ? TENANT_STATUS.DISABLED
          : TENANT_STATUS.ACTIVE;
      await adminApi.setOrganizationStatus(record.id, next);
      message.success(intl.formatMessage({ id: 'tenantAdmin.action.save' }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
        ),
      );
    }
  };

  const removeOrganization = (record: OrganizationItem) => {
    modal.confirm({
      title: intl.formatMessage({
        id: 'tenantAdmin.organizations.deleteTitle',
      }),
      content: intl.formatMessage(
        { id: 'tenantAdmin.organizations.deleteConfirm' },
        { name: record.name },
      ),
      okButtonProps: { danger: true },
      okText: intl.formatMessage({ id: 'tenantAdmin.action.delete' }),
      cancelText: intl.formatMessage({ id: 'tenantAdmin.action.cancel' }),
      onOk: async () => {
        try {
          await adminApi.deleteOrganization(record.id);
          message.success(
            intl.formatMessage({ id: 'tenantAdmin.organizations.deleted' }),
          );
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  return (
    <>
      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'tenantAdmin.nav.organizations' })}
        </span>
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.organizations.desc' })}
      </p>
      <div className="tenant-admin-filters">
        {parentId ? (
          <Button
            size="small"
            icon={<ArrowLeftOutlined />}
            onClick={() => {
              setParentId(undefined);
              setParentName(undefined);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          >
            {intl.formatMessage({
              id: 'tenantAdmin.organizations.backToRoot',
            })}
          </Button>
        ) : null}
        {parentId && parentName ? (
          <span className="faint">
            {intl.formatMessage(
              { id: 'tenantAdmin.organizations.currentParent' },
              { name: parentName },
            )}
          </span>
        ) : null}
        <Input.Search
          size="small"
          allowClear
          style={{ width: 210 }}
          placeholder={intl.formatMessage({ id: 'tenantAdmin.action.search' })}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
      </div>

      <div className="platform-admin-toolbar">
        <div className="faint">
          {intl.formatMessage({ id: 'common.total' }, { total })}
        </div>
        <div className="inline-actions">
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={orgsQuery.isFetching}
            onClick={() => void orgsQuery.refetch()}
          >
            {intl.formatMessage({ id: 'common.refresh' })}
          </Button>
          {canCreate ? (
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              {intl.formatMessage({ id: 'tenantAdmin.action.create' })}
            </Button>
          ) : null}
        </div>
      </div>

      <QueryFeedback
        loading={orgsQuery.isLoading}
        error={orgsQuery.error}
        onRetry={() => void orgsQuery.refetch()}
      >
        <div className="color-card">
          <DataTable
            rowKey="id"
            loading={orgsQuery.isLoading}
            dataSource={rows}
            locale={{
              emptyText: intl.formatMessage({ id: 'tenantAdmin.state.empty' }),
            }}
            columns={[
              {
                title: intl.formatMessage({
                  id: 'tenantAdmin.organizations.name',
                }),
                dataIndex: 'name',
                render: (value: string, record: OrganizationItem) => (
                  <div>
                    <strong>{value || EMPTY_VALUE}</strong>
                    <div className="faint cell-sub">
                      {record.code || EMPTY_VALUE}
                    </div>
                  </div>
                ),
              },
              {
                title: intl.formatMessage({
                  id: 'tenantAdmin.organizations.path',
                }),
                dataIndex: 'path',
                width: 220,
                render: (value?: string | null) => value || EMPTY_VALUE,
              },
              {
                title: intl.formatMessage({
                  id: 'tenantAdmin.organizations.childCount',
                }),
                dataIndex: 'organizationCount',
                width: 110,
                render: (value?: number | null) => value ?? 0,
              },
              {
                title: intl.formatMessage({
                  id: 'tenantAdmin.organizations.memberCount',
                }),
                dataIndex: 'memberCount',
                width: 100,
                render: (value?: number | null) => value ?? 0,
              },
              {
                title: intl.formatMessage({
                  id: 'tenantAdmin.organizations.status',
                }),
                dataIndex: 'status',
                width: 110,
                render: (value?: string | null) => (
                  <TagPill
                    tone={value === TENANT_STATUS.ACTIVE ? 'green' : 'default'}
                  >
                    {intl.formatMessage({
                      id: resolveLabelKey(
                        TENANT_STATUS_LABEL_KEYS,
                        TENANT_STATUS_UNKNOWN_KEY,
                        value,
                      ),
                    })}
                  </TagPill>
                ),
              },
              {
                title: intl.formatMessage({
                  id: 'tenantAdmin.organizations.remark',
                }),
                dataIndex: 'remark',
                render: (value?: string | null) => value || '-',
              },
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 280,
                render: (_: unknown, record: OrganizationItem) => (
                  <div className="table-actions">
                    <Button
                      size="small"
                      onClick={() => {
                        setParentId(record.id);
                        setParentName(record.name);
                        setPage(PAGINATION.DEFAULT_PAGE);
                      }}
                    >
                      {intl.formatMessage({
                        id: 'tenantAdmin.organizations.children',
                      })}
                    </Button>
                    {canUpdate ? (
                      <>
                        <Button
                          size="small"
                          onClick={() => {
                            setEditing(record);
                            setEditorOpen(true);
                          }}
                        >
                          {intl.formatMessage({
                            id: 'tenantAdmin.action.edit',
                          })}
                        </Button>
                        <Button
                          size="small"
                          onClick={() => void toggleStatus(record)}
                        >
                          {intl.formatMessage({
                            id: 'tenantAdmin.organizations.switchStatus',
                          })}
                        </Button>
                      </>
                    ) : null}
                    {canDelete ? (
                      <Button
                        size="small"
                        danger
                        onClick={() => removeOrganization(record)}
                      >
                        {intl.formatMessage({
                          id: 'tenantAdmin.action.delete',
                        })}
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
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
        open={editorOpen}
        title={intl.formatMessage({
          id: editing
            ? 'tenantAdmin.organizations.editTitle'
            : 'tenantAdmin.organizations.createTitle',
        })}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submit()}
        okText={intl.formatMessage({ id: 'tenantAdmin.action.save' })}
        cancelText={intl.formatMessage({ id: 'tenantAdmin.action.cancel' })}
        width={560}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          {editing ? (
            <Form.Item
              name="pid"
              label={intl.formatMessage({
                id: 'tenantAdmin.organizations.parent',
              })}
              extra={intl.formatMessage({
                id: 'tenantAdmin.organizations.moveHint',
              })}
            >
              <Select
                showSearch
                optionFilterProp="label"
                loading={parentOptionsQuery.isLoading}
                options={parentOptions}
              />
            </Form.Item>
          ) : null}
          <div className="form-grid two">
            <Form.Item
              name="code"
              label={intl.formatMessage({
                id: 'tenantAdmin.organizations.code',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'tenantAdmin.state.required',
                  }),
                },
              ]}
            >
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item
              name="name"
              label={intl.formatMessage({
                id: 'tenantAdmin.organizations.name',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'tenantAdmin.state.required',
                  }),
                },
              ]}
            >
              <Input maxLength={100} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="sortOrder"
              label={intl.formatMessage({
                id: 'tenantAdmin.organizations.sortOrder',
              })}
            >
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="status"
              label={intl.formatMessage({
                id: 'tenantAdmin.organizations.status',
              })}
            >
              <Select
                options={STATUS_OPTIONS.map((item) => ({
                  value: item,
                  label: intl.formatMessage({
                    id: resolveLabelKey(
                      TENANT_STATUS_LABEL_KEYS,
                      TENANT_STATUS_UNKNOWN_KEY,
                      item,
                    ),
                  }),
                }))}
              />
            </Form.Item>
          </div>
          <Form.Item
            name="remark"
            label={intl.formatMessage({
              id: 'tenantAdmin.organizations.remark',
            })}
          >
            <Input maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
