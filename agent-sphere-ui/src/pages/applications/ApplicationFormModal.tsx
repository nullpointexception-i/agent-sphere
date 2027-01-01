import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import { agentApi } from '@/services/agentSphere/api';
import {
  type ApplicationSceneVO,
  type ApplicationVO,
  applicationManageApi,
  type CreateApplicationInput,
} from '@/services/agentSphere/application';
import { ApplicationSigningSettings } from './ApplicationSigningSettings';
import {
  APPLICATION_ENTRY_MODE_OPTIONS,
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_TYPE_OPTIONS,
  APPLICATION_VISIBILITY_OPTIONS,
} from './model';

interface Props {
  open: boolean;
  app: ApplicationVO | null;
  onClose: () => void;
  onSaved: () => void;
}

function parseConfig(config?: string): Record<string, unknown> {
  if (!config) return {};
  try {
    const parsed = JSON.parse(config);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

const DEFAULT_MCP_AUTH = '{"mode":"AS_USER"}';

interface McpRow {
  key?: string;
  serverUrl?: string;
  serverType?: string;
  description?: string;
  authConfig?: string;
}

function toMcpRows(config: Record<string, unknown>): McpRow[] {
  const mcp = config.mcp;
  if (!mcp || typeof mcp !== 'object' || Array.isArray(mcp)) return [];
  return Object.entries(mcp as Record<string, unknown>).map(([key, value]) => {
    const item =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const auth = item.authConfig;
    return {
      key,
      serverUrl: typeof item.serverUrl === 'string' ? item.serverUrl : '',
      serverType:
        typeof item.serverType === 'string' ? item.serverType : 'http',
      description: typeof item.description === 'string' ? item.description : '',
      authConfig:
        typeof auth === 'string'
          ? auth
          : auth && typeof auth === 'object'
            ? JSON.stringify(auth, null, 2)
            : DEFAULT_MCP_AUTH,
    };
  });
}

export function ApplicationFormModal({ open, app, onClose, onSaved }: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [scenes, setScenes] = useState<ApplicationSceneVO[]>([]);
  const [scenesLoading, setScenesLoading] = useState(false);
  const [contacts, setContacts] = useState<
    Array<{ id: number; username?: string; displayName?: string }>
  >([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const contactSearchTimer = useRef<number | null>(null);
  const canManageTenant = useCan(PERM.applicationTenantManage);
  const appType = Form.useWatch('appType', form);
  const external = appType === 'EXTERNAL';
  const t = (id: string) => intl.formatMessage({ id });
  // Non-admins may only create private applications; tenant visibility is admin-only.
  const visibilityOptions = (
    canManageTenant
      ? APPLICATION_VISIBILITY_OPTIONS
      : app?.visibility === 'TENANT'
        ? APPLICATION_VISIBILITY_OPTIONS
        : APPLICATION_VISIBILITY_OPTIONS.filter(
            (item) => item.value === 'PRIVATE',
          )
  ).map((item) => ({ value: item.value, label: t(item.labelKey) }));

  const handleValuesChange = (changed: Record<string, unknown>) => {
    if (!('appKey' in changed) && !('appType' in changed)) return;
    if (form.getFieldValue('appType') !== 'EXTERNAL') return;
    if (form.getFieldValue('activeRule')) return;
    const key = String(form.getFieldValue('appKey') ?? '').trim();
    if (!key) return;
    // Mirror the backend default so the mount path stays in one place.
    form.setFieldValue('activeRule', `/apps/${key}`);
  };

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (app) {
      const config = parseConfig(app.config);
      const {
        sceneId,
        apiBase,
        mcp: _mcp,
        ...extra
      } = config as {
        sceneId?: number | string;
        apiBase?: string;
        mcp?: unknown;
        [key: string]: unknown;
      };
      form.setFieldsValue({
        appKey: app.appKey,
        name: app.name,
        description: app.description,
        icon: app.icon,
        appType: app.appType,
        visibility: app.visibility ?? 'TENANT',
        ownerUserId: app.ownerUserId,
        sortOrder: app.sortOrder ?? 100,
        remark: app.remark,
        entryMode: app.entryMode ?? 'MICRO',
        entryUrl: app.entryUrl,
        activeRule: app.activeRule,
        appVersion: app.appVersion,
        compatibleAs: app.compatibleAs,
        allowedOrigins: app.allowedOrigins,
        healthUrl: app.healthUrl,
        configApiBase: typeof apiBase === 'string' ? apiBase : '',
        configSceneId: Number(sceneId) > 0 ? Number(sceneId) : undefined,
        configExtra: Object.keys(extra).length
          ? JSON.stringify(extra, null, 2)
          : '',
        mcpServers: toMcpRows(config),
      });
    } else {
      form.setFieldsValue({
        appType: 'CUSTOM',
        visibility: canManageTenant ? 'TENANT' : 'PRIVATE',
        status: 'ACTIVE',
        sortOrder: 100,
        entryMode: 'MICRO',
        configApiBase: '',
        configSceneId: undefined,
        configExtra: '',
        mcpServers: [],
      });
    }
  }, [app, canManageTenant, form, open]);

  useEffect(() => {
    if (!open || !app || app.appType !== 'EXTERNAL') {
      setScenes([]);
      return;
    }
    setScenesLoading(true);
    applicationManageApi
      .scenes(app.id)
      .then(setScenes)
      .catch(() => {
        setScenes([]);
        message.error(t('applications.sceneLoadFailed'));
      })
      .finally(() => setScenesLoading(false));
  }, [app?.id, app?.appType, open]);

  const loadContacts = (keyword?: string) => {
    setContactsLoading(true);
    agentApi.workspaceContacts
      .users({ page: 1, size: 200, keyword })
      .then((page) => setContacts(page?.records || []))
      .catch(() => setContacts([]))
      .finally(() => setContactsLoading(false));
  };

  useEffect(() => {
    if (!open || !canManageTenant) {
      setContacts([]);
      return undefined;
    }
    loadContacts();
    return () => {
      if (contactSearchTimer.current != null) {
        window.clearTimeout(contactSearchTimer.current);
        contactSearchTimer.current = null;
      }
    };
  }, [open, canManageTenant]);

  const ownerOptions = useMemo(() => {
    const options = new Map<number, string>();
    for (const contact of contacts) {
      const name = contact.displayName || contact.username || `#${contact.id}`;
      options.set(
        contact.id,
        contact.username && contact.username !== name
          ? `${name} (${contact.username})`
          : name,
      );
    }
    if (app?.ownerUserId && !options.has(app.ownerUserId)) {
      options.set(
        app.ownerUserId,
        `${app.ownerName || `#${app.ownerUserId}`} (#${app.ownerUserId})`,
      );
    }
    return [...options.entries()].map(([value, label]) => ({ value, label }));
  }, [contacts, app?.ownerUserId, app?.ownerName]);

  const handleOwnerSearch = (value: string) => {
    if (contactSearchTimer.current != null) {
      window.clearTimeout(contactSearchTimer.current);
    }
    contactSearchTimer.current = window.setTimeout(() => {
      contactSearchTimer.current = null;
      loadContacts(value.trim() || undefined);
    }, 300);
  };

  const sceneOptions = [...scenes]
    .filter((scene) => scene.status === 'ACTIVE')
    .sort(
      (left, right) =>
        (left.sceneType === 'CHAT' ? 0 : 1) -
        (right.sceneType === 'CHAT' ? 0 : 1),
    )
    .map((scene) => ({
      value: scene.id,
      label: `[${scene.sceneType}] ${scene.name || scene.sceneKey} (${scene.sceneKey})`,
    }));

  const submit = async () => {
    try {
      const values = await form.validateFields();
      const { configApiBase, configSceneId, configExtra, mcpServers, ...rest } =
        values;
      let extra: Record<string, unknown> = {};
      if (configExtra?.trim()) {
        const parsed = JSON.parse(configExtra);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          message.error(t('applications.configInvalid'));
          return;
        }
        extra = parsed as Record<string, unknown>;
      }
      const mcp: Record<string, unknown> = {};
      const seen = new Set<string>();
      for (const row of (mcpServers ?? []) as McpRow[]) {
        const key = String(row?.key ?? '').trim();
        const serverUrl = String(row?.serverUrl ?? '').trim();
        if (!key && !serverUrl) continue;
        if (!key || !serverUrl) {
          message.error(t('applications.mcp.incomplete'));
          return;
        }
        if (seen.has(key)) {
          message.error(t('applications.mcp.duplicateKey'));
          return;
        }
        seen.add(key);
        const entry: Record<string, unknown> = {
          serverUrl,
          serverType: row.serverType || 'http',
        };
        if (row.description?.trim()) entry.description = row.description.trim();
        if (row.authConfig?.trim()) {
          try {
            const auth = JSON.parse(row.authConfig);
            if (!auth || typeof auth !== 'object' || Array.isArray(auth)) {
              message.error(t('applications.mcp.authConfigInvalid'));
              return;
            }
            entry.authConfig = auth;
          } catch {
            message.error(t('applications.mcp.authConfigInvalid'));
            return;
          }
        }
        mcp[key] = entry;
      }
      const config: Record<string, unknown> = { ...extra };
      delete config.mcp;
      if (Object.keys(mcp).length) {
        config.mcp = mcp;
      }
      if (configApiBase?.trim()) {
        config.apiBase = configApiBase.trim();
      } else {
        delete config.apiBase;
      }
      if (configSceneId) {
        config.sceneId = Number(configSceneId);
      } else {
        delete config.sceneId;
      }
      const payload: CreateApplicationInput = {
        ...rest,
        config: Object.keys(config).length ? JSON.stringify(config) : undefined,
        appKey: app?.appKey ?? rest.appKey,
        sortOrder: rest.sortOrder ?? 100,
        ownerUserId:
          canManageTenant && Number(rest.ownerUserId) > 0
            ? Number(rest.ownerUserId)
            : undefined,
      };
      setSaving(true);
      if (app) {
        await applicationManageApi.update(app.id, payload);
      } else {
        await applicationManageApi.create(payload);
      }
      message.success(t('applications.saved'));
      onSaved();
      onClose();
    } catch (error: any) {
      if (error?.errorFields) return;
      message.error(error?.message ?? t('applications.loadFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t(app ? 'applications.edit' : 'applications.create')}
      width={760}
      okText={t('applications.save')}
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onValuesChange={handleValuesChange}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="appKey"
              label={t('applications.field.appKey')}
              rules={[
                { required: true },
                {
                  pattern: /^[a-z][a-z0-9-]{0,63}$/,
                  message: '^[a-z][a-z0-9-]{0,63}$',
                },
              ]}
            >
              <Input disabled={Boolean(app)} placeholder="insight" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="name"
              label={t('applications.field.name')}
              rules={[{ required: true }]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="appType"
              label={t('applications.field.type')}
              rules={[{ required: true }]}
            >
              <Select
                disabled={Boolean(app)}
                options={APPLICATION_TYPE_OPTIONS.map((item) => ({
                  value: item.value,
                  label: t(item.labelKey),
                }))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="visibility"
              label={t('applications.field.visibility')}
              extra={
                canManageTenant
                  ? undefined
                  : t('applications.visibility.privateOnlyHint')
              }
            >
              <Select options={visibilityOptions} disabled={!canManageTenant} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="sortOrder"
              label={t('applications.field.sortOrder')}
            >
              <InputNumber min={1} max={9999} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            {app ? null : (
              <Form.Item name="status" label={t('applications.field.status')}>
                <Select
                  options={APPLICATION_STATUS_OPTIONS.map((item) => ({
                    value: item.value,
                    label: t(item.labelKey),
                  }))}
                />
              </Form.Item>
            )}
          </Col>
          {canManageTenant ? (
            <Col span={12}>
              <Form.Item
                name="ownerUserId"
                label={t('applications.field.ownerUserId')}
                extra={t('applications.ownerSearchHint')}
              >
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  loading={contactsLoading}
                  options={ownerOptions}
                  onSearch={handleOwnerSearch}
                  placeholder={t('applications.ownerPlaceholder')}
                />
              </Form.Item>
            </Col>
          ) : null}
          <Col span={12}>
            <Form.Item name="icon" label={t('applications.field.icon')}>
              <Input />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item
              name="description"
              label={t('applications.field.description')}
            >
              <Input.TextArea rows={2} />
            </Form.Item>
          </Col>
          {external ? (
            <>
              <Col span={12}>
                <Form.Item
                  name="entryMode"
                  label={t('applications.field.entryMode')}
                >
                  <Select
                    options={APPLICATION_ENTRY_MODE_OPTIONS.map((item) => ({
                      value: item.value,
                      label: t(item.labelKey),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="appVersion"
                  label={t('applications.field.appVersion')}
                >
                  <Input />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="entryUrl"
                  label={t('applications.field.entryUrl')}
                  rules={[{ required: true }]}
                >
                  <Input placeholder="https://app.example.com/" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="activeRule"
                  label={t('applications.field.activeRule')}
                  extra={t('applications.field.activeRuleHint')}
                  rules={[
                    {
                      pattern: /^\/apps\/[a-z0-9-]+$/,
                      message: t('applications.activeRulePattern'),
                    },
                  ]}
                >
                  <Input placeholder="/apps/your-app" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="compatibleAs"
                  label={t('applications.field.compatibleAs')}
                >
                  <Input placeholder=">=1.0.0" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="allowedOrigins"
                  label={t('applications.field.allowedOrigins')}
                >
                  <Input placeholder="http://localhost:8001" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="healthUrl"
                  label={t('applications.field.healthUrl')}
                >
                  <Input />
                </Form.Item>
              </Col>
            </>
          ) : null}
          <Col span={24}>
            <Form.Item name="remark" label={t('applications.field.remark')}>
              <Input.TextArea rows={2} />
            </Form.Item>
          </Col>
          {open && app && external && canManageTenant ? (
            <Col span={24}>
              <Form.Item>
                <ApplicationSigningSettings appId={app.id} />
              </Form.Item>
            </Col>
          ) : null}
          {external ? (
            <>
              <Col span={12}>
                <Form.Item
                  name="configApiBase"
                  label={t('applications.field.apiBase')}
                >
                  <Input placeholder="/industry/insight" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="configSceneId"
                  label={t('applications.field.scene')}
                  extra={
                    !app
                      ? t('applications.sceneSaveFirst')
                      : sceneOptions.length
                        ? t('applications.sceneHint')
                        : t('applications.sceneEmpty')
                  }
                >
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    loading={scenesLoading}
                    disabled={!app || scenesLoading}
                    options={sceneOptions}
                    placeholder={t('applications.scenePlaceholder')}
                  />
                </Form.Item>
              </Col>
            </>
          ) : null}
          <Col span={24}>
            <Form.Item
              label={t('applications.mcp.title')}
              extra={t('applications.mcp.hint')}
            >
              <Form.List name="mcpServers">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map(({ key, name, ...restField }) => (
                      <Row gutter={8} key={key} align="top">
                        <Col span={5}>
                          <Form.Item
                            {...restField}
                            name={[name, 'key']}
                            rules={[{ required: true }]}
                            style={{ marginBottom: 8 }}
                          >
                            <Input
                              maxLength={64}
                              placeholder={t('applications.mcp.keyPlaceholder')}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={8}>
                          <Form.Item
                            {...restField}
                            name={[name, 'serverUrl']}
                            rules={[
                              { required: true },
                              {
                                pattern: /^https?:\/\//i,
                                message: 'http(s)://',
                              },
                            ]}
                            style={{ marginBottom: 8 }}
                          >
                            <Input
                              maxLength={500}
                              placeholder="http://host/mcp"
                            />
                          </Form.Item>
                        </Col>
                        <Col span={4}>
                          <Form.Item
                            {...restField}
                            name={[name, 'serverType']}
                            style={{ marginBottom: 8 }}
                          >
                            <Select
                              options={[
                                { value: 'http', label: 'http' },
                                { value: 'sse', label: 'sse' },
                              ]}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={6}>
                          <Form.Item
                            {...restField}
                            name={[name, 'authConfig']}
                            style={{ marginBottom: 8 }}
                          >
                            <Input placeholder={DEFAULT_MCP_AUTH} />
                          </Form.Item>
                        </Col>
                        <Col span={1}>
                          <Button
                            danger
                            type="text"
                            icon={<DeleteOutlined />}
                            onClick={() => remove(name)}
                          />
                        </Col>
                      </Row>
                    ))}
                    <Button
                      type="dashed"
                      block
                      icon={<PlusOutlined />}
                      onClick={() =>
                        add({
                          serverType: 'http',
                          authConfig: DEFAULT_MCP_AUTH,
                        })
                      }
                    >
                      {t('applications.mcp.add')}
                    </Button>
                  </>
                )}
              </Form.List>
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item
              name="configExtra"
              label={t('applications.field.advancedConfig')}
            >
              <Input.TextArea rows={3} placeholder="{}" />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  );
}
