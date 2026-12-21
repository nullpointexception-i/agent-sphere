import { AUTH_HEADER, BEARER_PREFIX } from '@/constants/api';
import { getToken } from '@/services/auth';
import { resolveApiUrl } from '@/utils/runtimeEnv';
import { ATTACHMENT_DOWNLOAD_FALLBACK_NAME } from './constants';
import type { MessageAttachment } from './model';

export async function downloadImAttachment(
  attachment: MessageAttachment,
): Promise<void> {
  if (!attachment.url) {
    throw new Error('Attachment URL is missing');
  }
  const token = getToken();
  const response = await fetch(resolveApiUrl(attachment.url), {
    cache: 'no-store',
    headers: token ? { [AUTH_HEADER]: `${BEARER_PREFIX}${token}` } : undefined,
  });
  if (!response.ok) {
    throw new Error(`Attachment download failed (${response.status})`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = attachment.fileName || ATTACHMENT_DOWNLOAD_FALLBACK_NAME;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
