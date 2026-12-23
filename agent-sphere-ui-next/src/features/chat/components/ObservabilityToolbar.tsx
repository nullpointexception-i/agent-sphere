import {
  BarChartOutlined,
  FileTextOutlined,
  HistoryOutlined,
  KeyOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import type { ReactNode } from 'react';
import type { ObsTab } from './ObservabilityDock';

const CONTEXT_RING_RADIUS = 8;
const CONTEXT_RING_VIEWBOX = 22;
const CONTEXT_RING_CENTER = 11;

export function contextRing(percent: number) {
  const circumference = 2 * Math.PI * CONTEXT_RING_RADIUS;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference * (1 - clamped / 100);
  return (
    <span className="ctx-ring" aria-hidden="true">
      <svg viewBox={`0 0 ${CONTEXT_RING_VIEWBOX} ${CONTEXT_RING_VIEWBOX}`}>
        <circle
          className="ctx-ring-track"
          cx={CONTEXT_RING_CENTER}
          cy={CONTEXT_RING_CENTER}
          r={CONTEXT_RING_RADIUS}
        />
        <circle
          className="ctx-ring-fill"
          cx={CONTEXT_RING_CENTER}
          cy={CONTEXT_RING_CENTER}
          r={CONTEXT_RING_RADIUS}
          strokeDasharray={circumference.toFixed(2)}
          strokeDashoffset={offset.toFixed(2)}
        />
      </svg>
    </span>
  );
}

interface ObservabilityToolbarProps {
  tabs: ObsTab[];
  activeTab: ObsTab;
  contextPercent: number;
  tokenText: string;
  onToggle: (tab: ObsTab) => void;
}

export function ObservabilityToolbar({
  tabs,
  activeTab,
  contextPercent,
  tokenText,
  onToggle,
}: ObservabilityToolbarProps) {
  const intl = useIntl();
  const tabButton = (tab: ObsTab, icon: ReactNode, labelId: string) => {
    const active = tabs.includes(tab) && activeTab === tab;
    const label = intl.formatMessage({ id: labelId });
    return (
      <button
        type="button"
        className={`head-icon-btn ${active ? 'active' : ''}`}
        onClick={() => onToggle(tab)}
        title={label}
        aria-label={label}
      >
        {icon}
      </button>
    );
  };

  const contextActive = tabs.includes('context') && activeTab === 'context';
  const contextLabel = intl.formatMessage({ id: 'chat.contextTab' });

  return (
    <>
      {tabButton('tools', <ToolOutlined />, 'chat.toolsTab')}
      {tabButton('usage', <BarChartOutlined />, 'chat.usageTab')}
      {tabButton('auth', <KeyOutlined />, 'chat.authorizedTab')}
      {tabButton('documents', <FileTextOutlined />, 'chat.documentsTab')}
      {tabButton('runs', <HistoryOutlined />, 'chat.runsTab')}
      <button
        type="button"
        className={`ctx-meter-btn ${contextActive ? 'active' : ''}`}
        onClick={() => onToggle('context')}
        title={contextLabel}
        aria-label={contextLabel}
      >
        {contextRing(contextPercent)}
        <span>{tokenText}</span>
      </button>
    </>
  );
}
