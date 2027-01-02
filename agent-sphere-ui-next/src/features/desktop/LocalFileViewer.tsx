import { getIntl } from '@umijs/max';
import { Button, Empty } from 'antd';
import { useEffect, useState } from 'react';
import type { DesktopBridge, DesktopBridgeTab } from '@/utils/desktopBridge';
import { DESKTOP_SHELL } from './desktopConstants';

function translate(id: string): string {
  return getIntl().formatMessage({ id });
}

export function LocalFileViewer({
  tab,
  filesApi,
  onError,
}: {
  tab: DesktopBridgeTab;
  filesApi?: DesktopBridge['files'];
  onError: (error: unknown) => void;
}) {
  const [fileUrl, setFileUrl] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setFileUrl('');
    setText('');
    setLoading(true);
    if (!filesApi || !tab.fileId) {
      setLoading(false);
      return;
    }
    void filesApi
      .url(tab.fileId)
      .then(async (url) => {
        if (!alive) return;
        setFileUrl(url);
        if (tab.fileKind === 'text' || tab.fileKind === 'markdown') {
          const response = await fetch(url).catch(() => null);
          if (response && alive) {
            const body = await response.text();
            setText(
              body.length > DESKTOP_SHELL.FILE_TEXT_MAX_BYTES
                ? `${body.slice(0, DESKTOP_SHELL.FILE_TEXT_MAX_BYTES)}\n...`
                : body,
            );
          }
        }
        if (alive) setLoading(false);
      })
      .catch((error) => {
        if (alive) {
          setLoading(false);
          onError(error);
        }
      });
    return () => {
      alive = false;
    };
  }, [tab.id, tab.fileId, tab.fileKind, filesApi, onError]);

  const sizeText =
    tab.size != null
      ? `${Math.max(
          1,
          Math.round(Number(tab.size) / DESKTOP_SHELL.BYTES_PER_KB),
        )} KB`
      : '';
  const fileName =
    tab.fileName || tab.title || translate('desktop.browser.localFile');

  return (
    <div className="desktop-file-viewer">
      <div className="desktop-file-viewer-head">
        <span>
          {fileName}
          {tab.mime ? ` · ${tab.mime}` : ''}
          {sizeText ? ` · ${sizeText}` : ''}
        </span>
        {tab.fileId && filesApi?.open && (
          <Button
            size="small"
            onClick={() => {
              void filesApi.open?.(tab.fileId as string).catch(onError);
            }}
          >
            {translate('desktop.browser.localFile.openExternal')}
          </Button>
        )}
      </div>
      <div className="desktop-file-viewer-body">
        {loading ? (
          <Empty description={translate('desktop.browser.localFile.loading')} />
        ) : !fileUrl ? (
          <Empty
            description={translate('desktop.browser.localFile.unpreviewable')}
          />
        ) : tab.fileKind === 'image' ? (
          <img src={fileUrl} alt={fileName} className="desktop-file-image" />
        ) : tab.fileKind === 'pdf' ? (
          <iframe title={fileName} src={fileUrl} className="desktop-file-pdf" />
        ) : tab.fileKind === 'audio' ? (
          // biome-ignore lint/a11y/useMediaCaption: local file preview has no caption track
          <audio src={fileUrl} controls className="desktop-file-media" />
        ) : tab.fileKind === 'video' ? (
          // biome-ignore lint/a11y/useMediaCaption: local file preview has no caption track
          <video src={fileUrl} controls className="desktop-file-media" />
        ) : tab.fileKind === 'text' || tab.fileKind === 'markdown' ? (
          <pre className="desktop-file-text">{text}</pre>
        ) : (
          <Empty
            description={translate('desktop.browser.localFile.binaryHint')}
          />
        )}
      </div>
    </div>
  );
}
