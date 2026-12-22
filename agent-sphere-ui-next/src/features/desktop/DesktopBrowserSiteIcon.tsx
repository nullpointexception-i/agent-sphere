import { GlobalOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';

interface DesktopBrowserSiteIconProps {
  faviconUrl?: string;
  title?: string;
  className?: string;
}

export function DesktopBrowserSiteIcon({
  faviconUrl,
  title,
  className = '',
}: DesktopBrowserSiteIconProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [faviconUrl]);
  const initial = (title || '').trim().slice(0, 1).toUpperCase();
  return (
    <span
      className={`desktop-site-icon ${className}`.trim()}
      aria-hidden="true"
    >
      {faviconUrl && !failed ? (
        <img src={faviconUrl} alt="" onError={() => setFailed(true)} />
      ) : initial ? (
        <span className="desktop-site-icon-letter">{initial}</span>
      ) : (
        <GlobalOutlined />
      )}
    </span>
  );
}
