import {
  ApartmentOutlined,
  ApiOutlined,
  AppstoreOutlined,
  ArrowRightOutlined,
  ClockCircleOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  GlobalOutlined,
  KeyOutlined,
  LockOutlined,
  MessageOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, setLocale, useIntl, useLocation } from '@umijs/max';
import { Alert, App as AntApp, Button, Input } from 'antd';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import type { AppLocale } from '@/constants/locale';
import { ROUTES } from '@/constants/routes';
import {
  PASSWORD_MIN_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { persistDesktopLocale } from '@/features/desktop/desktopLocale';
import { ServerSettingsEntry } from '@/features/desktop/ServerSettingsModal';
import { authApi } from '@/services/agentSphere/auth';
import { toErrorMessage } from '@/services/http';
import {
  getAppVersion,
  getWebOrigin,
  isDesktop,
  resolveWebUrl,
} from '@/utils/runtimeEnv';
import './login.css';
import {
  AUTH_LOCALE_LABEL_KEYS,
  AUTH_LOCALES,
  AUTH_SHOWCASE_SLIDES,
  clearRememberedLogin,
  providerInitial,
  readRememberedLogin,
  rememberedLoginStorageKey,
  resolveLoginRedirect,
  SHOWCASE_AUTO_ROTATE_MS,
  type ShowcaseIconKey,
  SSO_QUERY_ERROR,
  SSO_QUERY_OTC,
  writeRememberedLogin,
} from './loginModel';

const SHOWCASE_ICON_COMPONENTS: Record<ShowcaseIconKey, ReactNode> = {
  robot: <RobotOutlined />,
  api: <ApiOutlined />,
  app: <AppstoreOutlined />,
  message: <MessageOutlined />,
  file: <FileTextOutlined />,
  clock: <ClockCircleOutlined />,
  thunder: <ThunderboltOutlined />,
  team: <TeamOutlined />,
  lock: <LockOutlined />,
  global: <GlobalOutlined />,
  database: <DatabaseOutlined />,
  key: <KeyOutlined />,
  apartment: <ApartmentOutlined />,
  safety: <SafetyCertificateOutlined />,
};

export default function LoginPage() {
  const intl = useIntl();
  const location = useLocation();
  const { login, register, ssoExchange } = useAuth();
  const { message } = AntApp.useApp();
  const isRegister = location.pathname === ROUTES.REGISTER;
  const desktop = isDesktop();
  const defaultRoute = ROUTES.CHAT;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [rememberCredentials, setRememberCredentials] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const rememberedLoginKey = rememberedLoginStorageKey(getWebOrigin());
  const [ssoLoading, setSsoLoading] = useState<string>();
  const [errorText, setErrorText] = useState('');
  const [slideIndex, setSlideIndex] = useState(0);
  const ssoHandledRef = useRef(false);

  const changeLocale = (locale: AppLocale) => {
    setLocale(locale, false);
    void persistDesktopLocale(locale).catch((error) => {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({
            id: 'desktop.settings.languageUpdateFailed',
          }),
        ),
      );
    });
  };

  const providersQuery = useQuery({
    queryKey: ['sso-providers'],
    queryFn: () => authApi.ssoProviders(),
    enabled: !isRegister,
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((current) => (current + 1) % AUTH_SHOWCASE_SLIDES.length);
    }, SHOWCASE_AUTO_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isRegister) return;
    const saved = readRememberedLogin(rememberedLoginKey);
    if (!saved) return;
    setUsername(saved.username);
    setPassword(saved.password);
    setRememberCredentials(true);
  }, [isRegister, rememberedLoginKey]);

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
        history.replace(resolveLoginRedirect(redirect, desktop, defaultRoute));
      } catch (error) {
        setErrorText(
          toErrorMessage(error, intl.formatMessage({ id: 'auth.ssoFailed' })),
        );
        window.history.replaceState({}, '', window.location.pathname);
      } finally {
        setSubmitting(false);
      }
    })();
  }, [defaultRoute, desktop, intl, location.search, ssoExchange]);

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
      const trimmedUsername = username.trim();
      if (isRegister) {
        await register(trimmedUsername, password, repeatPassword);
        clearRememberedLogin(rememberedLoginKey);
      } else {
        await login(trimmedUsername, password);
        if (rememberCredentials) {
          writeRememberedLogin(rememberedLoginKey, {
            username: trimmedUsername,
            password,
          });
        } else {
          clearRememberedLogin(rememberedLoginKey);
        }
      }
      const params = new URLSearchParams(location.search);
      history.replace(
        resolveLoginRedirect(params.get('redirect'), desktop, defaultRoute),
      );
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
        resolveWebUrl(ROUTES.LOGIN),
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

  const providers = providersQuery.data || [];
  const slide = AUTH_SHOWCASE_SLIDES[slideIndex] || AUTH_SHOWCASE_SLIDES[0];

  return (
    <div className="login-page">
      <ServerSettingsEntry className="desktop-login-entry" />
      {desktop ? (
        <div className="desktop-login-version">
          {intl.formatMessage(
            { id: 'desktop.version' },
            { version: getAppVersion() || '-' },
          )}
        </div>
      ) : null}
      <div className="login-shell">
        <aside
          className="login-showcase"
          aria-label={intl.formatMessage({ id: 'auth.showcaseLabel' })}
        >
          <div className="login-showcase-cards">
            {slide.cards.map((card) => (
              <div className="login-workflow-card" key={card.key}>
                <div className="login-workflow-icons">
                  {card.icons.map((icon, index) => (
                    <Fragment key={`${card.key}-${icon}`}>
                      {index > 0 ? (
                        <ArrowRightOutlined className="login-workflow-arrow" />
                      ) : null}
                      <span className={`login-workflow-icon tone-${card.tone}`}>
                        {SHOWCASE_ICON_COMPONENTS[icon]}
                      </span>
                    </Fragment>
                  ))}
                </div>
                <span className="login-workflow-title">
                  {intl.formatMessage({ id: card.titleId })}
                </span>
              </div>
            ))}
          </div>
          <div className="login-showcase-bottom">
            <p className="login-showcase-title">
              {intl.formatMessage({ id: slide.titleId })}
            </p>
            <div className="login-progress">
              {AUTH_SHOWCASE_SLIDES.map((item, index) => (
                <button
                  key={item.key}
                  type="button"
                  className={`login-progress-segment ${index === slideIndex ? 'is-active' : ''}`}
                  aria-label={intl.formatMessage(
                    { id: 'auth.showcaseSlideLabel' },
                    { index: index + 1 },
                  )}
                  aria-pressed={index === slideIndex}
                  onClick={() => setSlideIndex(index)}
                />
              ))}
            </div>
          </div>
        </aside>

        <section className="login-panel">
          <div className="login-topbar">
            <div className="login-mobile-brand">
              <BrandMark size={34} className="login-mobile-mark" />
              <div className="login-mobile-copy">
                <span className="login-mobile-name">
                  {intl.formatMessage({ id: 'app.name' })}
                </span>
                <span className="login-mobile-tagline">
                  {intl.formatMessage({ id: 'app.tagline' })}
                </span>
              </div>
            </div>
            <div className="login-locale-switch">
              {AUTH_LOCALES.map((locale) => {
                const active = intl.locale === locale;
                return (
                  <button
                    key={locale}
                    type="button"
                    className={active ? 'is-active' : ''}
                    aria-pressed={active}
                    onClick={() => changeLocale(locale)}
                  >
                    {intl.formatMessage({ id: AUTH_LOCALE_LABEL_KEYS[locale] })}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="login-body">
            <div className="login-heading">
              <BrandMark size={52} className="login-logo" />
              <h1>
                {intl.formatMessage({
                  id: isRegister ? 'auth.registerTitle' : 'auth.welcomeTitle',
                })}
              </h1>
              <p>
                {intl.formatMessage({
                  id: isRegister
                    ? 'auth.registerSubtitle'
                    : 'auth.welcomeSubtitle',
                })}
              </p>
            </div>

            {errorText ? (
              <Alert
                className="login-alert"
                type="error"
                showIcon
                message={errorText}
              />
            ) : null}

            {!isRegister && providers.length ? (
              <>
                <div className="login-sso-list">
                  {providers.map((provider) => (
                    <Button
                      key={provider.code}
                      block
                      className="login-sso-btn"
                      loading={ssoLoading === provider.code}
                      onClick={() => void startSso(provider.code)}
                    >
                      <span className="login-sso-icon" aria-hidden="true">
                        {providerInitial(provider.name, provider.code)}
                      </span>
                      <span className="login-sso-label">
                        {intl.formatMessage(
                          { id: 'auth.ssoSignIn' },
                          { provider: provider.name || provider.code },
                        )}
                      </span>
                    </Button>
                  ))}
                </div>
                <div className="login-divider">
                  <span>{intl.formatMessage({ id: 'auth.or' })}</span>
                </div>
              </>
            ) : null}

            <div className="login-form">
              <div className="login-field">
                <label className="login-sr-only" htmlFor="authUsername">
                  {intl.formatMessage({ id: 'auth.username' })}
                </label>
                <Input
                  id="authUsername"
                  placeholder={intl.formatMessage({
                    id: 'auth.usernamePlaceholder',
                  })}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  onPressEnter={() => void submit()}
                />
              </div>
              <div className="login-field">
                <label className="login-sr-only" htmlFor="authPassword">
                  {intl.formatMessage({ id: 'auth.password' })}
                </label>
                <Input.Password
                  id="authPassword"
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
              {!isRegister ? (
                <label className="login-remember">
                  <input
                    type="checkbox"
                    checked={rememberCredentials}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setRememberCredentials(checked);
                      if (!checked) clearRememberedLogin(rememberedLoginKey);
                    }}
                  />
                  <span>
                    {intl.formatMessage({ id: 'auth.rememberCredentials' })}
                  </span>
                </label>
              ) : null}
              {isRegister ? (
                <div className="login-field">
                  <label className="login-sr-only" htmlFor="authRepeatPassword">
                    {intl.formatMessage({ id: 'auth.repeatPassword' })}
                  </label>
                  <Input.Password
                    id="authRepeatPassword"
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
                className="login-submit"
                loading={submitting}
                onClick={() => void submit()}
              >
                {intl.formatMessage({
                  id: isRegister ? 'auth.register' : 'auth.continue',
                })}
              </Button>
            </div>

            <div className="login-switch">
              <button
                type="button"
                className="login-switch-link"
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

            <p className="login-terms">
              {intl.formatMessage({ id: 'auth.termsNotice' })}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
