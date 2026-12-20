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
import type { ReactNode } from 'react';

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
  const mapped = raw ? ICON_MAP[raw] : undefined;
  if (mapped) return <span className={className}>{mapped}</span>;
  if (raw && IMAGE_URL_PATTERN.test(raw)) {
    return (
      <span className={`${className} app-icon-image`}>
        <img src={raw} alt="" />
      </span>
    );
  }
  if (raw && raw.length <= MAX_GLYPH_LENGTH) {
    return <span className={className}>{raw}</span>;
  }
  const initial = (name || '').trim().slice(0, 1).toUpperCase() || 'A';
  return <span className={className}>{initial}</span>;
}
