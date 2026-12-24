import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { AUTH_HEADER, BEARER_PREFIX } from '@/constants/api';
import { API_PATHS } from '@/constants/endpoints';
import {
  isExternalImageUrl,
  resolveFileKeyFromUrl,
} from '@/features/chat/timelineImageModel';
import { getToken } from '@/services/auth';
import { resolveApiUrl } from '@/utils/runtimeEnv';

interface AttachmentImageProps {
  fileKey?: string | null;
  contentType?: string | null;
  url?: string | null;
}

export function AttachmentImage({
  fileKey,
  contentType,
  url,
}: AttachmentImageProps) {
  const intl = useIntl();
  const resolvedFileKey = fileKey || resolveFileKeyFromUrl(url);
  const externalUrl =
    !resolvedFileKey && isExternalImageUrl(url)
      ? (url as string).trim()
      : undefined;
  const [blobUrl, setBlobUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!resolvedFileKey) {
      setBlobUrl(undefined);
      return;
    }
    let active = true;
    let objectUrl: string | undefined;
    setBlobUrl(undefined);
    const token = getToken();
    const headers: Record<string, string> = token
      ? { [AUTH_HEADER]: `${BEARER_PREFIX}${token}` }
      : {};
    fetch(resolveApiUrl(API_PATHS.FILE_DETAIL(resolvedFileKey)), {
      headers,
      cache: 'no-store',
    })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        const blobType = contentType || blob.type;
        objectUrl = URL.createObjectURL(
          blobType ? new Blob([blob], { type: blobType }) : blob,
        );
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [resolvedFileKey, contentType, externalUrl]);

  if (!resolvedFileKey && !externalUrl) return null;
  if (failed) {
    return (
      <span className="attachment-chip">
        {intl.formatMessage({ id: 'chat.attachmentLoadFailed' })}
      </span>
    );
  }
  const displayUrl = resolvedFileKey ? blobUrl : externalUrl;
  if (!displayUrl) {
    return (
      <span className="attachment-chip">
        {intl.formatMessage({ id: 'chat.attachmentLoading' })}
      </span>
    );
  }
  const alt = intl.formatMessage({ id: 'chat.attachment' });
  return (
    <>
      <button
        type="button"
        className="chat-attachment-trigger"
        title={intl.formatMessage({ id: 'chat.viewImage' })}
        aria-label={intl.formatMessage({ id: 'chat.viewImage' })}
        onClick={() => setPreviewOpen(true)}
      >
        <img
          className="chat-attachment-image"
          src={displayUrl}
          alt={alt}
          onError={() => {
            if (!resolvedFileKey) setFailed(true);
          }}
        />
      </button>
      <ImageLightbox
        open={previewOpen}
        src={displayUrl}
        alt={alt}
        onClose={() => setPreviewOpen(false)}
      />
    </>
  );
}
