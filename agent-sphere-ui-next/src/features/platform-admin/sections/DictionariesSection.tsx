import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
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
import { useEffect, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import { EntityNameCell } from '../components/EntityNameCell';
import { StatusTag } from '../components/StatusTag';
import {
  DEFAULT_SORT_ORDER,
  DICTIONARY_CODE_PATTERN,
  DICTIONARY_STATUS,
  DICTIONARY_STATUS_OPTIONS,
  FILTER_INPUT_WIDTH,
  MODAL_WIDTH_COMPACT,
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
  SEARCH_INPUT_WIDTH,
  TEXT_AREA_ROWS,
} from '../constants';
import type { DictionaryItem } from '../types';
import { formatText } from '../utils';

export function DictionariesSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [typeFilter, setTypeFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<DictionaryItem | null>(null);
  const [form] = Form.useForm();

  const canCreate = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_DICTIONARY_CREATE,
  );
  const canUpdate = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_DICTIONARY_UPDATE,
  );
  const canDelete = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_DICTIONARY_DELETE,
  );

  const dictionariesQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.DICTIONARIES,
      typeFilter,
      keyword,
    ),
    queryFn: () =>
      adminApi.dictionaries({
        type: typeFilter.trim() || undefined,
        keyword: keyword || undefined,
      }),
  });
  const dictionaries = (dictionariesQuery.data || []) as DictionaryItem[];

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: platformAdminQueryKey(
        tenantId,
        PLATFORM_ADMIN_QUERY_KEYS.DICTIONARIES,
      ),
    });
  };

  useEffect(() => {
    if (!editorOpen) return;
    form.resetFields();
    form.setFieldsValue(
      editing
        ? {
            dicType: editing.dicType,
            code: editing.code,
            nameCn: editing.nameCn,
            nameEn: editing.nameEn,
            sortNo: editing.sortNo ?? DEFAULT_SORT_ORDER,
            status: editing.status || DICTIONARY_STATUS.ACTIVE,
            remark: editing.remark,
          }
        : {
            sortNo: DEFAULT_SORT_ORDER,
            status: DICTIONARY_STATUS.ACTIVE,
          },
    );
  }, [editing, editorOpen, form]);

  const submit = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        dicType: values.dicType.trim(),
        code: values.code.trim(),
        nameCn: values.nameCn.trim(),
        nameEn: values.nameEn.trim(),
        sortNo: values.sortNo ?? DEFAULT_SORT_ORDER,
        status: values.status || DICTIONARY_STATUS.ACTIVE,
        remark: values.remark?.trim() || undefined,
      };
      if (editing) await adminApi.updateDictionary(editing.id, payload);
      else await adminApi.createDictionary(payload);
      message.success(
        intl.formatMessage({
          id: editing ? 'platformAdmin.updated' : 'platformAdmin.created',
        }),
      );
      setEditorOpen(false);
      invalidate();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'platformAdmin.saveFailed' }),
          ),
        );
      }
    }
  };

  const removeDictionary = (record: DictionaryItem) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'platformAdmin.dictionary.deleteTitle' }),
      content: intl.formatMessage(
        { id: 'platformAdmin.dictionary.deleteDesc' },
        { name: record.nameCn || record.code },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await adminApi.deleteDictionary(record.id);
          message.success(intl.formatMessage({ id: 'platformAdmin.deleted' }));
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'platformAdmin.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  const statusOptions = DICTIONARY_STATUS_OPTIONS.map((item) => ({
    value: item,
    label: intl.formatMessage({
      id:
        item === DICTIONARY_STATUS.ACTIVE
          ? 'platformAdmin.status.active'
          : 'platformAdmin.status.disabled',
    }),
  }));

  return (
    <>
      <div className="platform-admin-toolbar">
        <div className="platform-admin-filters">
          <Input
            size="small"
            allowClear
            style={{ width: FILTER_INPUT_WIDTH }}
            value={typeFilter}
            placeholder={intl.formatMessage({
              id: 'platformAdmin.dictionary.typeFilterPlaceholder',
            })}
            onChange={(event) => setTypeFilter(event.target.value)}
          />
          <Input.Search
            size="small"
            allowClear
            style={{ width: SEARCH_INPUT_WIDTH }}
            placeholder={intl.formatMessage({ id: 'common.search' })}
            onSearch={(value) => setKeyword(value.trim())}
          />
          {typeFilter || keyword ? (
            <Button
              size="small"
              onClick={() => {
                setTypeFilter('');
                setKeyword('');
              }}
            >
              {intl.formatMessage({ id: 'platformAdmin.reset' })}
            </Button>
          ) : null}
        </div>
        <div className="inline-actions">
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={dictionariesQuery.isFetching}
            onClick={() => void dictionariesQuery.refetch()}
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
              {intl.formatMessage({ id: 'common.create' })}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="color-card">
        <DataTable
          rowKey="id"
          loading={dictionariesQuery.isLoading}
          dataSource={dictionaries}
          locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({
                id: 'platformAdmin.dictionary.type',
              }),
              dataIndex: 'dicType',
              width: 130,
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.dictionary.code',
              }),
              dataIndex: 'code',
              width: 160,
              render: (value: string) => (
                <span className="platform-admin-code">{value}</span>
              ),
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.dictionary.name',
              }),
              dataIndex: 'nameCn',
              render: (_: unknown, record: DictionaryItem) => (
                <EntityNameCell
                  title={record.nameCn}
                  subtitle={record.nameEn}
                />
              ),
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.dictionary.sortNo',
              }),
              dataIndex: 'sortNo',
              width: 90,
              render: (value?: number | null) => formatText(value),
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 110,
              render: (value?: string | null) => <StatusTag status={value} />,
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.remark' }),
              dataIndex: 'remark',
              render: (value?: string | null) => value || '-',
            },
            ...(canUpdate || canDelete
              ? [
                  {
                    title: intl.formatMessage({ id: 'common.actions' }),
                    width: 160,
                    render: (_: unknown, record: DictionaryItem) => (
                      <div className="table-actions">
                        {canUpdate ? (
                          <Button
                            size="small"
                            onClick={() => {
                              setEditing(record);
                              setEditorOpen(true);
                            }}
                          >
                            {intl.formatMessage({ id: 'common.edit' })}
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            size="small"
                            danger
                            onClick={() => removeDictionary(record)}
                          >
                            {intl.formatMessage({ id: 'common.delete' })}
                          </Button>
                        ) : null}
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>

      <Modal
        open={editorOpen}
        title={intl.formatMessage({
          id: editing
            ? 'platformAdmin.dictionary.editTitle'
            : 'platformAdmin.dictionary.createTitle',
        })}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submit()}
        width={MODAL_WIDTH_COMPACT}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <div className="form-grid two">
            <Form.Item
              name="dicType"
              label={intl.formatMessage({
                id: 'platformAdmin.dictionary.type',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item
              name="code"
              label={intl.formatMessage({
                id: 'platformAdmin.dictionary.code',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
                {
                  pattern: DICTIONARY_CODE_PATTERN,
                  message: intl.formatMessage({
                    id: 'platformAdmin.dictionary.codeRule',
                  }),
                },
              ]}
            >
              <Input maxLength={64} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="nameCn"
              label={intl.formatMessage({
                id: 'platformAdmin.dictionary.nameCn',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={128} />
            </Form.Item>
            <Form.Item
              name="nameEn"
              label={intl.formatMessage({
                id: 'platformAdmin.dictionary.nameEn',
              })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={128} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="sortNo"
              label={intl.formatMessage({
                id: 'platformAdmin.dictionary.sortNo',
              })}
            >
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="status"
              label={intl.formatMessage({ id: 'common.status' })}
            >
              <Select options={statusOptions} />
            </Form.Item>
          </div>
          <Form.Item
            name="remark"
            label={intl.formatMessage({
              id: 'platformAdmin.dictionary.remark',
            })}
          >
            <Input.TextArea rows={TEXT_AREA_ROWS} maxLength={512} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
