import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd';
import { useEffect, useState } from 'react';
import {
  APPLICATION_STATUS,
  SCENE_TYPE,
  SCENE_TYPE_OPTIONS,
} from '@/constants/status';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import {
  APPLICATION_STATUS_OPTIONS,
  buildScenePayload,
  DEFAULT_SORT_ORDER,
  FIELD_LIMITS,
  isValidConfigJson,
  SCENE_KEY_PATTERN,
  sceneConfigTemplate,
  sceneTypeLabelKey,
  statusValueLabelKey,
} from './model';
import type {
  ApplicationSceneValidationVO,
  ApplicationSceneVO,
  SceneFormValues,
} from './types';

interface SceneFormModalProps {
  open: boolean;
  appId: number;
  scene: ApplicationSceneVO | null;
  onClose: () => void;
  onSaved: () => void;
}

export function SceneFormModal({
  open,
  appId,
  scene,
  onClose,
  onSaved,
}: SceneFormModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] =
    useState<ApplicationSceneValidationVO | null>(null);
  const watchedSceneType = Form.useWatch('sceneType', form) as
    | string
    | undefined;
  const currentSceneType =
    watchedSceneType || scene?.sceneType || SCENE_TYPE.CHAT;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setValidation(null);
    const initialType = scene?.sceneType || SCENE_TYPE.CHAT;
    form.setFieldsValue({
      sceneKey: scene?.sceneKey,
      name: scene?.name,
      description: scene?.description,
      sceneType: initialType,
      sortOrder: scene?.sortOrder ?? DEFAULT_SORT_ORDER,
      status: scene?.status || APPLICATION_STATUS.ACTIVE,
      remark: scene?.remark,
      config: scene?.config ?? sceneConfigTemplate(initialType),
    });
  }, [form, open, scene]);

  const generateTemplate = () => {
    form.setFieldsValue({ config: sceneConfigTemplate(currentSceneType) });
    setValidation(null);
  };

  const validateDraft = async () => {
    const values = form.getFieldsValue() as Partial<SceneFormValues>;
    const config = values.config?.trim();
    if (!isValidConfigJson(config)) {
      message.error(intl.formatMessage({ id: 'apps.configInvalid' }));
      return;
    }
    setValidating(true);
    try {
      const result = (await applicationApi.validateSceneDraft(appId, {
        sceneType: values.sceneType || currentSceneType,
        config: config || undefined,
      })) as ApplicationSceneValidationVO | null;
      setValidation(result ?? null);
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'apps.sceneValidationFailed' }),
        ),
      );
    } finally {
      setValidating(false);
    }
  };

  const submit = async () => {
    try {
      const values = (await form.validateFields()) as SceneFormValues;
      if (!isValidConfigJson(values.config)) {
        message.error(intl.formatMessage({ id: 'apps.configInvalid' }));
        return;
      }
      const payload = buildScenePayload(values, scene);
      setSaving(true);
      if (scene) {
        await applicationApi.manageUpdateScene(scene.id, payload);
      } else {
        await applicationApi.manageCreateScene(appId, payload);
      }
      message.success(intl.formatMessage({ id: 'apps.saved' }));
      onSaved();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(error, intl.formatMessage({ id: 'apps.saveFailed' })),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const errors = validation?.errors ?? [];
  const warnings = validation?.warnings ?? [];
  const resolved = validation?.resolved;
  const hasResolved = Boolean(resolved && Object.keys(resolved).length);

  return (
    <Modal
      className="app-scene-form-modal c-end-form-modal"
      open={open}
      title={intl.formatMessage({
        id: scene ? 'apps.editScene' : 'apps.createScene',
      })}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'apps.save' })}
      cancelText={intl.formatMessage({ id: 'apps.cancel' })}
      width={680}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        <div className="form-grid two">
          <Form.Item
            name="sceneKey"
            label={intl.formatMessage({ id: 'apps.sceneKey' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
              {
                pattern: SCENE_KEY_PATTERN,
                message: intl.formatMessage({ id: 'apps.keyRule' }),
              },
            ]}
          >
            <Input
              maxLength={FIELD_LIMITS.sceneKey}
              disabled={Boolean(scene)}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'common.name' })}
          >
            <Input maxLength={FIELD_LIMITS.sceneName} />
          </Form.Item>
        </div>

        <div className="form-grid three">
          <Form.Item
            name="sceneType"
            label={intl.formatMessage({ id: 'common.type' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
            ]}
          >
            <Select
              onChange={(next: string) => {
                if (!scene) {
                  form.setFieldsValue({ config: sceneConfigTemplate(next) });
                }
                setValidation(null);
              }}
              options={SCENE_TYPE_OPTIONS.map((item) => ({
                value: item,
                label: intl.formatMessage({ id: sceneTypeLabelKey(item) }),
              }))}
            />
          </Form.Item>
          <Form.Item
            name="sortOrder"
            label={intl.formatMessage({ id: 'apps.sortOrder' })}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="status"
            label={intl.formatMessage({ id: 'common.status' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'apps.fieldRequired' }),
              },
            ]}
          >
            <Select
              options={APPLICATION_STATUS_OPTIONS.map((item) => ({
                value: item,
                label: intl.formatMessage({ id: statusValueLabelKey(item) }),
              }))}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="description"
          label={intl.formatMessage({ id: 'common.description' })}
        >
          <Input.TextArea rows={2} maxLength={FIELD_LIMITS.sceneDescription} />
        </Form.Item>

        <Form.Item
          name="remark"
          label={intl.formatMessage({ id: 'apps.remark' })}
        >
          <Input maxLength={FIELD_LIMITS.remark} />
        </Form.Item>

        <div className="inline-actions" style={{ marginBottom: 12 }}>
          <Button size="small" onClick={generateTemplate}>
            {intl.formatMessage({ id: 'apps.sceneGenerateTemplate' })}
          </Button>
          <Button
            size="small"
            loading={validating}
            onClick={() => void validateDraft()}
          >
            {intl.formatMessage({ id: 'apps.validateScene' })}
          </Button>
        </div>

        <Form.Item
          name="config"
          label={intl.formatMessage({ id: 'apps.config' })}
          rules={[
            {
              validator: async (_: unknown, value?: string) => {
                if (!isValidConfigJson(value)) {
                  throw new Error(
                    intl.formatMessage({ id: 'apps.configInvalid' }),
                  );
                }
              },
            },
          ]}
        >
          <Input.TextArea rows={8} className="mono-input" />
        </Form.Item>

        {validation ? (
          <>
            <Alert
              type={validation.valid ? 'success' : 'error'}
              showIcon
              title={intl.formatMessage({
                id: validation.valid ? 'apps.sceneValid' : 'apps.sceneInvalid',
              })}
              description={
                !validation.valid && errors.length
                  ? errors.join('; ')
                  : undefined
              }
            />
            {warnings.length ? (
              <Alert
                type="warning"
                showIcon
                title={intl.formatMessage({ id: 'apps.sceneWarnings' })}
                description={warnings.join('; ')}
              />
            ) : null}
            {hasResolved && resolved ? (
              <>
                <div className="section-title">
                  {intl.formatMessage({ id: 'apps.sceneResolved' })}
                </div>
                <pre className="code-output">
                  {JSON.stringify(resolved, null, 2)}
                </pre>
              </>
            ) : null}
          </>
        ) : null}
      </Form>
    </Modal>
  );
}
