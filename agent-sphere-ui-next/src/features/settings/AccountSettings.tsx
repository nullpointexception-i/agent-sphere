import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Form, Input, Select } from 'antd';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { ACTIVE_INPUT_MODE, TENANT_STATUS } from '@/constants/status';
import { TENANT_DEFAULT_NAME_IDS } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { authApi, tenantApi } from '@/services/agentSphere/auth';
import { toErrorMessage } from '@/services/http';
import { localizedKnownText } from '@/utils/i18nDefaults';

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export function AccountSettings({ onClose }: { onClose: () => void }) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const { user, refreshUser, switchTenant, logout } = useAuth();
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [avatar, setAvatar] = useState<string>(user?.avatar || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [switchingTenant, setSwitchingTenant] = useState(false);

  const preferencesQuery = useQuery({
    queryKey: ['auth-preferences'],
    queryFn: () => authApi.preferences(),
  });
  const tenantsQuery = useQuery({
    queryKey: ['my-tenants'],
    queryFn: () => tenantApi.mine(),
  });

  useEffect(() => {
    profileForm.setFieldsValue({
      displayName: user?.displayName,
      englishName: user?.englishName,
    });
    setAvatar(user?.avatar || '');
  }, [profileForm, user]);

  const submitProfile = async () => {
    try {
      const values = await profileForm.validateFields();
      setSavingProfile(true);
      const payload: Record<string, string> = {};
      if (values.displayName?.trim())
        payload.displayName = values.displayName.trim();
      if (values.englishName?.trim())
        payload.englishName = values.englishName.trim();
      if (avatar) payload.avatar = avatar;
      await authApi.updateProfile(payload);
      await refreshUser();
      message.success(intl.formatMessage({ id: 'settings.saved' }));
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const submitPassword = async () => {
    try {
      const values = await passwordForm.validateFields();
      setSavingPassword(true);
      await authApi.updatePassword({
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      });
      passwordForm.resetFields();
      message.success(intl.formatMessage({ id: 'account.passwordUpdated' }));
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const savePreference = async (value: string) => {
    setSavingPreference(true);
    try {
      await authApi.updatePreferences(value || null);
      message.success(intl.formatMessage({ id: 'settings.saved' }));
      void preferencesQuery.refetch();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.saveFailed' }),
        ),
      );
    } finally {
      setSavingPreference(false);
    }
  };

  const changeTenant = async (tenantId: number) => {
    setSwitchingTenant(true);
    try {
      await switchTenant(tenantId);
      message.success(intl.formatMessage({ id: 'account.tenantSwitched' }));
      void tenantsQuery.refetch();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'account.tenantSwitchFailed' }),
        ),
      );
    } finally {
      setSwitchingTenant(false);
    }
  };

  const onAvatarFile = (file?: File) => {
    if (!file) return;
    if (file.size > AVATAR_MAX_BYTES) {
      message.error(intl.formatMessage({ id: 'account.avatarTooLarge' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      setAvatar(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(file);
  };

  const effectiveMode = preferencesQuery.data?.activeInputMode || '';
  const defaultMode =
    preferencesQuery.data?.defaultActiveInputMode || ACTIVE_INPUT_MODE.APPEND;

  return (
    <>
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.account' })}</h3>
        <p>{intl.formatMessage({ id: 'settings.accountDesc' })}</p>
      </div>

      <div className="section-title">
        {intl.formatMessage({ id: 'account.profile' })}
      </div>
      <div className="color-card soft">
        <div className="obs-row">
          <span>{intl.formatMessage({ id: 'account.username' })}</span>
          <strong>{user?.username || '-'}</strong>
        </div>
        <div className="obs-row">
          <span>{intl.formatMessage({ id: 'account.tenant' })}</span>
          <strong>
            {localizedKnownText(
              intl,
              user?.currentTenantName,
              TENANT_DEFAULT_NAME_IDS,
            ) || '-'}
          </strong>
        </div>
        <div className="obs-row">
          <span>{intl.formatMessage({ id: 'account.roles' })}</span>
          <span className="inline-actions">
            {(user?.roles || []).length
              ? (user?.roles || []).map((role) => (
                  <TagPill key={role} tone="blue">
                    {role}
                  </TagPill>
                ))
              : '-'}
          </span>
        </div>
      </div>
      <Form form={profileForm} layout="vertical" style={{ marginTop: 12 }}>
        <div className="form-grid two">
          <Form.Item
            name="displayName"
            label={intl.formatMessage({ id: 'account.displayName' })}
            rules={[
              {
                required: true,
                whitespace: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            name="englishName"
            label={intl.formatMessage({ id: 'account.englishName' })}
            rules={[
              {
                pattern: /^[A-Za-z\s]*$/,
                message: intl.formatMessage({ id: 'account.englishNameRule' }),
              },
            ]}
          >
            <Input maxLength={64} />
          </Form.Item>
        </div>
        <Form.Item label={intl.formatMessage({ id: 'account.avatar' })}>
          <div className="inline-actions">
            {avatar ? (
              <img src={avatar} alt="" className="account-avatar-preview" />
            ) : null}
            <input
              type="file"
              accept="image/*"
              onChange={(event) => onAvatarFile(event.target.files?.[0])}
            />
          </div>
        </Form.Item>
        <Button
          type="primary"
          size="small"
          loading={savingProfile}
          onClick={() => void submitProfile()}
        >
          {intl.formatMessage({ id: 'account.saveProfile' })}
        </Button>
      </Form>

      <div className="section-title">
        {intl.formatMessage({ id: 'account.preferences' })}
      </div>
      <div className="color-card soft">
        <div className="obs-row">
          <div>
            <strong>
              {intl.formatMessage({ id: 'account.activeInputPreference' })}
            </strong>
            <div className="faint">
              {intl.formatMessage(
                { id: 'account.defaultMode' },
                { mode: defaultMode },
              )}
            </div>
          </div>
          <Select
            size="small"
            style={{ width: 190 }}
            loading={preferencesQuery.isLoading || savingPreference}
            value={effectiveMode}
            onChange={(value) => void savePreference(value)}
            options={[
              {
                value: '',
                label: intl.formatMessage({ id: 'account.inheritDefault' }),
              },
              {
                value: ACTIVE_INPUT_MODE.APPEND,
                label: intl.formatMessage({ id: 'chat.activeInputModeAppend' }),
              },
              {
                value: ACTIVE_INPUT_MODE.INTERRUPT,
                label: intl.formatMessage({
                  id: 'chat.activeInputModeInterrupt',
                }),
              },
            ]}
          />
        </div>
      </div>

      <div className="section-title">
        {intl.formatMessage({ id: 'account.tenants' })}
      </div>
      <div className="color-card soft">
        {(tenantsQuery.data || []).map((tenant: any) => (
          <div className="obs-row" key={tenant.tenantId}>
            <div>
              <strong>
                {localizedKnownText(
                  intl,
                  tenant.tenantName,
                  TENANT_DEFAULT_NAME_IDS,
                )}
              </strong>
              <div className="faint">
                {tenant.tenantCode}
                {tenant.tenantStatus &&
                tenant.tenantStatus !== TENANT_STATUS.ACTIVE
                  ? ` · ${intl.formatMessage({
                      id: `status.value.${tenant.tenantStatus}`,
                    })}`
                  : ''}
              </div>
            </div>
            {tenant.isCurrent ? (
              <TagPill tone="green">
                {intl.formatMessage({ id: 'account.currentTenant' })}
              </TagPill>
            ) : (
              <Button
                size="small"
                loading={switchingTenant}
                disabled={tenant.tenantStatus !== TENANT_STATUS.ACTIVE}
                onClick={() => void changeTenant(tenant.tenantId)}
              >
                {intl.formatMessage({ id: 'account.switchTenant' })}
              </Button>
            )}
          </div>
        ))}
        {!tenantsQuery.isLoading && !(tenantsQuery.data || []).length ? (
          <div className="empty-block">
            {intl.formatMessage({ id: 'common.empty' })}
          </div>
        ) : null}
      </div>

      <div className="section-title">
        {intl.formatMessage({ id: 'account.changePassword' })}
      </div>
      <Form form={passwordForm} layout="vertical">
        <div className="form-grid three">
          <Form.Item
            name="oldPassword"
            label={intl.formatMessage({ id: 'account.oldPassword' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label={intl.formatMessage({ id: 'account.newPassword' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
              {
                min: 6,
                message: intl.formatMessage({ id: 'account.passwordMin' }),
              },
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label={intl.formatMessage({ id: 'auth.repeatPassword' })}
            dependencies={['newPassword']}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value)
                    return Promise.resolve();
                  return Promise.reject(
                    new Error(
                      intl.formatMessage({ id: 'auth.passwordMismatch' }),
                    ),
                  );
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </div>
        <Button
          type="primary"
          size="small"
          loading={savingPassword}
          onClick={() => void submitPassword()}
        >
          {intl.formatMessage({ id: 'account.updatePassword' })}
        </Button>
      </Form>

      <div className="section-title">
        {intl.formatMessage({ id: 'account.security' })}
      </div>
      <div className="inline-actions">
        <Button
          onClick={async () => {
            try {
              await authApi.logoutAll();
              message.success(
                intl.formatMessage({ id: 'account.loggedOutAll' }),
              );
            } catch (error) {
              message.error(
                toErrorMessage(
                  error,
                  intl.formatMessage({ id: 'settings.actionFailed' }),
                ),
              );
            }
          }}
        >
          {intl.formatMessage({ id: 'account.logoutAll' })}
        </Button>
        <Button
          danger
          onClick={() => {
            onClose();
            void logout();
          }}
        >
          {intl.formatMessage({ id: 'account.logout' })}
        </Button>
      </div>
    </>
  );
}
