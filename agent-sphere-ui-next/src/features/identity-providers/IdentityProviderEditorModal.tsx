import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
} from 'antd';
import { useEffect } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { TENANT_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import {
  IDENTITY_PROVIDER_TYPE,
  IDENTITY_PROVIDER_TYPE_OPTIONS,
  MODAL_WIDTH_MEDIUM,
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
  RESOURCE_TEMPLATE_ROWS,
  SECRET_MASK,
  TEXT_AREA_ROWS,
} from '@/features/platform-admin/constants';
import type { IdentityProvider, Role } from '@/features/platform-admin/types';
import { roleDisplayName } from '@/features/platform-admin/utils';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';

interface IdentityProviderEditorModalProps {
  open: boolean;
  editing: IdentityProvider | null;
  onClose: () => void;
  mode?: 'platform' | 'enterprise';
  enterpriseId?: number;
}

export function IdentityProviderEditorModal({
  open,
  editing,
  onClose,
  mode = 'platform',
  enterpriseId,
}: IdentityProviderEditorModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [form] = Form.useForm();
  const canReadRoles = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_READ);
  const isPlatformMode = mode === 'platform';

  const rolesQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.ROLES,
      'all',
    ),
    queryFn: () => adminApi.rolesList(),
    enabled: open && canReadRoles,
  });
  const enterprisesQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.TENANTS,
      'idp-enterprises',
    ),
    queryFn: () =>
      adminApi.enterprisesPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.SELECTOR_LIMIT,
        status: TENANT_STATUS.ACTIVE,
      }),
    enabled: open && isPlatformMode,
  });
  const organizationsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.ORGANIZATIONS,
      'idp-orgs',
    ),
    queryFn: () =>
      adminApi.organizationsPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.SELECTOR_LIMIT,
        all: true,
        status: TENANT_STATUS.ACTIVE,
      }),
    enabled: open && !isPlatformMode,
  });

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        code: editing.code,
        name: editing.name,
        type: editing.type || IDENTITY_PROVIDER_TYPE.OIDC,
        issuer: editing.issuer,
        clientId: editing.clientId,
        clientSecret: '',
        authorizationEndpoint: editing.authorizationEndpoint,
        tokenEndpoint: editing.tokenEndpoint,
        jwksUrl: editing.jwksUrl,
        scopes: editing.scopes,
        defaultRoleId: editing.defaultRoleId ?? undefined,
        defaultOrgId: editing.defaultOrgId ?? undefined,
        tenantId: editing.tenantId ?? enterpriseId,
        claimMappings: editing.claimMappings,
        resourceTemplate: editing.resourceTemplate,
        enabled: Boolean(editing.enabled),
        remark: editing.remark,
      });
    } else {
      form.setFieldsValue({
        type: IDENTITY_PROVIDER_TYPE.OIDC,
        enabled: true,
        tenantId: enterpriseId,
      });
    }
  }, [editing, enterpriseId, form, open]);

  const roleOptions = ((rolesQuery.data || []) as Role[]).map((role) => ({
    value: role.id,
    label: role.tenantName
      ? `${roleDisplayName(role)} (${role.tenantName})`
      : roleDisplayName(role),
  }));
  const enterpriseOptions = (
    (enterprisesQuery.data?.records || []) as Array<{
      id: number;
      name: string;
    }>
  ).map((item) => ({ value: item.id, label: item.name }));
  const organizationOptions = (
    (organizationsQuery.data?.records || []) as Array<{
      id: number;
      name: string;
      path?: string | null;
    }>
  ).map((item) => ({
    value: item.id,
    label: item.path ? `${item.name} (${item.path})` : item.name,
  }));
  const fallbackRoleId = editing?.defaultRoleId;
  if (
    fallbackRoleId &&
    !roleOptions.some((item) => item.value === fallbackRoleId)
  ) {
    roleOptions.push({
      value: fallbackRoleId,
      label: `#${fallbackRoleId}`,
    });
  }

  const submit = async () => {
    try {
      const values = await form.validateFields();
      const secret = values.clientSecret?.trim();
      const payload: Record<string, unknown> = {
        name: values.name.trim(),
        issuer: values.issuer.trim(),
        clientId: values.clientId.trim(),
        authorizationEndpoint: values.authorizationEndpoint.trim(),
        tokenEndpoint: values.tokenEndpoint.trim(),
        jwksUrl: values.jwksUrl.trim(),
        scopes: values.scopes?.trim() || undefined,
        claimMappings: values.claimMappings?.trim() || undefined,
        defaultRoleId: values.defaultRoleId ?? null,
        defaultOrgId: isPlatformMode
          ? undefined
          : (values.defaultOrgId ?? null),
        resourceTemplate: values.resourceTemplate?.trim() || undefined,
        remark: values.remark?.trim() || undefined,
      };
      if (editing) {
        if (secret && secret !== SECRET_MASK) payload.clientSecret = secret;
        await adminApi.updateIdentityProvider(editing.id, payload);
        const nextEnabled = Boolean(values.enabled);
        if (nextEnabled !== Boolean(editing.enabled)) {
          await adminApi.setIdentityProviderEnabled(editing.id, nextEnabled);
        }
        message.success(intl.formatMessage({ id: 'platformAdmin.updated' }));
      } else {
        await adminApi.createIdentityProvider({
          ...payload,
          code: values.code.trim(),
          tenantId: isPlatformMode ? values.tenantId : enterpriseId,
          clientSecret: secret,
          enabled: Boolean(values.enabled),
        });
        message.success(intl.formatMessage({ id: 'platformAdmin.created' }));
      }
      void queryClient.invalidateQueries({
        queryKey: platformAdminQueryKey(
          tenantId,
          PLATFORM_ADMIN_QUERY_KEYS.IDENTITY_PROVIDERS,
        ),
      });
      onClose();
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

  return (
    <Modal
      open={open}
      title={intl.formatMessage({
        id: editing
          ? 'platformAdmin.identityProvider.editTitle'
          : 'platformAdmin.identityProvider.createTitle',
      })}
      onCancel={onClose}
      onOk={() => void submit()}
      width={MODAL_WIDTH_MEDIUM}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <div className="form-grid two">
          <Form.Item
            name="code"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.code',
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
            <Input maxLength={64} disabled={Boolean(editing)} />
          </Form.Item>
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'common.name' })}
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
            name="type"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.type',
            })}
          >
            <Select
              disabled
              options={IDENTITY_PROVIDER_TYPE_OPTIONS.map((item) => ({
                value: item,
                label: item,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="issuer"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.issuer',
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
            <Input maxLength={512} />
          </Form.Item>
        </div>
        <div className="form-grid two">
          <Form.Item
            name="clientId"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.clientId',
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
            <Input maxLength={256} />
          </Form.Item>
          <Form.Item
            name="clientSecret"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.clientSecret',
            })}
            extra={
              editing
                ? intl.formatMessage({
                    id: 'platformAdmin.identityProvider.clientSecretHint',
                  })
                : undefined
            }
            rules={
              editing
                ? []
                : [
                    {
                      required: true,
                      message: intl.formatMessage({
                        id: 'platformAdmin.fieldRequired',
                      }),
                    },
                  ]
            }
          >
            <Input.Password maxLength={1024} autoComplete="new-password" />
          </Form.Item>
        </div>
        <div className="form-grid two">
          <Form.Item
            name="authorizationEndpoint"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.authorizationEndpoint',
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
            <Input maxLength={512} />
          </Form.Item>
          <Form.Item
            name="tokenEndpoint"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.tokenEndpoint',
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
            <Input maxLength={512} />
          </Form.Item>
        </div>
        <div className="form-grid two">
          <Form.Item
            name="jwksUrl"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.jwksUrl',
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
            <Input maxLength={512} />
          </Form.Item>
          <Form.Item
            name="scopes"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.scopes',
            })}
          >
            <Input maxLength={512} />
          </Form.Item>
        </div>
        <div className="form-grid two">
          {isPlatformMode ? (
            <Form.Item
              name="tenantId"
              label={intl.formatMessage({
                id: 'platformAdmin.identityProvider.enterprise',
              })}
              rules={
                !editing
                  ? [
                      {
                        required: true,
                        message: intl.formatMessage({
                          id: 'platformAdmin.fieldRequired',
                        }),
                      },
                    ]
                  : []
              }
            >
              <Select
                disabled={Boolean(editing)}
                loading={enterprisesQuery.isLoading}
                showSearch
                optionFilterProp="label"
                options={enterpriseOptions}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="defaultOrgId"
              label={intl.formatMessage({
                id: 'platformAdmin.identityProvider.defaultOrg',
              })}
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                loading={organizationsQuery.isLoading}
                placeholder={intl.formatMessage({
                  id: 'platformAdmin.identityProvider.defaultOrgPlaceholder',
                })}
                options={organizationOptions}
              />
            </Form.Item>
          )}
        </div>
        <div className="form-grid two">
          <Form.Item
            name="defaultRoleId"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.defaultRole',
            })}
          >
            {canReadRoles ? (
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                loading={rolesQuery.isLoading}
                placeholder={intl.formatMessage({
                  id: 'platformAdmin.identityProvider.defaultRolePlaceholder',
                })}
                options={roleOptions}
              />
            ) : (
              <InputNumber min={1} style={{ width: '100%' }} />
            )}
          </Form.Item>
          <Form.Item
            name="enabled"
            label={intl.formatMessage({
              id: 'platformAdmin.identityProvider.enabled',
            })}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </div>
        <Form.Item
          name="claimMappings"
          label={intl.formatMessage({
            id: 'platformAdmin.identityProvider.claimMappings',
          })}
        >
          <Input.TextArea
            rows={TEXT_AREA_ROWS}
            className="platform-admin-mono"
          />
        </Form.Item>
        <Form.Item
          name="resourceTemplate"
          label={intl.formatMessage({
            id: 'platformAdmin.identityProvider.resourceTemplate',
          })}
        >
          <Input.TextArea
            rows={RESOURCE_TEMPLATE_ROWS}
            className="platform-admin-mono"
          />
        </Form.Item>
        <Form.Item
          name="remark"
          label={intl.formatMessage({ id: 'platformAdmin.remark' })}
        >
          <Input maxLength={500} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
