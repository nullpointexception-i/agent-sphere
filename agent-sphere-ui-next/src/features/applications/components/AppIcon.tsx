import {
  ApartmentOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  BulbOutlined,
  FolderOutlined,
  GlobalOutlined,
  MessageOutlined,
  ProjectOutlined,
  RobotOutlined,
  SettingOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { type ReactNode, useEffect, useState } from 'react';
import { filesApi } from '@/services/agentSphere/files';
import { iconFileKey } from '../model';

const ICON_MAP: Record<string, ReactNode> = {
  FolderKanban: <ProjectOutlined />,
  folder: <FolderOutlined />,
  Project: <ProjectOutlined />,
  Building2: <ApartmentOutlined />,
  Building: <ApartmentOutlined />,
  BarChart3: <BarChartOutlined />,
  ChartColumn: <BarChartOutlined />,
  Appstore: <AppstoreOutlined />,
  AppstoreOutlined: <AppstoreOutlined />,
  Robot: <RobotOutlined />,
  Bot: <RobotOutlined />,
  Sparkles: <BulbOutlined />,
  Brain: <BulbOutlined />,
  Globe: <GlobalOutlined />,
  Earth: <GlobalOutlined />,
  MessageSquare: <MessageOutlined />,
  MessageCircle: <MessageOutlined />,
  Zap: <ThunderboltOutlined />,
  Settings: <SettingOutlined />,
};

const IMAGE_URL_PATTERN = /^(https?:|data:image\/)/i;
const MAX_GLYPH_LENGTH = 2;

function useFileIconUrl(fileKey?: string): string | undefined {
  const [url, setUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    setUrl(undefined);
    if (!fileKey) return undefined;
    let alive = true;
    let objectUrl: string | undefined;
    void filesApi
      .get(fileKey)
      .then((blob) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (alive) setUrl(undefined);
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileKey]);
  return url;
}

export function AppIcon({
  icon,
  name,
  className = 'app-card-icon',
}: {
  icon?: string;
  name?: string;
  className?: string;
}) {
  const raw = (icon || '').trim();
  const fileKey = iconFileKey(raw);
  const fileUrl = useFileIconUrl(fileKey);

  if (fileKey && fileUrl) {
    return (
      <span className={`${className} app-icon-image`}>
        <img src={fileUrl} alt="" />
      </span>
    );
  }
  const mapped = raw ? ICON_MAP[raw] : undefined;
  if (mapped) return <span className={className}>{mapped}</span>;
  if (raw && IMAGE_URL_PATTERN.test(raw)) {
    return (
      <span className={`${className} app-icon-image`}>
        <img src={raw} alt="" />
      </span>
    );
  }
  if (raw && !fileKey && raw.length <= MAX_GLYPH_LENGTH) {
    return <span className={className}>{raw}</span>;
  }
  const initial = (name || '').trim().slice(0, 1).toUpperCase() || 'A';
  return <span className={className}>{initial}</span>;
}
