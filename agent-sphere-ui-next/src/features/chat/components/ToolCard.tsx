import {
  DownOutlined,
  ExportOutlined,
  LoadingOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useState } from 'react';
import { TIMELINE_KIND } from '@/constants/timeline';
import { TIMING } from '@/constants/timing';
import {
  extractAutomationView,
  isAutomationToolContent,
} from '@/features/chat/automationModel';
import { AttachmentImage } from '@/features/chat/components/AttachmentImage';
import { AutomationDetails } from '@/features/chat/components/AutomationDetails';
import { TodoList } from '@/features/chat/components/TodoList';
import { ToolIcon } from '@/features/chat/components/ToolIcon';
import { ToolLibraryDetails } from '@/features/chat/components/ToolLibraryDetails';
import { ToolRawPanel } from '@/features/chat/components/ToolRawPanel';
import { ToolReason } from '@/features/chat/components/ToolReason';
import { WaitToolCard } from '@/features/chat/components/WaitToolCard';
import { extractToolLibraryView } from '@/features/chat/toolLibraryModel';
import {
  extractSummary,
  extractTodoView,
  formatDuration,
  isActiveToolState,
  isWaitToolContent,
  prettyRaw,
  stateTone,
  toolCallReason,
} from '@/features/chat/toolModel';
import {
  buildToolPresentation,
  type ToolVisualKey,
  toolDurationMs,
  toolVisualKeyFromContent,
} from '@/features/chat/toolPresentation';
import { DocumentToolResultCard } from '@/features/documents/components/DocumentToolResultCard';
import { extractDocWriteView } from '@/features/documents/docwriteModel';
import {
  rowState,
  type TimelineImageRef,
  type TimelineRow,
} from '@/models/timeline';
import { formatTokens } from '@/utils/format';

interface ToolCardProps {
  row: TimelineRow;
  kind: string;
  title: string;
  stateText: string;
  body: string;
  images: TimelineImageRef[];
  onBackgroundTool?: (row: TimelineRow) => Promise<void> | void;
}

function timelineVisualKey(
  kind: string,
  content: Record<string, any>,
): ToolVisualKey {
  if (kind === TIMELINE_KIND.ERROR) return 'error';
  if (kind === TIMELINE_KIND.SUBAGENT) return 'subagent';
  if (kind === TIMELINE_KIND.TOOL_APPROVAL) return 'approval';
  if (kind === TIMELINE_KIND.CLARIFICATION) return 'clarification';
  if (kind === TIMELINE_KIND.BACKGROUND_JOB) {
    return toolVisualKeyFromContent(content, 'job');
  }
  return toolVisualKeyFromContent(content);
}

export function ToolCard(props: ToolCardProps) {
  const intl = useIntl();
  const [rawOpen, setRawOpen] = useState(false);
  const [backgrounding, setBackgrounding] = useState(false);
  const content = props.row?.content || {};
  const state = rowState(props.row);
  const automationView = extractAutomationView(content);
  const automationFailed = automationView?.success === false;
  const toolLibraryView = extractToolLibraryView(content);
  const toolLibraryFailed = Boolean(toolLibraryView?.error);
  const failedView =
    automationFailed || toolLibraryFailed || Boolean(content.meta?.failed);
  const tone = failedView ? 'red' : stateTone(state);
  const stateText = failedView
    ? intl.formatMessage({ id: 'chat.toolStatus.failed' })
    : props.stateText;
  const active = !failedView && isActiveToolState(state);
  const summary = extractSummary(content, props.body);
  const presentation = buildToolPresentation(content, (id, values) =>
    intl.formatMessage({ id }, values),
  );
  const visual = timelineVisualKey(props.kind, content);
  const showLegacySummary =
    Boolean(summary) &&
    summary !== props.title &&
    summary !== presentation.summary &&
    summary !== presentation.target;
  const todoView = extractTodoView(content);
  const docView = extractDocWriteView(content);
  const reason = toolCallReason(content);
  const argsText = prettyRaw(content.args);
  const artifactText = prettyRaw(content.artifact);
  const hasRaw = Boolean(argsText || artifactText);
  const durationMs = toolDurationMs(content);
  const duration = formatDuration(durationMs);
  const slowDuration = durationMs != null && durationMs >= TIMING.SLOW_TOOL_MS;
  const canBackground =
    Boolean(content.backgroundable) &&
    !content.backgrounded &&
    !isWaitToolContent(content) &&
    typeof props.onBackgroundTool === 'function';
  const moveToBackground = async () => {
    if (backgrounding || !props.onBackgroundTool) return;
    setBackgrounding(true);
    try {
      await props.onBackgroundTool(props.row);
    } finally {
      setBackgrounding(false);
    }
  };

  if (props.kind === TIMELINE_KIND.RUN_STATUS) {
    const normalizedState = state.toUpperCase();
    const terminal = ['COMPLETED', 'FAILED', 'CANCELLED'].includes(
      normalizedState,
    );
    const usage = content.usage || {};
    const tokenCount = Number(usage.totalTokens);
    const parts = [
      String(content.text || props.row?.title || props.title || ''),
      terminal ? duration : '',
      terminal && content.modelName ? String(content.modelName) : '',
      terminal && Number.isFinite(tokenCount) && tokenCount > 0
        ? intl.formatMessage(
            { id: 'chat.runTokens' },
            { tokens: formatTokens(tokenCount) },
          )
        : '',
    ].filter(Boolean);
    const failed = ['FAILED', 'ERROR', 'TIMEOUT'].includes(normalizedState);
    return (
      <div className={`timeline-run-row ${failed ? 'failed' : 'quiet'}`}>
        <div className="timeline-run-meta">{parts.join(' · ')}</div>
      </div>
    );
  }

  if (isWaitToolContent(content)) {
    return <WaitToolCard row={props.row} images={props.images} />;
  }

  return (
    <div
      className={`tool-card ${tone} ${active ? 'is-active' : ''} ${
        isAutomationToolContent(content) ? 'automation-card' : ''
      } ${toolLibraryView ? 'tool-library-card' : ''}`}
    >
      <div className="tool-card-head">
        <span className="tool-card-icon">
          <ToolIcon visual={visual} />
        </span>
        <strong>{props.title}</strong>
        {stateText ? (
          <span className={`timeline-state-pill ${tone}`}>{stateText}</span>
        ) : null}
        {duration || hasRaw ? (
          <span className="tool-card-meta">
            {duration ? (
              <span
                className={`tool-card-duration ${slowDuration ? 'slow' : ''}`}
                title={
                  slowDuration
                    ? intl.formatMessage({ id: 'chat.slowTool' })
                    : undefined
                }
              >
                {duration}
              </span>
            ) : null}
            {hasRaw ? (
              <button
                type="button"
                className="tool-card-expand"
                aria-expanded={rawOpen}
                onClick={() => setRawOpen((open) => !open)}
              >
                {intl.formatMessage({ id: 'chat.toolRawData' })}
                {rawOpen ? <DownOutlined /> : <RightOutlined />}
              </button>
            ) : null}
          </span>
        ) : null}
      </div>
      {presentation.summary || presentation.target ? (
        <p className="tool-card-summary tool-card-summary--action">
          {presentation.summary ? (
            <span className="tool-card-summary-action">
              {presentation.summary}
            </span>
          ) : null}
          {presentation.target ? (
            <span
              className="tool-card-summary-target"
              title={presentation.target}
            >
              {presentation.target}
            </span>
          ) : null}
        </p>
      ) : null}
      {presentation.details.length ? (
        <p
          className="tool-card-details"
          title={presentation.details.join(' · ')}
        >
          {presentation.details.join(' · ')}
        </p>
      ) : null}
      <ToolReason reason={reason} />
      {automationView ? (
        <AutomationDetails view={automationView} />
      ) : toolLibraryView ? (
        <ToolLibraryDetails view={toolLibraryView} />
      ) : todoView ? (
        <TodoList view={todoView} />
      ) : docView ? (
        <DocumentToolResultCard view={docView} />
      ) : showLegacySummary ? (
        <p className="tool-card-summary" title={summary}>
          {summary}
        </p>
      ) : null}
      {rawOpen && hasRaw ? (
        <ToolRawPanel argsText={argsText} artifactText={artifactText} />
      ) : null}
      {props.images.length ? (
        <div className="chat-tool-attachments">
          {props.images.map((image, index) => (
            <AttachmentImage
              key={image.fileKey || image.url || index}
              fileKey={image.fileKey}
              contentType={image.contentType}
              url={image.url}
            />
          ))}
        </div>
      ) : null}
      {canBackground ? (
        <div className="tool-card-actions">
          <button
            type="button"
            className="tool-card-action-btn"
            disabled={backgrounding}
            onClick={() => void moveToBackground()}
          >
            {backgrounding ? <LoadingOutlined spin /> : <ExportOutlined />}
            <span>{intl.formatMessage({ id: 'chat.backgroundJob.move' })}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
