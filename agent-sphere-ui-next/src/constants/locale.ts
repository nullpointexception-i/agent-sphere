export const APP_LOCALES = ['zh-CN', 'en-US'] as const;

export type AppLocale = (typeof APP_LOCALES)[number];

export const DEFAULT_APP_LOCALE: AppLocale = 'zh-CN';

export const APP_LOCALE_LABEL_KEYS: Record<AppLocale, string> = {
  'zh-CN': 'locale.zh',
  'en-US': 'locale.en',
};
