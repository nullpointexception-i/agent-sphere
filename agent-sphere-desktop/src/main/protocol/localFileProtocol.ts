import { protocol } from 'electron';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { APP_HOST, APP_SCHEME } from './appProtocol';
import { logger } from '../logging/logger';

export const LOCAL_FILE_SCHEME = 'as-local-file';
export const LOCAL_FILE_HOST = 'file';

/** Only registered file ids can be served; the renderer never receives a real filesystem path. */
export type LocalFileResolver = (fileId: string) => string | undefined;

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'text/plain; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.tsx': 'text/plain; charset=utf-8',
  '.jsx': 'text/plain; charset=utf-8',
  '.java': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
  '.css': 'text/plain; charset=utf-8',
  '.html': 'text/plain; charset=utf-8',
  '.htm': 'text/plain; charset=utf-8',
  '.xml': 'text/plain; charset=utf-8',
  '.yml': 'text/plain; charset=utf-8',
  '.yaml': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

export function mimeForFileName(fileName: string): string {
  return MIME_BY_EXT[path.extname(fileName).toLowerCase()] ?? 'application/octet-stream';
}

export function registerLocalFileScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: LOCAL_FILE_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
}

function allowedAppOrigins(): Set<string> {
  const origins = new Set<string>([`${APP_SCHEME}://${APP_HOST}`]);
  const devUrl = process.env.AS_DEV_URL;
  if (devUrl) {
    try {
      origins.add(new URL(devUrl).origin);
    } catch {
      // Ignore malformed dev URL.
    }
  }
  return origins;
}

function isAllowedAppRequest(request: Request): boolean {
  const allowed = allowedAppOrigins();
  const origin = request.headers.get('origin');
  if (origin) {
    return allowed.has(origin);
  }
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return allowed.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  // Media/img tags may omit both headers; the file id itself is an unguessable capability.
  return true;
}

interface RangeSlice {
  start: number;
  end: number;
}

function parseRange(header: string, size: number): RangeSlice | null | 'invalid' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';
  const rawStart = match[1];
  const rawEnd = match[2];
  if (!rawStart && !rawEnd) return 'invalid';
  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return 'invalid';
    const start = Math.max(0, size - suffixLength);
    return { start, end: size - 1 };
  }
  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) {
    return 'invalid';
  }
  return { start, end: Math.min(end, size - 1) };
}

function toWebBody(stream: ReturnType<typeof createReadStream>): BodyInit {
  return Readable.toWeb(stream) as unknown as BodyInit;
}

/** Installs the handler after the app is ready. Must be called once. */
export function installLocalFileProtocol(resolve: LocalFileResolver): void {
  protocol.handle(LOCAL_FILE_SCHEME, async (request) => {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405 });
      }
      const url = new URL(request.url);
      if (url.hostname !== LOCAL_FILE_HOST) {
        return new Response('Not found', { status: 404 });
      }
      if (!isAllowedAppRequest(request)) {
        return new Response('Forbidden', { status: 403 });
      }
      const fileId = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      const filePath = fileId ? resolve(fileId) : undefined;
      if (!filePath) {
        return new Response('Not found', { status: 404 });
      }
      const info = await stat(filePath).catch(() => null);
      if (!info || !info.isFile()) {
        return new Response('Not found', { status: 404 });
      }
      const fileName = path.basename(filePath);
      const mime = mimeForFileName(fileName);
      const requestOrigin = request.headers.get('origin');
      const allowOrigin = requestOrigin && allowedAppOrigins().has(requestOrigin)
        ? requestOrigin : null;
      const baseHeaders: Record<string, string> = {
        'Content-Type': mime,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        // Only the app's own origin may read local files through fetch(); media tags work without CORS.
        ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin, Vary: 'Origin' } : {}),
      };
      // SVG is served as an image resource only; never allow embedded script execution in app context.
      if (mime === 'image/svg+xml') {
        baseHeaders['Content-Security-Policy'] =
          "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:";
      }
      const rangeHeader = request.headers.get('range');
      let slice: RangeSlice | null = null;
      if (rangeHeader) {
        const parsed = parseRange(rangeHeader, info.size);
        if (parsed === 'invalid') {
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${info.size}` },
          });
        }
        slice = parsed;
      }
      const start = slice ? slice.start : 0;
      const end = slice ? slice.end : info.size - 1;
      const length = info.size === 0 ? 0 : end - start + 1;
      const headers: Record<string, string> = {
        ...baseHeaders,
        'Content-Length': String(length),
      };
      if (slice) {
        headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
      }
      if (request.method === 'HEAD' || info.size === 0) {
        return new Response(null, { status: slice ? 206 : 200, headers });
      }
      const stream = createReadStream(filePath, { start, end });
      return new Response(toWebBody(stream), {
        status: slice ? 206 : 200,
        headers,
      });
    } catch (error) {
      logger.warn(`local file protocol failed: ${String(error)}`);
      return new Response('Internal error', { status: 500 });
    }
  });
}
