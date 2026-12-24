export interface DocumentRef {
  documentId: number;
  version?: number;
  raw: string;
}

export type DocumentRefSegment =
  { type: 'text'; text: string } | ({ type: 'documentRef' } & DocumentRef);

const DOCUMENT_REF_PATTERN =
  /\(\s*documentId\s*[:：=]\s*(\d+)(?:\s*[,，]\s*v\s*(\d+))?\s*\)|\bdocumentId\s*[:：=]\s*(\d+)(?:\s*[,，]\s*v\s*(\d+))?/gi;

function positiveInt(value?: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : undefined;
}

/**
 * Splits plain text into text segments and document references such as
 * `(documentId: 256, v1)`, `documentId: 256`, or `documentId=256`.
 */
export function splitDocumentRefs(text: string): DocumentRefSegment[] {
  if (!text) return [{ type: 'text', text: '' }];
  const pattern = new RegExp(
    DOCUMENT_REF_PATTERN.source,
    DOCUMENT_REF_PATTERN.flags,
  );
  const segments: DocumentRefSegment[] = [];
  let cursor = 0;
  let match = pattern.exec(text);
  while (match !== null) {
    if (match.index > cursor) {
      segments.push({ type: 'text', text: text.slice(cursor, match.index) });
    }
    const documentId = positiveInt(match[1] ?? match[3]);
    const version = positiveInt(match[2] ?? match[4]);
    if (documentId != null) {
      segments.push({
        type: 'documentRef',
        documentId,
        ...(version != null ? { version } : {}),
        raw: match[0],
      });
    } else {
      segments.push({ type: 'text', text: match[0] });
    }
    cursor = match.index + match[0].length;
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
    }
    match = pattern.exec(text);
  }
  if (cursor < text.length) {
    segments.push({ type: 'text', text: text.slice(cursor) });
  }
  return segments.length ? segments : [{ type: 'text', text }];
}

export function hasDocumentRef(text: string): boolean {
  return splitDocumentRefs(text).some(
    (segment) => segment.type === 'documentRef',
  );
}
