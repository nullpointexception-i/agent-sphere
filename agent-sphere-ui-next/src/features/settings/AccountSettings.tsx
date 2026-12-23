import {
  ApartmentOutlined,
  ControlOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Form, Input, Select } from 'antd';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { ACTIVE_INPUT_MODE, TENANT_STATUS } from '@/constants/status';
import { TENANT_DEFAULT_NAME_IDS } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { authApi, tenantApi } from '@/services/agentSphere/auth';
import { toErrorMessage } from '@/services/http';
import { localizedKnownText } from '@/utils/i18nDefaults';
import './accountSettings.css';

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

interface SettingsCardProps {
  icon: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}

function SettingsCard({
  icon,
  title,
  description,
  children,
}: SettingsCardProps) {
  return (
    <section className="account-card">
      <header className="account-card-head">
        <span className="account-card-icon" aria-hidden="true">
          {icon}
        </span>
        <div className="account-card-heading">
          <h4>{title}</h4>
          {description ? <p>{description}</p> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

export function AccountSettings({ onClose }: { onClose: () => void }) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const { user, refreshUser, switchTenant, switchingTenant, logout } =
    useAuth();
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatar, setAvatar] = useState<string>(user?.avatar || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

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
    try {
      await switchTenant(tenantId);
      message.success(intl.formatMessage({ id: 'account.tenantSwitched' }));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'account.tenantSwitchFailed' }),
        ),
      );
    }
  };

  const logoutAllSessions = async () => {
    setLoggingOutAll(true);
    try {
      await authApi.logoutAll();
      message.success(intl.formatMessage({ id: 'account.loggedOutAll' }));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    } finally {
      setLoggingOutAll(false);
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
  const displayName = user?.displayName || user?.username || '-';
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || '-';
  const tenants = tenantsQuery.data || [];

  return (
    <div className="account-settings">
      <div className="account-settings-head">
        <h3>{intl.formatMessage({ id: 'settings.account' })}</h3>
        <p>{intl.formatMessage({ id: 'settings.accountDesc' })}</p>
      </div>

      <SettingsCard
        icon={<UserOutlined />}
        title={intl.formatMessage({ id: 'account.profile' })}
        description={intl.formatMessage({ id: 'account.profileDesc' })}
      >
        <div className="account-identity">
          <span className="account-avatar" aria-hidden="true">
            {avatar ? <img src={avatar} alt="" /> : avatarInitial}
          </span>
          <div className="account-identity-main">
            <span className="account-identity-name">{displayName}</span>
            <span className="account-identity-sub">
              {user?.username || '-'}
            </span>
          </div>
          <div className="account-avatar-actions">
            <Button
              icon={<UploadOutlined />}
              onClick={() => avatarInputRef.current?.click()}
            >
              {intl.formatMessage({ id: 'account.changeAvatar' })}
            </Button>
            <span className="account-avatar-hint">
              {intl.formatMessage({ id: 'account.avatarHint' })}
            </span>
            <input
              ref={avatarInputRef}
              className="account-avatar-input"
              type="file"
              accept="image/*"
              aria-label={intl.formatMessage({ id: 'account.changeAvatar' })}
              onChange={(event) => {
                onAvatarFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="account-meta-grid">
          <div className="account-meta-item">
            <span className="account-meta-label">
              {intl.formatMessage({ id: 'account.username' })}
            </span>
            <span className="account-meta-value">{user?.username || '-'}</span>
          </div>
          <div className="account-meta-item">
            <span className="account-meta-label">
              {intl.formatMessage({ id: 'account.tenant' })}
            </span>
            <span className="account-meta-value">
              {localizedKnownText(
                intl,
                user?.currentTenantName,
                TENANT_DEFAULT_NAME_IDS,
              ) || '-'}
            </span>
          </div>
          <div className="account-meta-item">
            <span className="account-meta-label">
              {intl.formatMessage({ id: 'account.roles' })}
            </span>
            <span className="account-meta-value">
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

        <Form form={profileForm} layout="vertical" className="account-form">
          <div className="account-form-grid two">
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
                  message: intl.formatMessage({
                    id: 'account.englishNameRule',
                  }),
                },
              ]}
            >
              <Input maxLength={64} />
            </Form.Item>
          </div>
          <div className="account-form-actions">
            <Button
              type="primary"
              loading={savingProfile}
              disabled={savingProfile}
              onClick={() => void submitProfile()}
            >
              {intl.formatMessage({ id: 'account.saveProfile' })}
            </Button>
          </div>
        </Form>
      </SettingsCard>

      <SettingsCard
        icon={<ControlOutlined />}
        title={intl.formatMessage({ id: 'account.preferences' })}
        description={intl.formatMessage({ id: 'account.preferencesDesc' })}
      >
        <div className="account-setting-row">
          <div className="account-setting-copy">
            <span className="account-setting-title">
              {intl.formatMessage({ id: 'account.activeInputPreference' })}
            </span>
            <span className="account-setting-desc">
              {intl.formatMessage(
                { id: 'account.defaultMode' },
                { mode: defaultMode },
              )}
            </span>
          </div>
          <Select
            className="account-select"
            loading={preferencesQuery.isLoading || savingPreference}
            disabled={preferencesQuery.isLoading || savingPreference}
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
      </SettingsCard>

      <SettingsCard
        icon={<ApartmentOutlined />}
        title={intl.formatMessage({ id: 'account.tenants' })}
        description={intl.formatMessage({ id: 'account.tenantsDesc' })}
      >
        {tenantsQuery.isLoading ? (
          <div className="account-empty">
            {intl.formatMessage({ id: 'common.loading' })}
          </div>
        ) : tenants.length ? (
          <div className="account-tenant-list">
            {tenants.map((tenant: any) => (
              <div className="account-tenant-row" key={tenant.tenantId}>
                <div className="account-tenant-main">
                  <span className="account-tenant-name">
                    {localizedKnownText(
                      intl,
                      tenant.tenantName,
                      TENANT_DEFAULT_NAME_IDS,
                    )}
                  </span>
                  <span className="account-tenant-meta">
                    {tenant.tenantCode}
                    {tenant.tenantStatus &&
                    tenant.tenantStatus !== TENANT_STATUS.ACTIVE
                      ? ` · ${intl.formatMessage({
                          id: `status.value.${tenant.tenantStatus}`,
                        })}`
                      : ''}
                  </span>
                </div>
                <div className="account-tenant-action">
                  {tenant.isCurrent ? (
                    <TagPill tone="green">
                      {intl.formatMessage({ id: 'account.currentTenant' })}
                    </TagPill>
                  ) : (
                    <Button
                      loading={switchingTenant}
                      disabled={
                        switchingTenant ||
                        tenant.tenantStatus !== TENANT_STATUS.ACTIVE
                      }
                      onClick={() => void changeTenant(tenant.tenantId)}
                    >
                      {intl.formatMessage({ id: 'account.switchTenant' })}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="account-empty">
            {intl.formatMessage({ id: 'common.empty' })}
          </div>
        )}
      </SettingsCard>

      <SettingsCard
        icon={<LockOutlined />}
        title={intl.formatMessage({ id: 'account.changePassword' })}
        description={intl.formatMessage({ id: 'account.changePasswordDesc' })}
      >
        <Form form={passwordForm} layout="vertical" className="account-form">
          <div className="account-form-grid three">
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
          <div className="account-form-actions">
            <Button
              type="primary"
              loading={savingPassword}
              disabled={savingPassword}
              onClick={() => void submitPassword()}
            >
              {intl.formatMessage({ id: 'account.updatePassword' })}
            </Button>
          </div>
        </Form>
      </SettingsCard>

      <SettingsCard
        icon={<SafetyCertificateOutlined />}
        title={intl.formatMessage({ id: 'account.security' })}
        description={intl.formatMessage({ id: 'account.securityDesc' })}
      >
        <div className="account-action-list">
          <div className="account-action-row">
            <span className="account-action-copy">
              {intl.formatMessage({ id: 'account.logoutAllDesc' })}
            </span>
            <div className="account-action-buttons">
              <Button
                loading={loggingOutAll}
                disabled={loggingOutAll}
                onClick={() => void logoutAllSessions()}
              >
                {intl.formatMessage({ id: 'account.logoutAll' })}
              </Button>
            </div>
          </div>
          <div className="account-action-row">
            <span className="account-action-copy">
              {intl.formatMessage({ id: 'account.logoutDesc' })}
            </span>
            <div className="account-action-buttons">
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
          </div>
        </div>
      </SettingsCard>
    </div>
  );
}
