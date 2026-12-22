import { Drawer } from 'antd';
import { desktopOverlayClassName } from '@/utils/runtimeEnv';
import {
  ReadOnlySessionViewer,
  type ReadOnlySessionViewerProps,
} from './ReadOnlySessionViewer';

interface SessionViewerDrawerProps extends ReadOnlySessionViewerProps {
  open: boolean;
  onClose: () => void;
  width?: number | string;
}

export function SessionViewerDrawer({
  open,
  onClose,
  width = 'min(860px, 100vw)',
  ...viewerProps
}: SessionViewerDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={width}
      closable={false}
      destroyOnHidden
      rootClassName={desktopOverlayClassName('session-viewer-drawer')}
      styles={{ body: { padding: 0, overflow: 'hidden' } }}
    >
      {open ? (
        <ReadOnlySessionViewer {...viewerProps} onClose={onClose} />
      ) : null}
    </Drawer>
  );
}
