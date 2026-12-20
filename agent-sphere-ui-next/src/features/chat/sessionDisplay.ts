import { DEFAULT_SESSION_TITLE_IDS } from '@/constants/ui';
import { localizedKnownText } from '@/utils/i18nDefaults';

interface IntlLike {
  locale?: string;
  formatMessage: (descriptor: { id: string }) => string;
}

export function sessionListTitle(
  intl: IntlLike,
  title?: string | null,
): string {
  return (
    localizedKnownText(intl, title, DEFAULT_SESSION_TITLE_IDS) ||
    intl.formatMessage({ id: 'chat.untitledSession' })
  );
}
