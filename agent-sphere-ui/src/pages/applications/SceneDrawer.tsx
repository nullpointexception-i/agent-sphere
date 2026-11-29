import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import {
  APPLICATION_SCENE_TYPE,
  APPLICATION_STATUS,
} from '@/constants/application';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import {
  type ApplicationInstanceCandidateVO,
  type ApplicationInstanceVO,
  type ApplicationSceneInput,
  type ApplicationSceneValidation,
  type ApplicationSceneVO,
  type ApplicationVO,
  applicationManageApi,
} from '@/services/agentSphere/application';
import {
  asStringList,
  parseJsonObject,
  RUN_MODE_OPTIONS,
  SCENE_TYPE_OPTIONS,
  sceneConfigTemplate,
} from './model';

interface Props {
  open: boolean;
  app: ApplicationVO | null;
  onClose: () => void;
}

interface CapabilityRow {
  type?: string;
  key?: string;
  id?: number;
}

export function SceneDrawer({ open, app, onClose }: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [scenes, setScenes] = useState<ApplicationSceneVO[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationSceneVO | null>(null);
  const canCreate =
    useCan(PERM.applicationSceneCreate) && app?.appType !== 'SYSTEM';
  const canUpdate =
    useCan(PERM.applicationSceneUpdate) && app?.appType !== 'SYSTEM';
  const canDelete =
    useCan(PERM.applicationSceneDelete) && app?.appType !== 'SYSTEM';
  const t = (id: string) => intl.formatMessage({ id });

  const load = () => {
    if (!app) return;
    setLoading(true);
    applicationManageApi
      .scenes(app.id, true)
      .then(setScenes)
      .catch(() => message.error(t('applications.scene.loadFailed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open, app?.id]);

  const changeStatus = async (scene: ApplicationSceneVO) => {
    const next =
      scene.status === APPLICATION_STATUS.ACTIVE
        ? APPLICATION_STATUS.DISABLED
        : APPLICATION_STATUS.ACTIVE;
    try {
      await applicationManageApi.changeSceneStatus(scene.id, next);
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.scene.invalid'));
    }
  };

  const remove = async (scene: ApplicationSceneVO) => {
    try {
      await applicationManageApi.removeScene(scene.id);
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.scene.loadFailed'));
    }
  };

  const validate = async (scene: ApplicationSceneVO) => {
    try {
      const result = await applicationManageApi.validateScene(scene.id, {});
      showValidation(result);
    } catch (error: any) {
      message.error(error?.message ?? t('applications.scene.invalid'));
    }
  };

  const showValidation = (result: ApplicationSceneValidation) => {
    Modal.info({
      title: result.valid
        ? t('applications.scene.valid')
        : t('applications.scene.invalid'),
      width: 640,
      content: (
        <Space orientation="vertical" style={{ width: '100%' }}>
          {result.errors.length ? (
            <Alert
              type="error"
              showIcon
              title={t('applications.scene.errors')}
              description={result.errors.join('; ')}
            />
          ) : null}
          {result.warnings.length ? (
            <Alert
              type="warning"
              showIcon
              title={t('applications.scene.warnings')}
              description={result.warnings.join('; ')}
            />
          ) : null}
          <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
            {JSON.stringify(result.resolved, null, 2)}
          </pre>
        </Space>
      ),
    });
  };

  return (
    <Drawer
      open={open}
      title={
        app
          ? `${app.name ?? app.appKey} · ${t('applications.scene.title')}`
          : ''
      }
      size={960}
      onClose={onClose}
      destroyOnHidden
      extra={
        canCreate ? (
          <Button
            type="primary"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            {t('applications.scene.create')}
          </Button>
        ) : null
      }
    >
      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={scenes}
        locale={{ emptyText: t('applications.scene.empty') }}
        pagination={false}
        columns={[
          {
            title: t('applications.scene.key'),
            dataIndex: 'sceneKey',
            width: 160,
          },
          { title: t('applications.scene.name'), dataIndex: 'name' },
          {
            title: t('applications.scene.type'),
            dataIndex: 'sceneType',
            width: 100,
            render: (value: string) => <Tag>{value}</Tag>,
          },
          {
            title: t('applications.scene.status'),
            dataIndex: 'status',
            width: 100,
            render: (value: string) => (
              <Tag
                color={
                  value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'
                }
              >
                {value === APPLICATION_STATUS.ACTIVE
                  ? t('applications.status.active')
                  : t('applications.status.disabled')}
              </Tag>
            ),
          },
          {
            title: t('applications.scene.sort'),
            dataIndex: 'sortOrder',
            width: 80,
          },
          {
            title: '',
            width: 300,
            render: (_, scene) => (
              <Space size={0} wrap>
                <Button
                  type="link"
                  size="small"
                  onClick={() => void validate(scene)}
                >
                  {t('applications.scene.validate')}
                </Button>
                {canUpdate ? (
                  <>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        setEditing(scene);
                        setFormOpen(true);
                      }}
                    >
                      {t('applications.scene.edit')}
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => void changeStatus(scene)}
                    >
                      {scene.status === APPLICATION_STATUS.ACTIVE
                        ? t('applications.disable')
                        : t('applications.enable')}
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Popconfirm
                    title={t('applications.scene.deleteConfirm')}
                    onConfirm={() => void remove(scene)}
                  >
                    <Button type="link" size="small" danger>
                      {t('applications.delete')}
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]}
      />
      <SceneFormModal
        open={formOpen}
        appId={app?.id}
        scene={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          load();
        }}
      />
    </Drawer>
  );
}

interface SceneFormProps {
  open: boolean;
  appId?: number;
  scene: ApplicationSceneVO | null;
  onClose: () => void;
  onSaved: () => void;
}

function SceneFormModal({
  open,
  appId,
  scene,
  onClose,
  onSaved,
}: SceneFormProps) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [configText, setConfigText] = useState('{}');
  const [validation, setValidation] =
    useState<ApplicationSceneValidation | null>(null);
  const [candidates, setCandidates] = useState<
    ApplicationInstanceCandidateVO[]
  >([]);
  const [sceneInstance, setSceneInstance] =
    useState<ApplicationInstanceVO | null>(null);
  const [instanceLoading, setInstanceLoading] = useState(false);
  const [bindValue, setBindValue] = useState<number | undefined>(undefined);
  const [binding, setBinding] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateSaving, setTemplateSaving] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [templateForm] = Form.useForm();
  const canBindInstance = useCan(PERM.applicationUpdate);
  const sceneType = Form.useWatch('sceneType', form);
  const canValidate = useCan(PERM.applicationSceneValidate);
  const t = (id: string) => intl.formatMessage({ id });

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setAdvanced(false);
    setValidation(null);
    const initialType = scene?.sceneType ?? APPLICATION_SCENE_TYPE.CHAT;
    const initialConfig = scene?.config ?? sceneConfigTemplate(initialType);
    setConfigText(initialConfig);
    form.setFieldsValue({
      sceneKey: scene?.sceneKey,
      name: scene?.name,
      sceneType: initialType,
      sortOrder: scene?.sortOrder ?? 100,
      status: scene?.status ?? APPLICATION_STATUS.ACTIVE,
      remark: scene?.remark,
      ...configToForm(initialConfig),
    });
  }, [open, scene?.id, form]);

  const loadSceneInstance = async () => {
    if (!scene?.id) {
      setSceneInstance(null);
      setCandidates([]);
      return;
    }
    const applicationId = scene.applicationId ?? appId;
    setInstanceLoading(true);
    try {
      const [item, candidateRows] = await Promise.all([
        applicationManageApi.sceneInstance(applicationId, scene.id),
        applicationManageApi
          .sceneInstanceCandidates(applicationId, scene.id)
          .catch(() => []),
      ]);
      setSceneInstance(item);
      setBindValue(item?.instanceId);
      setCandidates(Array.isArray(candidateRows) ? candidateRows : []);
    } catch {
      setSceneInstance(null);
      setCandidates([]);
    } finally {
      setInstanceLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadSceneInstance();
  }, [open, scene?.id, appId]);

  const buildConfig = (values: any) => {
    if (advanced) {
      return JSON.stringify(parseJsonObject(configText));
    }
    const config: Record<string, unknown> = {};
    if (values.welcomeKey) config.welcomeKey = values.welcomeKey;
    if (values.suggestionKeys?.length)
      config.suggestionKeys = values.suggestionKeys;
    if (values.contextScopes?.length)
      config.contextScopes = values.contextScopes;
    if (values.sceneType === APPLICATION_SCENE_TYPE.PAGE) {
      config.schema = JSON.parse(values.schemaText || '{}');
    }
    if (values.sceneType === APPLICATION_SCENE_TYPE.PERIODIC) {
      config.enabled = Boolean(values.enabled);
      config.cron = values.cron;
      config.timezone = values.timezone;
      config.runAsUserId = Number(values.runAsUserId);
      config.runMode = values.runMode;
    }
    return JSON.stringify(config);
  };

  const validate = async () => {
    try {
      const values = await form.validateFields();
      const config = buildConfig(values);
      const result = appId
        ? scene
          ? await applicationManageApi.validateScene(scene.id, {
              sceneType: values.sceneType,
              config,
            })
          : await applicationManageApi.validateNewScene(appId, {
              sceneType: values.sceneType,
              config,
            })
        : null;
      setValidation(result);
    } catch (error: any) {
      message.error(error?.message ?? t('applications.scene.invalid'));
    }
  };

  const submit = async () => {
    if (!appId) return;
    try {
      const values = await form.validateFields();
      const config = buildConfig(values);
      const payload: ApplicationSceneInput = {
        sceneKey: scene?.sceneKey ?? values.sceneKey,
        name: values.name,
        sceneType: values.sceneType,
        sortOrder: values.sortOrder ?? 100,
        status: values.status ?? APPLICATION_STATUS.ACTIVE,
        remark: values.remark,
        config,
      };
      setSaving(true);
      if (scene) {
        await applicationManageApi.updateScene(scene.id, payload);
      } else {
        await applicationManageApi.createScene(appId, payload);
      }
      message.success(t('applications.scene.saved'));
      onSaved();
    } catch (error: any) {
      if (error?.errorFields) return;
      message.error(error?.message ?? t('applications.scene.invalid'));
    } finally {
      setSaving(false);
    }
  };

  const bindInstance = async () => {
    if (!scene || !bindValue) return;
    setBinding(true);
    try {
      const next = await applicationManageApi.bindSceneInstance(
        scene.applicationId,
        scene.id,
        bindValue,
      );
      setSceneInstance(next);
      message.success(t('applications.scene.instanceBound'));
    } catch (error: any) {
      message.error(
        error?.message || t('applications.scene.instanceBindFailed'),
      );
    } finally {
      setBinding(false);
    }
  };

  const instanceOptions = (() => {
    const options = candidates.map((item) => ({
      value: item.id,
      label: `${item.name ?? item.id} (#${item.id})`,
    }));
    if (
      sceneInstance?.instanceId &&
      !candidates.some((item) => item.id === sceneInstance.instanceId)
    ) {
      options.unshift({
        value: sceneInstance.instanceId,
        label: `${sceneInstance.instanceName ?? sceneInstance.instanceId} (#${sceneInstance.instanceId}) · ${t('applications.scene.instanceCurrentMissing')}`,
      });
    }
    return options;
  })();

  const toggleAdvanced = (next: boolean) => {
    if (next) {
      try {
        setConfigText(
          JSON.stringify(
            JSON.parse(buildConfig(form.getFieldsValue())),
            null,
            2,
          ),
        );
      } catch {
        setConfigText(sceneConfigTemplate(sceneType));
      }
    } else {
      try {
        form.setFieldsValue(configToForm(configText));
      } catch {
        message.error(t('applications.scene.invalid'));
        return;
      }
    }
    setAdvanced(next);
  };

  const parseCapabilityRows = (json?: string | null): CapabilityRow[] => {
    if (!json?.trim()) return [];
    try {
      const parsed = JSON.parse(json);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item) => ({
        type: String(item?.type ?? '').toLowerCase() || undefined,
        key: item?.key ? String(item.key) : undefined,
        id: item?.id ? Number(item.id) : undefined,
      }));
    } catch {
      return [];
    }
  };

  const openTemplateEditor = () => {
    templateForm.setFieldsValue({
      systemPrompt: sceneInstance?.systemPrompt ?? '',
      capabilities: parseCapabilityRows(sceneInstance?.capabilitySpecs),
      instanceConfig: sceneInstance?.instanceConfig ?? '',
      templateInstanceId: sceneInstance?.templateInstanceId ?? undefined,
    });
    setTemplateOpen(true);
  };

  const saveTemplate = async () => {
    if (!scene?.id) return;
    const values = await templateForm.validateFields();
    const rows = (values.capabilities ?? []) as CapabilityRow[];
    const specs = rows
      .filter((row) => row?.type && (row.key || row.id))
      .map((row) => {
        const item: Record<string, unknown> = {
          type: String(row.type).toLowerCase(),
        };
        if (row.key) item.key = String(row.key).trim();
        if (row.id) item.id = Number(row.id);
        return item;
      });
    let instanceConfig = '';
    if (String(values.instanceConfig ?? '').trim()) {
      try {
        const parsed = JSON.parse(String(values.instanceConfig));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          message.error(t('applications.scene.template.instanceConfigInvalid'));
          return;
        }
        instanceConfig = JSON.stringify(parsed);
      } catch {
        message.error(t('applications.scene.template.instanceConfigInvalid'));
        return;
      }
    }
    setTemplateSaving(true);
    try {
      await applicationManageApi.saveSceneInstanceTemplate(
        scene.applicationId,
        scene.id,
        {
          systemPrompt: String(values.systemPrompt ?? ''),
          capabilitySpecs: specs.length ? JSON.stringify(specs) : '',
          instanceConfig,
          templateInstanceId: values.templateInstanceId ?? null,
        },
      );
      message.success(t('applications.scene.template.saved'));
      setTemplateOpen(false);
      await loadSceneInstance();
    } catch (error: any) {
      message.error(
        error?.message ?? t('applications.scene.template.saveFailed'),
      );
    } finally {
      setTemplateSaving(false);
    }
  };

  const repairInstance = async () => {
    if (!scene?.id) return;
    setRepairing(true);
    try {
      const result = await applicationManageApi.repairSceneInstance(
        scene.applicationId,
        scene.id,
      );
      if (result?.status === 'REPAIRED') {
        message.success(t('applications.scene.template.repaired'));
        await loadSceneInstance();
      } else if (result?.status === 'FAILED') {
        message.error(
          result?.message || t('applications.scene.template.repairFailed'),
        );
      } else {
        message.warning(
          result?.message || t('applications.scene.template.repairSkipped'),
        );
      }
    } catch (error: any) {
      message.error(
        error?.message ?? t('applications.scene.template.repairFailed'),
      );
    } finally {
      setRepairing(false);
    }
  };

  const typeChanged = (value: string) => {
    const template = sceneConfigTemplate(value);
    setConfigText(template);
    form.setFieldsValue(configToForm(template));
  };

  return (
    <>
      <Modal
        open={open}
        title={t(
          scene ? 'applications.scene.edit' : 'applications.scene.create',
        )}
        width={760}
        okText={t('applications.save')}
        confirmLoading={saving}
        onOk={() => void submit()}
        onCancel={onClose}
        destroyOnHidden
        footer={(_, { OkBtn, CancelBtn }) => (
          <Space>
            {canValidate ? (
              <Button onClick={() => void validate()}>
                {t('applications.scene.validate')}
              </Button>
            ) : null}
            <Button
              onClick={() => {
                const template = sceneConfigTemplate(sceneType);
                setConfigText(template);
                form.setFieldsValue(configToForm(template));
              }}
            >
              {t('applications.scene.generate')}
            </Button>
            <CancelBtn />
            <OkBtn />
          </Space>
        )}
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="sceneKey"
                label={t('applications.scene.key')}
                rules={[
                  { required: true },
                  {
                    pattern: /^[a-z][a-z0-9-]{0,63}$/,
                    message: '^[a-z][a-z0-9-]{0,63}$',
                  },
                ]}
              >
                <Input disabled={Boolean(scene)} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="name" label={t('applications.scene.name')}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sceneType"
                label={t('applications.scene.type')}
                rules={[{ required: true }]}
              >
                <Select
                  options={SCENE_TYPE_OPTIONS.map((item) => ({
                    value: item.value,
                    label: t(item.labelKey),
                  }))}
                  onChange={typeChanged}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="sortOrder" label={t('applications.scene.sort')}>
                <InputNumber min={1} max={9999} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="status" label={t('applications.scene.status')}>
                <Select
                  options={[
                    {
                      value: APPLICATION_STATUS.ACTIVE,
                      label: t('applications.status.active'),
                    },
                    {
                      value: APPLICATION_STATUS.DISABLED,
                      label: t('applications.status.disabled'),
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label={t('applications.field.remark')}>
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>

          <Space style={{ marginBottom: 12 }}>
            <Switch checked={advanced} onChange={toggleAdvanced} />
            <span>
              {advanced
                ? t('applications.scene.jsonMode')
                : t('applications.scene.formMode')}
            </span>
          </Space>

          {advanced ? (
            <Form.Item label={t('applications.scene.config')}>
              <Input.TextArea
                rows={12}
                value={configText}
                onChange={(event) => setConfigText(event.target.value)}
              />
            </Form.Item>
          ) : (
            <>
              {sceneType === APPLICATION_SCENE_TYPE.CHAT ? (
                <Row gutter={16}>
                  <Col span={24}>
                    <Alert
                      type="info"
                      showIcon
                      style={{ marginBottom: 12 }}
                      title={t('applications.scene.chatHint')}
                    />
                    {scene?.id ? (
                      <Descriptions
                        size="small"
                        bordered
                        column={2}
                        style={{ marginBottom: 12 }}
                      >
                        <Descriptions.Item
                          label={t('applications.scene.instance')}
                          span={2}
                        >
                          {instanceLoading
                            ? '...'
                            : sceneInstance
                              ? `${sceneInstance.instanceName ?? ''} (#${sceneInstance.instanceId})`
                              : '-'}
                        </Descriptions.Item>
                        <Descriptions.Item
                          label={t('applications.scene.instanceScope')}
                        >
                          {sceneInstance
                            ? t(
                                `applications.scene.instanceScope.${String(sceneInstance.ownerScope).toLowerCase()}`,
                              )
                            : '-'}
                        </Descriptions.Item>
                        <Descriptions.Item
                          label={t('applications.scene.instanceRoute')}
                        >
                          {sceneInstance?.modelName
                            ? `${sceneInstance.providerName ?? ''} / ${sceneInstance.modelName}`
                            : '-'}
                        </Descriptions.Item>
                        {canBindInstance ? (
                          <Descriptions.Item
                            label={t('applications.scene.instanceBind')}
                            span={2}
                          >
                            <Space>
                              <Select
                                showSearch
                                optionFilterProp="label"
                                style={{ width: 320 }}
                                value={bindValue}
                                onChange={setBindValue}
                                placeholder={t(
                                  'applications.scene.instanceBindPlaceholder',
                                )}
                                notFoundContent={t(
                                  'applications.scene.instanceCandidateEmpty',
                                )}
                                options={instanceOptions}
                              />
                              <Button
                                loading={binding}
                                disabled={
                                  !bindValue ||
                                  bindValue === sceneInstance?.instanceId
                                }
                                onClick={() => void bindInstance()}
                              >
                                {t('applications.scene.instanceBindAction')}
                              </Button>
                            </Space>
                          </Descriptions.Item>
                        ) : null}
                        {canBindInstance ? (
                          <Descriptions.Item
                            label={t('applications.scene.template.title')}
                            span={2}
                          >
                            <Space>
                              <Button onClick={openTemplateEditor}>
                                {t('applications.scene.template.edit')}
                              </Button>
                              <Button
                                loading={repairing}
                                onClick={() => void repairInstance()}
                              >
                                {t('applications.scene.template.repair')}
                              </Button>
                            </Space>
                          </Descriptions.Item>
                        ) : null}
                      </Descriptions>
                    ) : (
                      <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12 }}
                        title={t('applications.scene.instanceAutoCreate')}
                      />
                    )}
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="welcomeKey"
                      label={t('applications.scene.welcomeKey')}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                </Row>
              ) : null}
              {sceneType === APPLICATION_SCENE_TYPE.PAGE ? (
                <Form.Item
                  name="schemaText"
                  label={t('applications.scene.pageSchema')}
                  rules={[{ required: true }]}
                >
                  <Input.TextArea rows={8} />
                </Form.Item>
              ) : null}
              {sceneType === APPLICATION_SCENE_TYPE.PERIODIC ? (
                <Row gutter={16}>
                  <Col span={8}>
                    <Form.Item
                      name="enabled"
                      label={t('applications.scene.enabled')}
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="cron"
                      label={t('applications.scene.cron')}
                      rules={[{ required: true }]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="timezone"
                      label={t('applications.scene.timezone')}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="runAsUserId"
                      label={t('applications.scene.runAsUserId')}
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="runMode"
                      label={t('applications.scene.runMode')}
                    >
                      <Select
                        options={RUN_MODE_OPTIONS.map((item) => ({
                          value: item.value,
                          label: t(item.labelKey),
                        }))}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              ) : null}
              {sceneType === APPLICATION_SCENE_TYPE.QA ? (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 12 }}
                  title={t('applications.scene.qaHint')}
                />
              ) : null}
              {sceneType === APPLICATION_SCENE_TYPE.ACTION ? (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 12 }}
                  title={t('applications.scene.actionHint')}
                />
              ) : null}
              {sceneType !== APPLICATION_SCENE_TYPE.CHAT ? (
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item
                      name="welcomeKey"
                      label={t('applications.scene.welcomeKey')}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="contextScopes"
                      label={t('applications.scene.contextScopes')}
                    >
                      <Select mode="tags" />
                    </Form.Item>
                  </Col>
                </Row>
              ) : null}
              <Form.Item
                name="suggestionKeys"
                label={t('applications.scene.suggestionKeys')}
              >
                <Select mode="tags" />
              </Form.Item>
            </>
          )}

          {validation ? (
            <Space
              orientation="vertical"
              style={{ width: '100%', marginTop: 12 }}
            >
              <Alert
                type={validation.valid ? 'success' : 'error'}
                showIcon
                title={
                  validation.valid
                    ? t('applications.scene.valid')
                    : t('applications.scene.invalid')
                }
                description={[
                  ...validation.errors,
                  ...validation.warnings,
                ].join('; ')}
              />
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {JSON.stringify(validation.resolved, null, 2)}
              </pre>
            </Space>
          ) : null}
        </Form>
      </Modal>
      <Modal
        open={templateOpen}
        title={t('applications.scene.template.title')}
        width={720}
        okText={t('applications.save')}
        confirmLoading={templateSaving}
        onOk={() => void saveTemplate()}
        onCancel={() => setTemplateOpen(false)}
        destroyOnHidden
      >
        <Form form={templateForm} layout="vertical">
          <Form.Item
            name="systemPrompt"
            label={t('applications.scene.template.systemPrompt')}
            extra={t('applications.scene.template.systemPromptHint')}
          >
            <Input.TextArea rows={6} maxLength={20000} />
          </Form.Item>
          <Form.Item
            label={t('applications.scene.template.capabilities')}
            extra={t('applications.scene.template.capabilitiesHint')}
          >
            <Form.List name="capabilities">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name, ...restField }) => (
                    <Row gutter={8} key={key} align="top">
                      <Col span={6}>
                        <Form.Item
                          {...restField}
                          name={[name, 'type']}
                          rules={[{ required: true }]}
                          style={{ marginBottom: 8 }}
                        >
                          <Select
                            options={[
                              { value: 'mcp', label: 'mcp' },
                              { value: 'mcp_hub', label: 'mcp_hub' },
                              { value: 'builtin', label: 'builtin' },
                              { value: 'cli', label: 'cli' },
                              { value: 'skill', label: 'skill' },
                            ]}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={9}>
                        <Form.Item
                          {...restField}
                          name={[name, 'key']}
                          style={{ marginBottom: 8 }}
                        >
                          <Input
                            maxLength={64}
                            placeholder={t('applications.mcp.keyPlaceholder')}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={7}>
                        <Form.Item
                          {...restField}
                          name={[name, 'id']}
                          style={{ marginBottom: 8 }}
                        >
                          <InputNumber
                            min={1}
                            style={{ width: '100%' }}
                            placeholder={t(
                              'applications.scene.template.idPlaceholder',
                            )}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={2}>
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
                    onClick={() => add({ type: 'mcp' })}
                  >
                    {t('applications.scene.template.addCapability')}
                  </Button>
                </>
              )}
            </Form.List>
          </Form.Item>
          <Form.Item
            name="instanceConfig"
            label={t('applications.scene.template.instanceConfig')}
            extra={t('applications.scene.template.instanceConfigHint')}
          >
            <Input.TextArea rows={3} placeholder="{}" />
          </Form.Item>
          <Form.Item
            name="templateInstanceId"
            label={t('applications.scene.template.templateInstanceId')}
            extra={t('applications.scene.template.templateInstanceIdHint')}
          >
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

function configToForm(configText: string): Record<string, unknown> {
  const config = parseJsonObject(configText);
  const schema = config.schema ?? config;
  return {
    welcomeKey: config.welcomeKey,
    suggestionKeys: asStringList(config.suggestionKeys),
    contextScopes: asStringList(config.contextScopes),
    schemaText: JSON.stringify(schema ?? {}, null, 2),
    enabled: Boolean(config.enabled),
    cron: config.cron ?? '0 0 9 * * MON-FRI',
    timezone: config.timezone ?? 'Asia/Shanghai',
    runAsUserId: config.runAsUserId,
    runMode: config.runMode ?? 'READ_ONLY',
  };
}
