import { documentsApi } from '@/services/agentSphere/documents';
import { copyPlainText } from '@/utils/clipboard';
import { buildShareUrl, resolveShareToken } from './documentModel';

export interface CopyShareResult {
  url: string;
  copied: boolean;
}

export async function copyDocumentShareLink(
  documentId: number,
): Promise<CopyShareResult> {
  const result = await documentsApi.createShare(documentId);
  const token = resolveShareToken(result);
  if (!token) throw new Error('Missing share token');
  const url = buildShareUrl(token);
  try {
    await copyPlainText(url);
    return { url, copied: true };
  } catch {
    return { url, copied: false };
  }
}
