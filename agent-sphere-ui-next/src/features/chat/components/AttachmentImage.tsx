import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { AUTH_HEADER, BEARER_PREFIX } from '@/constants/api';
import { API_PATHS } from '@/constants/endpoints';
import { getToken } from '@/services/auth';
import { resolveApiUrl } from '@/utils/runtimeEnv';

interface AttachmentImageProps {
  fileKey?: string | null;
  contentType?: string | null;
}

export function AttachmentImage({
  fileKey,
  contentType,
}: AttachmentImageProps) {
  const intl = useIntl();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!fileKey) {
      setUrl(undefined);
      setFailed(false);
      return;
    }
    let active = true;
    let objectUrl: string | undefined;
    setUrl(undefined);
    setFailed(false);
    const token = getToken();
    const headers: Record<string, string> = token
      ? { [AUTH_HEADER]: `${BEARER_PREFIX}${token}` }
      : {};
    fetch(resolveApiUrl(API_PATHS.FILE_DETAIL(fileKey)), {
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
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileKey, contentType]);

  if (!fileKey) return null;
  if (failed) {
    return (
      <span className="attachment-chip">
        {intl.formatMessage({ id: 'chat.attachmentLoadFailed' })}
      </span>
    );
  }
  if (!url) {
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
        <img className="chat-attachment-image" src={url} alt={alt} />
      </button>
      <ImageLightbox
        open={previewOpen}
        src={url}
        alt={alt}
        onClose={() => setPreviewOpen(false)}
      />
    </>
  );
}
