import { useQuery } from '@tanstack/react-query';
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
import { useEffect, useMemo } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import {
  COMPLETION_PROTOCOL_OPTIONS,
  REASONING_SETTING,
} from '@/constants/status';
import { ENGLISH_LOCALE } from '@/features/settings/capabilities/capabilities.constants';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import { groupOptionsByProvider } from '@/utils/optionGroups';
import {
  MODAL_WIDTH,
  MODELS_VIEW,
  type ModelsView,
  REASONING_LEVEL_OPTIONS,
  ROUTE_FORM_LIMITS,
} from '../models.constants';
import {
  buildCompanyOptions,
  buildRouteFormInitialValues,
  buildRoutePayload,
  filterFallbackOptions,
  type ModelOption,
  type ModelRouteRecord,
  type RouteFormValues,
} from '../modelsModel';

export interface RouteFormModalProps {
  open: boolean;
  route?: ModelRouteRecord | null;
  mode: ModelsView;
  scope: string;
  providerOptions: ModelOption[];
  routeOptions: ModelOption[];
  readOnly?: boolean;
  onCancel: () => void;
  onSuccess: () => void;
}

export function RouteFormModal({
  open,
  route,
  mode,
  scope,
  providerOptions,
  routeOptions,
  readOnly = false,
  onCancel,
  onSuccess,
}: RouteFormModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();
  const tenantId = useTenantId();

  const companiesQuery = useQuery({
    queryKey: settingsQueryKeys.modelCompanies(tenantId),
    queryFn: () => modelApi.companies(),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(buildRouteFormInitialValues(route));
  }, [form, open, route]);

  const submit = async () => {
    if (readOnly) return;
    try {
      const values = (await form.validateFields()) as RouteFormValues;
      const payload = buildRoutePayload(values);
      if (route) {
        await modelApi.updateRoute(route.id, payload);
      } else {
        await modelApi.createRoute(payload);
      }
      message.success(intl.formatMessage({ id: 'settings.saved' }));
      onSuccess();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
    }
  };

  const scopeHintKey =
    mode === MODELS_VIEW.SHARED
      ? 'settingsModels.routeScopeHint.shared'
      : 'settingsModels.routeScopeHint.personal';
  const companyOptions = buildCompanyOptions(
    companiesQuery.data,
    intl.locale === ENGLISH_LOCALE,
  );
  const fallbackOptions = useMemo(
    () =>
      groupOptionsByProvider(
        filterFallbackOptions(routeOptions, route?.id),
        intl.formatMessage({ id: 'models.unknownProvider' }),
      ),
    [intl, route?.id, routeOptions],
  );

  return (
    <Modal
      className="c-end-form-modal route-form-modal"
      open={open}
      title={intl.formatMessage({
        id: route ? 'settings.editRoute' : 'settings.createRoute',
      })}
      onCancel={onCancel}
      onOk={() => void submit()}
      okButtonProps={{ disabled: readOnly }}
      width={MODAL_WIDTH.ROUTE_FORM}
      destroyOnHidden
    >
      <div className="inline-actions models-modal-hint">
        <ResourceScopeBadge scope={scope} />
        <span className="faint">
          {intl.formatMessage({ id: scopeHintKey })}
        </span>
      </div>
      <Form form={form} layout="vertical" disabled={readOnly}>
        <div className="form-grid two">
          <Form.Item
            name="providerId"
            label={intl.formatMessage({ id: 'models.provider' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Select
              options={providerOptions}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item
            name="modelName"
            label={intl.formatMessage({ id: 'models.model' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Input maxLength={ROUTE_FORM_LIMITS.MODEL_NAME_MAX} />
          </Form.Item>
        </div>
        <Form.Item
          name="company"
          label={intl.formatMessage({ id: 'models.company' })}
        >
          <Select
            options={companyOptions}
            placeholder={intl.formatMessage({ id: 'models.companyDefault' })}
            showSearch
            optionFilterProp="label"
          />
        </Form.Item>
        <div className="form-grid two">
          <Form.Item
            name="maxInputTokens"
            label={intl.formatMessage({ id: 'models.maxInputK' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <InputNumber
              min={ROUTE_FORM_LIMITS.TOKEN_MIN}
              className="models-number-input"
            />
          </Form.Item>
          <Form.Item
            name="maxOutputTokens"
            label={intl.formatMessage({ id: 'models.maxOutputK' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <InputNumber
              min={ROUTE_FORM_LIMITS.TOKEN_MIN}
              className="models-number-input"
            />
          </Form.Item>
        </div>
        <div className="form-grid two">
          <Form.Item
            name="weight"
            label={intl.formatMessage({ id: 'models.weight' })}
          >
            <InputNumber
              min={ROUTE_FORM_LIMITS.WEIGHT_MIN}
              max={ROUTE_FORM_LIMITS.WEIGHT_MAX}
              className="models-number-input"
            />
          </Form.Item>
          <Form.Item
            name="fallbackIds"
            label={intl.formatMessage({ id: 'models.fallbacks' })}
          >
            <Select mode="multiple" allowClear options={fallbackOptions} />
          </Form.Item>
        </div>
        <div className="form-grid two">
          <Form.Item
            name="completionProtocol"
            label={intl.formatMessage({ id: 'models.protocol' })}
          >
            <Select
              options={COMPLETION_PROTOCOL_OPTIONS.map((item) => ({
                value: item,
                label: intl.formatMessage({ id: `models.protocol.${item}` }),
              }))}
            />
          </Form.Item>
          <Form.Item
            name="reasoningSetting"
            label={intl.formatMessage({ id: 'models.reasoning' })}
          >
            <Select
              options={[
                REASONING_SETTING.INHERIT,
                REASONING_SETTING.ENABLED,
                REASONING_SETTING.DISABLED,
              ].map((item) => ({
                value: item,
                label: intl.formatMessage({ id: `models.reasoning.${item}` }),
              }))}
            />
          </Form.Item>
        </div>
        <Form.Item
          noStyle
          shouldUpdate={(prev, next) =>
            prev.reasoningSetting !== next.reasoningSetting
          }
        >
          {({ getFieldValue }) =>
            getFieldValue('reasoningSetting') === REASONING_SETTING.ENABLED ? (
              <div className="form-grid two">
                <Form.Item
                  name="reasoningLevels"
                  label={intl.formatMessage({ id: 'models.reasoningLevels' })}
                >
                  <Select
                    mode="multiple"
                    options={REASONING_LEVEL_OPTIONS.map((item) => ({
                      value: item,
                      label: item,
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="reasoningAnswerReserveRatio"
                  label={intl.formatMessage({ id: 'models.reasoningReserve' })}
                >
                  <InputNumber
                    min={ROUTE_FORM_LIMITS.REASONING_RESERVE_MIN}
                    max={ROUTE_FORM_LIMITS.REASONING_RESERVE_MAX}
                    step={ROUTE_FORM_LIMITS.REASONING_RESERVE_STEP}
                    className="models-number-input"
                  />
                </Form.Item>
              </div>
            ) : null
          }
        </Form.Item>
        <div className="form-grid two">
          <Form.Item
            name="supportsAttachment"
            label={intl.formatMessage({ id: 'models.attachments' })}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Form.Item
            name="isDefault"
            label={intl.formatMessage({ id: 'models.isDefault' })}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
}
