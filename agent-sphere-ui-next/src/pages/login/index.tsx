import {
  ApartmentOutlined,
  ArrowRightOutlined,
  LockOutlined,
  LoginOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, setLocale, useIntl, useLocation } from '@umijs/max';
import { Alert, App as AntApp, Button, Input } from 'antd';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import {
  PASSWORD_MIN_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { authApi } from '@/services/agentSphere/auth';
import { toErrorMessage } from '@/services/http';

const SSO_QUERY_OTC = 'otc';
const SSO_QUERY_ERROR = 'error';

const AUTH_LOCALES = ['zh-CN', 'en-US'] as const;

const AUTH_LOCALE_LABEL_KEYS: Record<(typeof AUTH_LOCALES)[number], string> = {
  'zh-CN': 'locale.zh',
  'en-US': 'locale.en',
};

const AUTH_HERO_FEATURES: Array<{
  key: string;
  icon: ReactNode;
  titleId: string;
  descId: string;
}> = [
  {
    key: 'agents',
    icon: <ApartmentOutlined />,
    titleId: 'auth.featureAgentsTitle',
    descId: 'auth.featureAgentsDesc',
  },
  {
    key: 'tools',
    icon: <ThunderboltOutlined />,
    titleId: 'auth.featureToolsTitle',
    descId: 'auth.featureToolsDesc',
  },
  {
    key: 'security',
    icon: <SafetyCertificateOutlined />,
    titleId: 'auth.featureSecurityTitle',
    descId: 'auth.featureSecurityDesc',
  },
];

const AUTH_CAPABILITY_KEYS = [
  'auth.chipMcp',
  'auth.chipSkill',
  'auth.chipAutomation',
  'auth.chipSso',
] as const;

function safeRedirect(raw: string | null): string {
  if (!raw?.startsWith('/') || raw.startsWith('//')) return ROUTES.CHAT;
  return raw;
}

export default function LoginPage() {
  const intl = useIntl();
  const location = useLocation();
  const { login, register, ssoExchange } = useAuth();
  const { message } = AntApp.useApp();
  const isRegister = location.pathname === ROUTES.REGISTER;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ssoLoading, setSsoLoading] = useState<string>();
  const [errorText, setErrorText] = useState('');
  const ssoHandledRef = useRef(false);

  const providersQuery = useQuery({
    queryKey: ['sso-providers'],
    queryFn: () => authApi.ssoProviders(),
    enabled: !isRegister,
  });

  useEffect(() => {
    if (ssoHandledRef.current) return;
    const params = new URLSearchParams(location.search);
    const otc = params.get(SSO_QUERY_OTC);
    const ssoError = params.get(SSO_QUERY_ERROR);
    if (ssoError) {
      ssoHandledRef.current = true;
      setErrorText(ssoError);
      return;
    }
    if (!otc) return;
    ssoHandledRef.current = true;
    setSubmitting(true);
    void (async () => {
      try {
        await ssoExchange(otc);
        const redirect = params.get('redirect');
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`,
        );
        history.replace(safeRedirect(redirect));
      } catch (error) {
        setErrorText(
          toErrorMessage(error, intl.formatMessage({ id: 'auth.ssoFailed' })),
        );
        window.history.replaceState({}, '', window.location.pathname);
      } finally {
        setSubmitting(false);
      }
    })();
  }, [intl, location.search, ssoExchange]);

  const validate = (): boolean => {
    const trimmed = username.trim();
    if (!trimmed) {
      message.warning(intl.formatMessage({ id: 'auth.usernameRequired' }));
      return false;
    }
    if (
      isRegister &&
      (trimmed.length < USERNAME_MIN_LENGTH || !USERNAME_PATTERN.test(trimmed))
    ) {
      message.warning(intl.formatMessage({ id: 'auth.usernameRule' }));
      return false;
    }
    if (!password) {
      message.warning(intl.formatMessage({ id: 'auth.passwordRequired' }));
      return false;
    }
    if (isRegister && password.length < PASSWORD_MIN_LENGTH) {
      message.warning(intl.formatMessage({ id: 'account.passwordMin' }));
      return false;
    }
    if (isRegister && password !== repeatPassword) {
      message.warning(intl.formatMessage({ id: 'auth.passwordMismatch' }));
      return false;
    }
    return true;
  };

  const submit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    setErrorText('');
    try {
      if (isRegister) await register(username.trim(), password, repeatPassword);
      else await login(username.trim(), password);
      const params = new URLSearchParams(location.search);
      history.replace(safeRedirect(params.get('redirect')));
    } catch (error) {
      const fallback = intl.formatMessage({
        id: isRegister ? 'auth.registerFailed' : 'auth.loginFailed',
      });
      const resolved = toErrorMessage(error, fallback);
      setErrorText(resolved);
      message.error(resolved);
    } finally {
      setSubmitting(false);
    }
  };

  const startSso = async (provider: string) => {
    setSsoLoading(provider);
    try {
      const result = await authApi.ssoAuthorize(
        provider,
        `${window.location.origin}${ROUTES.LOGIN}`,
      );
      if (result?.authorizeUrl) {
        window.location.href = result.authorizeUrl;
      } else {
        message.error(intl.formatMessage({ id: 'auth.ssoFailed' }));
      }
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'auth.ssoFailed' })),
      );
    } finally {
      setSsoLoading(undefined);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-showcase">
          <span
            aria-hidden="true"
            className="auth-showcase-orb auth-showcase-orb-one"
          />
          <span
            aria-hidden="true"
            className="auth-showcase-orb auth-showcase-orb-two"
          />
          <span aria-hidden="true" className="auth-showcase-watermark">
            A
          </span>
          <div className="auth-showcase-top">
            <div className="auth-showcase-mark">A</div>
            <div>
              <div className="auth-showcase-name">
                {intl.formatMessage({ id: 'app.name' })}
              </div>
              <div className="auth-showcase-tagline">
                {intl.formatMessage({ id: 'app.tagline' })}
              </div>
            </div>
          </div>
          <div className="auth-hero">
            <span className="auth-hero-badge">
              {intl.formatMessage({ id: 'auth.heroBadge' })}
            </span>
            <h2>{intl.formatMessage({ id: 'auth.heroTitle' })}</h2>
            <p>{intl.formatMessage({ id: 'auth.heroSubtitle' })}</p>
          </div>
          <div className="auth-features">
            {AUTH_HERO_FEATURES.map((feature) => (
              <div className="auth-feature" key={feature.key}>
                <span className="auth-feature-icon">{feature.icon}</span>
                <div className="auth-feature-copy">
                  <strong>{intl.formatMessage({ id: feature.titleId })}</strong>
                  <span className="auth-feature-desc">
                    {intl.formatMessage({ id: feature.descId })}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="auth-showcase-chips">
            {AUTH_CAPABILITY_KEYS.map((key) => (
              <span className="auth-chip" key={key}>
                {intl.formatMessage({ id: key })}
              </span>
            ))}
          </div>
        </aside>
        <section className="auth-panel">
          <div className="auth-panel-top">
            <div className="auth-mobile-brand">
              <div className="brand-mark">A</div>
              <div>
                <div className="brand-name">
                  {intl.formatMessage({ id: 'app.name' })}
                </div>
                <div className="auth-mobile-tagline">
                  {intl.formatMessage({ id: 'app.tagline' })}
                </div>
              </div>
            </div>
            <div className="auth-locale-switch">
              {AUTH_LOCALES.map((locale) => {
                const active = intl.locale === locale;
                return (
                  <button
                    key={locale}
                    type="button"
                    className={active ? 'is-active' : ''}
                    aria-pressed={active}
                    onClick={() => setLocale(locale, false)}
                  >
                    {intl.formatMessage({ id: AUTH_LOCALE_LABEL_KEYS[locale] })}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="auth-panel-body">
            <div className="auth-heading">
              <span className="auth-eyebrow">
                {intl.formatMessage({
                  id: isRegister ? 'auth.registerEyebrow' : 'auth.loginEyebrow',
                })}
              </span>
              <h1>
                {intl.formatMessage({
                  id: isRegister ? 'auth.registerTitle' : 'auth.loginTitle',
                })}
              </h1>
              <p>
                {intl.formatMessage({
                  id: isRegister
                    ? 'auth.registerSubtitle'
                    : 'auth.loginSubtitle',
                })}
              </p>
            </div>
            {errorText ? (
              <Alert
                className="auth-alert"
                type="error"
                showIcon
                message={errorText}
              />
            ) : null}
            <div className="form-stack auth-form">
              <div className="auth-field">
                <label className="field-label" htmlFor="authUsername">
                  {intl.formatMessage({ id: 'auth.username' })}
                </label>
                <Input
                  id="authUsername"
                  prefix={<UserOutlined />}
                  placeholder={intl.formatMessage({
                    id: 'auth.usernamePlaceholder',
                  })}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  onPressEnter={() => void submit()}
                />
              </div>
              <div className="auth-field">
                <label className="field-label" htmlFor="authPassword">
                  {intl.formatMessage({ id: 'auth.password' })}
                </label>
                <Input.Password
                  id="authPassword"
                  prefix={<LockOutlined />}
                  placeholder={intl.formatMessage({
                    id: 'auth.passwordPlaceholder',
                  })}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={
                    isRegister ? 'new-password' : 'current-password'
                  }
                  onPressEnter={() => {
                    if (!isRegister) void submit();
                  }}
                />
              </div>
              {isRegister ? (
                <div className="auth-field">
                  <label className="field-label" htmlFor="authRepeatPassword">
                    {intl.formatMessage({ id: 'auth.repeatPassword' })}
                  </label>
                  <Input.Password
                    id="authRepeatPassword"
                    prefix={<LockOutlined />}
                    placeholder={intl.formatMessage({
                      id: 'auth.repeatPasswordPlaceholder',
                    })}
                    value={repeatPassword}
                    onChange={(event) => setRepeatPassword(event.target.value)}
                    autoComplete="new-password"
                    onPressEnter={() => void submit()}
                  />
                </div>
              ) : null}
              <Button
                type="primary"
                block
                className="auth-submit"
                loading={submitting}
                onClick={() => void submit()}
              >
                <span className="auth-submit-content">
                  <span>
                    {intl.formatMessage({
                      id: isRegister ? 'auth.register' : 'auth.login',
                    })}
                  </span>
                  {!submitting ? <ArrowRightOutlined /> : null}
                </span>
              </Button>
            </div>

            {!isRegister && (providersQuery.data || []).length ? (
              <>
                <div className="auth-divider">
                  <span>{intl.formatMessage({ id: 'auth.or' })}</span>
                </div>
                <div className="form-stack auth-sso-list">
                  {(providersQuery.data || []).map((provider) => (
                    <Button
                      key={provider.code}
                      block
                      className="auth-sso-btn"
                      icon={<LoginOutlined />}
                      loading={ssoLoading === provider.code}
                      onClick={() => void startSso(provider.code)}
                    >
                      {intl.formatMessage(
                        { id: 'auth.ssoSignIn' },
                        { provider: provider.name || provider.code },
                      )}
                    </Button>
                  ))}
                </div>
              </>
            ) : null}

            <div className="auth-footer">
              <button
                type="button"
                className="auth-switch-link"
                onClick={() =>
                  history.push(isRegister ? ROUTES.LOGIN : ROUTES.REGISTER)
                }
              >
                {intl.formatMessage({
                  id: isRegister ? 'auth.haveAccount' : 'auth.noAccount',
                })}
                <ArrowRightOutlined />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
