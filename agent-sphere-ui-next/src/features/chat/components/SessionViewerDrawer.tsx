import { Drawer } from 'antd';
import {
  ReadOnlySessionViewer,
  type ReadOnlySessionViewerProps,
} from './ReadOnlySessionViewer';

interface SessionViewerDrawerProps extends ReadOnlySessionViewerProps {
  open: boolean;
  onClose: () => void;
  width?: number;
}

export function SessionViewerDrawer({
  open,
  onClose,
  width = 860,
  ...viewerProps
}: SessionViewerDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={width}
      closable={false}
      destroyOnHidden
      rootClassName="session-viewer-drawer"
      styles={{ body: { padding: 0, overflow: 'hidden' } }}
    >
      {open ? (
        <ReadOnlySessionViewer {...viewerProps} onClose={onClose} />
      ) : null}
    </Drawer>
  );
}
