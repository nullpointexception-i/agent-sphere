import { getIntl } from '@umijs/max';

/**
 * Localizes a backend error envelope using `errorNamespace + errorCode`.
 * Falls back to the server-provided user tip/message, then to the caller fallback.
 */
export function localizeApiError(body: any, fallback: string): string {
  const namespace = body?.errorNamespace;
  const code = body?.errorCode;
  // Parameter validation carries the actionable reason in errorMessage; the localized userTip is
  // only "Check the input parameters" and would hide the real cause.
  if (code === 'A0100' && body?.errorMessage) {
    return body.errorMessage;
  }
  const serverText = body?.userTip || body?.errorMessage || body?.message;
  if (namespace && code) {
    try {
      return getIntl().formatMessage({
        id: `errors.${namespace}.${code}`,
        defaultMessage: serverText || fallback,
      });
    } catch {
      return serverText || fallback;
    }
  }
  return serverText || fallback;
}
