import { getAllLocales, getIntl } from '@umijs/max';

interface IntlLike {
  formatMessage: (descriptor: { id: string }) => string;
}

/**
 * Maps backend-persisted default labels (for example a session title written
 * while another locale was active) back to the active locale without hardcoding
 * translated strings in source code.
 */
export function localizedKnownText(
  intl: IntlLike,
  value: string | null | undefined,
  ids: readonly string[],
): string {
  if (!value) return '';
  for (const locale of getAllLocales()) {
    const localeIntl = getIntl(locale);
    for (const id of ids) {
      if (localeIntl.formatMessage({ id }) === value) {
        return intl.formatMessage({ id });
      }
    }
  }
  return value;
}
