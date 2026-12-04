import { RUN_STATE, TIMING, TOOL_STATE } from '../constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Markdown } from '../markdown';
import {
  ApprovalIcon,
  BrainIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  MessageIcon,
  PauseIcon,
  RefreshIcon,
  ToolIcon,
} from '../icons';
import { stripSubAgentMarkerPrefix } from '../subAgentMarker';
import {
  browserResult,
  cliView,
  isBrowserTool,
  progressView,
  readToolResultView,
  searchResultView,
  skillView,
  textContainsView,
  toolCallReason,
  toolFamily,
  toolResultText,
  webPageView,
} from '../toolRenderers';
import {
  ContentPreview,
  DocCard,
  formatToolDuration,
  GenericCard,
  RawData,
  TodoCard,
} from './ToolCard';
import UsageChip from './Usage';
import type { SubAgentTimelineItemVO, TimelineRow } from '../types';
import type { SubAgentLiveMap } from '../useTimelineStream';

/**
 * Display state: prefer content.state overwritten by the backend from the source tables.
 * The timeline snapshot state is only a fallback when content is missing and does not participate in any control decisions.
 */
const displayState = (row: any): string | undefined =>
  row?.kind === 'run_status'
    ? (row?.state ?? row?.content?.state)
    : (row?.content?.state ?? row?.state);

export interface WidgetTimelineProps {
  rows: TimelineRow[];
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  /** Optimistically inserted user message awaiting replacement by the authoritative backend row (rendered at the end). */
  pendingUserRows?: TimelineRow[];
  subAgentLiveMap: SubAgentLiveMap;
  loadSubAgentSteps: (subAgentRunId: number) => Promise<SubAgentTimelineItemVO[]>;
  /** Fetch attachment bytes by fileKey and convert to an objectURL (user message image replay). */
  loadFile: (fileKey: string) => Promise<string>;
  onRespondClarify: (runId: number, clarificationId: string, response: string) => void;
  /** Cancel the pending clarification of the current session (stop the run). */
  onCancelClarify?: () => void;
  preparingTool?: { publishId?: string; name?: string } | null;
  /** LLM retry countdown (from runtimeState, matched to the run_status row by run). */
  retryState?: {
    runId: number;
    attempt?: number | null;
    max?: number | null;
    remainingMs: number;
  } | null;
}

// ---------------------------------------------------------------- utils

// Internal protocol tools: the finish answer is already shown as assistant body text, and ask_clarification is shown by the clarification row.
const FINISH_TOOL_NAME = 'builtin_12';
const ASK_CLARIFICATION_TOOL_NAME = 'builtin_7';
/** Above this duration a tool is considered slow (red + warning). */
const SLOW_TOOL_MS = TIMING.SLOW_TOOL_MS;

function isInternalToolRow(row: TimelineRow): boolean {
  if (!row || row.kind !== 'tool') {
    return false;
  }
  const content = row.content;
  return (
    content?.toolName === FINISH_TOOL_NAME ||
    content?.toolName === ASK_CLARIFICATION_TOOL_NAME ||
    content?.displayName === '完成任务' ||
    content?.displayName === 'Finish' ||
    content?.displayName === '请求澄清' ||
    content?.displayName === 'Ask Clarification'
  );
}

function formatDuration(ms?: number | null): string {
  if (ms == null || ms < 0 || !Number.isFinite(ms)) return '';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m${sec % 60}s`;
}

const STATE_COLORS: Record<string, string> = {
  RUNNING: '#1677ff',
  PENDING: '#faad14',
  in_progress: '#1677ff',
  pending: '#faad14',
  COMPLETED: '#52c41a',
  SUCCEEDED: '#52c41a',
  succeeded: '#52c41a',
  FAILED: '#ff4d4f',
  failed: '#ff4d4f',
  CANCELLED: '#8c8c8c',
  ANSWERED: '#52c41a',
  ACTIVE: '#52c41a',
};

function stateColor(state?: string | number | null): string {
  return (state != null && STATE_COLORS[String(state)]) || '#8c8c8c';
}

function StateTag({ state }: { state?: string | number | null }) {
  const color = stateColor(state);
  return (
    <span
      className="aw-tl-state"
      style={{ color, background: `${color}1a` }}
    >
      {state == null ? RUN_STATE.RUNNING : String(state)}
    </span>
  );
}

function prettyJson(raw?: string | null): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function Md({ text }: { text: string }) {
  return <Markdown text={text} />;
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), TIMING.COPY_RESET_MS);
    } catch {
      // Fail silently when the clipboard is unavailable
    }
  };
  return (
    <button
      type="button"
      className="aw-copy-btn"
      title={copied ? 'Copied' : 'Copy'}
      aria-label={copied ? 'Copied' : 'Copy'}
      onClick={onCopy}
    >
      {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
    </button>
  );
}

// ---------------------------------------------------------------- rows

function AssistantRow({ row }: { row: TimelineRow }) {
  const c = row.content || {};
  const thinking = c.thinking || '';
  const reply = c.reply || '';
  const [thinkingOpen, setThinkingOpen] = useState(
    !displayState(row) || displayState(row) === RUN_STATE.RUNNING,
  );
  const [autoCollapsed, setAutoCollapsed] = useState(false);
  const thinkBoxRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const shouldCollapse =
      reply.trim().length > 0 ||
      (!!displayState(row) && displayState(row) !== RUN_STATE.RUNNING);
    if (!autoCollapsed && shouldCollapse) {
      setAutoCollapsed(true);
      setThinkingOpen(false);
    }
  }, [reply, displayState(row), autoCollapsed]);
  // Stay pinned to the bottom while thinking text streams in
  useEffect(() => {
    const el = thinkBoxRef.current;
    if (thinkingOpen && el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [thinking, thinkingOpen]);
  return (
    <div>
      <div>
        <button
          type="button"
          className="aw-tl-thinking-toggle"
          onClick={() => setThinkingOpen((o) => !o)}
        >
          {thinkingOpen ? '▾' : '▸'} Model Reason{thinking ? '' : ' (none)'}
        </button>
      </div>
      {thinkingOpen && (
        <div ref={thinkBoxRef} className="aw-tl-thinking">
          {thinking || '(No reasoning content)'}
        </div>
      )}
      <div className="aw-tl-reply">
        {reply ? (
          <Md text={reply} />
        ) : (
          <span style={{ color: '#9ca3af' }}>(Streaming…)</span>
        )}
        <CopyBtn text={reply} />
        <UsageChip usage={c.usage ?? undefined} />
      </div>
    </div>
  );
}

function ToolRowBody({
  row,
  loadFile,
}: {
  row: TimelineRow;
  loadFile: (fileKey: string) => Promise<string>;
}) {
  const c = row.content || {};
  if (/^mcp_\d+_\d+$/.test(String(c.toolName || ''))) {
    return <McpToolRow content={c} state={displayState(row)} />;
  }
  if (c.toolName === 'builtin_10' || c.displayName === '等待'
      || c.displayName === 'Wait') {
    return <WaitRow content={c} state={displayState(row)} />;
  }
  if (c.toolName === 'builtin_13' || c.displayName === '当前时间'
      || c.displayName === 'Current Time') {
    return <CurrentTimeRow content={c} state={displayState(row)} />;
  }
  if (c.toolName === 'builtin_11' || c.displayName === '文本包含判断'
      || c.displayName === 'Text Contains') {
    return <TextContainsRow content={c} state={displayState(row)} />;
  }
  if (c.toolName === 'builtin_16' || c.displayName === '报告进度'
      || c.displayName === 'Progress') {
    return <ProgressRow content={c} state={displayState(row)} />;
  }
  if (c.toolName === 'builtin_4' || c.displayName === '网页读取'
      || c.displayName === 'Web Read') {
    return <WebPageRow content={c} state={displayState(row)} kind="read" />;
  }
  if (c.toolName === 'builtin_2' || c.displayName === '网页获取'
      || c.displayName === 'Web Fetch') {
    return <WebPageRow content={c} state={displayState(row)} kind="fetch" />;
  }
  if (c.toolName === 'builtin_8' || c.displayName === '技能库'
      || c.displayName === 'Skill Library') {
    return <SkillRow content={c} state={displayState(row)} kind="library" />;
  }
  if (c.toolName === 'builtin_9' || c.displayName === '技能管理'
      || c.displayName === 'Skill Manage') {
    return <SkillRow content={c} state={displayState(row)} kind="manage" />;
  }
  if (c.toolName === 'builtin_14'
      || /回读工具结果|read tool result/i.test(c.displayName || '')) {
    return <ReadToolResultRow content={c} state={displayState(row)} />;
  }
  if (/^cli_\d+$/.test(String(c.toolName || ''))) {
    return <CliRow content={c} state={displayState(row)} />;
  }
  if (c.toolName === 'builtin_5' || isBrowserTool(c, c.displayName)) {
    return <BrowserRow content={c} state={displayState(row)} loadFile={loadFile} />;
  }
  const family = toolFamily(c, c.displayName);
  const name = c.displayName || row.title || 'tool';
  const isBrowser = isBrowserTool(c, c.displayName);
  const brow = browserResult(c, c.displayName);
  const stateLabel = brow.failed
    ? brow.errorCategory === 'timeout'
      ? 'timeout'
      : 'failed'
    : undefined;
  // The doc card has its own 📄 title line, avoiding duplication with the header
  const hideHead = family === 'doc';
  return (
    <div>
      {!hideHead && (
        <div className="aw-tl-tool-head">
          <ToolIcon />
          <TypographyStrong>{name}</TypographyStrong>
          {family !== 'todo' &&
            (stateLabel ? (
              <span className="aw-tool-failed"><CloseIcon size={11} /> {stateLabel}</span>
            ) : (
              <StateTag state={displayState(row)} />
            ))}
        </div>
      )}
      {Array.isArray(c.images) && c.images.length > 0 && (
        <UserImages images={c.images} loadFile={loadFile} />
      )}
      {family === 'todo' ? (
        <TodoCard content={c} />
      ) : family === 'doc' ? (
        <DocCard content={c} />
      ) : (
        <GenericCard
          content={{ ...c, displayName: name }}
          hideJson={isBrowser}
        />
      )}
    </div>
  );
}

function ToolRow(props: {
  row: TimelineRow;
  loadFile: (fileKey: string) => Promise<string>;
}) {
  const raw = props.row?.content?.meta?.durationMs;
  const ms = typeof raw === 'number' ? raw : undefined;
  const durationText = formatToolDuration(ms);
  const slow = typeof ms === 'number' && ms >= SLOW_TOOL_MS;
  const reason = toolCallReason(props.row?.content || {});
  return (
    <div>
      <ToolRowBody {...props} />
      {reason && (
        <div
          title={reason}
          style={{
            marginTop: 4,
            fontSize: 11,
            lineHeight: '16px',
            color: '#8c8c8c',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          Reason: {reason.slice(0, 120)}
        </div>
      )}
      {durationText && (
        <div
          style={{
            marginTop: 4,
            fontSize: 10.5,
            color: slow ? '#cf1322' : '#a0a0a0',
            userSelect: 'none',
          }}
        >
          {slow ? `⚠ ${durationText}` : durationText}
        </div>
      )}
    </div>
  );
}

function TypographyStrong({ children }: { children: ReactNode }) {
  return (
    <strong style={{ fontSize: 12, color: '#8c8c8c' }}>{children}</strong>
  );
}

function parseJsonArray(raw?: string | any[]): any[] {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function McpToolRow({ content, state }: { content: any; state?: string | null }) {
  const server = typeof content.meta?.server === 'string' ? content.meta.server : '';
  const results = searchResultView(content);
  let action = '';
  let resultStatus = '';
  try {
    const args = content.args ? JSON.parse(content.args) : null;
    action = args?.action || args?.operation || '';
  } catch {
    // ignore
  }
  try {
    const artifact = content.artifact ? JSON.parse(content.artifact) : null;
    resultStatus = artifact?.status || artifact?.data?.status || artifact?.data?.action || artifact?.action || '';
  } catch {
    if (typeof content.artifact === 'string' && content.artifact.length <= 40) {
      resultStatus = content.artifact;
    }
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>{content.displayName || content.toolName || 'Tool'}</TypographyStrong>
        {server ? <span style={{ fontSize: 11, color: '#9ca3af' }}>· {server}</span> : null}
        {action ? <span style={{ fontSize: 12, color: '#6b7280' }}>· {action}</span> : null}
        {resultStatus ? (
          <span style={{ fontSize: 11, color: '#1677ff', border: '1px solid #91caff', borderRadius: 4, padding: '0 4px' }}>
            {String(resultStatus)}
          </span>
        ) : null}
        <StateTag state={state} />
      </div>
      {results.length > 0 && (
        <div style={{ marginTop: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {results.map((result) => (
            <div key={result.url || result.title} style={{ fontSize: 11, lineHeight: '16px', minWidth: 0 }}>
              <div
                title={result.url || result.title}
                style={{ color: '#1677ff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {result.title}
              </div>
              <div
                title={result.summary}
                style={{ color: '#9ca3af', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {[result.host, result.summary].filter(Boolean).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}
      <div>
        <ContentPreview
          title={content.displayName || content.toolName || 'Tool'}
          content={toolResultText(content)}
        />
      </div>
      <RawData content={content} />
    </div>
  );
}

const TEXT_MATCH_MODE_LABEL: Record<string, string> = {
  EXACT: 'Exact match',
  IGNORE_CASE: 'Ignore case',
  TRIMMED: 'Trimmed',
  IGNORE_CASE_TRIMMED: 'Ignore case + trim',
};

function prettyJsonSafe(raw?: string) {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function TextContainsRow({
  content,
  state,
}: {
  content: any;
  state?: string | null;
}) {
  const view = textContainsView(content);
  const failed = view.error != null;
  const matched = !failed && view.hit === true;
  const unknown = !failed && view.hit === null;
  const background = failed ? '#fff1f0' : matched ? '#f6ffed' : unknown ? '#f0f5ff' : '#fafafa';
  const showState = failed || String(state ?? '').toLowerCase() !== TOOL_STATE.SUCCEEDED;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>Text contains</TypographyStrong>
        <span
          style={{
            fontSize: 10,
            lineHeight: '16px',
            padding: '0 5px',
            borderRadius: 4,
            color: failed ? '#cf1322' : matched ? '#389e0d' : unknown ? '#1677ff' : '#8c8c8c',
            background: failed ? '#ffccc7' : matched ? '#d9f7be' : unknown ? '#d6e4ff' : '#f0f0f0',
          }}
        >
          {failed ? 'Failed' : matched ? 'Matched' : unknown ? 'No result' : 'Not matched'}
        </span>
        <span style={{ color: '#9ca3af', fontSize: 11 }}>
          {TEXT_MATCH_MODE_LABEL[view.mode] || view.mode}
        </span>
        {showState && <StateTag state={state} />}
      </div>
      {failed && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {view.error}
        </div>
      )}
      {(view.needle || view.haystackChars != null) && (
        <div
          style={{
            marginTop: 5,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            minWidth: 0,
            fontSize: 11,
            color: '#8c8c8c',
          }}
        >
          {view.needle && (
            <>
              <span style={{ flexShrink: 0 }}>Find</span>
              <span
                title={view.needle}
                style={{
                  fontFamily: 'monospace',
                  maxWidth: 220,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: '#595959',
                }}
              >
                {view.needle}
              </span>
            </>
          )}
          {view.haystackChars != null && (
            <span style={{ flexShrink: 0 }}>
              · target {view.haystackChars.toLocaleString()} chars
            </span>
          )}
        </div>
      )}
      <details style={{ marginTop: 5 }}>
        <summary
          style={{
            cursor: 'pointer',
            fontSize: 10.5,
            color:
              typeof content?.meta?.durationMs === 'number' &&
              content.meta.durationMs >= 5000
                ? '#cf1322'
                : '#a0a0a0',
            userSelect: 'none',
          }}
        >
          View raw data
          {formatToolDuration(content?.meta?.durationMs)
            ? ` · ${content.meta.durationMs >= 5000 ? '⚠ ' : ''}${formatToolDuration(content.meta.durationMs)}`
            : ''}
        </summary>
        <div style={{ marginTop: 4, fontSize: 10, color: '#a0a0a0' }}>Arguments</div>
        <pre className="aw-tl-pre">{prettyJsonSafe(content.args)}</pre>
        <div style={{ marginTop: 4, fontSize: 10, color: '#a0a0a0' }}>Result</div>
        <pre className="aw-tl-pre">{prettyJsonSafe(content.artifact)}</pre>
      </details>
    </div>
  );
}

function isSucceededState(state?: string | null) {
  return String(state ?? '').toLowerCase() === TOOL_STATE.SUCCEEDED;
}

function ProgressRow({ content, state }: { content: any; state?: string | null }) {
  const view = progressView(content);
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: '#f0f7ff',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ToolIcon />
        <TypographyStrong>Progress</TypographyStrong>
        {view.percent != null && (
          <span
            style={{
              fontSize: 10,
              color: '#1677ff',
              background: '#d6e4ff',
              borderRadius: 4,
              padding: '0 5px',
            }}
          >
            {view.percent}%
          </span>
        )}
        {!isSucceededState(state) && <StateTag state={state} />}
      </div>
      {view.summary && (
        <div style={{ marginTop: 5, fontSize: 12, color: '#434343' }}>
          {view.summary}
        </div>
      )}
      {view.nextAction && (
        <div style={{ marginTop: 3, fontSize: 11, color: '#8c8c8c' }}>
          Next: {view.nextAction}
        </div>
      )}
      {view.percent != null && (
        <div
          style={{
            marginTop: 6,
            height: 4,
            borderRadius: 2,
            background: '#d6e4ff',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${view.percent}%`,
              height: '100%',
              background: '#1677ff',
            }}
          />
        </div>
      )}
      <RawData content={content} />
    </div>
  );
}

function WebPageRow({
  content,
  state,
  kind,
}: {
  content: any;
  state?: string | null;
  kind: 'read' | 'fetch';
}) {
  const view = webPageView(content);
  let body = '';
  try {
    const artifact = content.artifact ? JSON.parse(content.artifact) : null;
    body =
      typeof artifact?.markdown === 'string'
        ? artifact.markdown
        : typeof artifact?.content === 'string'
          ? artifact.content
          : '';
  } catch {
    // ignore malformed artifact
  }
  let host = view.url;
  try {
    host = new URL(view.url).host || view.url;
  } catch {
    // keep raw url
  }
  const okStatus =
    view.statusCode != null && view.statusCode >= 200 && view.statusCode < 400;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: view.error ? '#fff1f0' : '#fafafa',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>{content.displayName || (kind === 'read' ? 'Web Read' : 'Web Fetch')}</TypographyStrong>
        {view.statusCode != null && (
          <span
            style={{
              fontSize: 10,
              color: okStatus ? '#389e0d' : '#cf1322',
              background: okStatus ? '#d9f7be' : '#ffccc7',
              borderRadius: 4,
              padding: '0 5px',
            }}
          >
            {view.statusCode}
          </span>
        )}
        {!isSucceededState(state) && <StateTag state={state} />}
      </div>
      {host && (
        <div
          title={view.url}
          style={{
            marginTop: 4,
            fontSize: 11,
            color: '#1677ff',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {host}
        </div>
      )}
      {view.title && (
        <div style={{ marginTop: 3, fontSize: 12, color: '#434343' }}>
          {view.title}
        </div>
      )}
      {view.error ? (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {view.error}
        </div>
      ) : (
        view.chars != null && (
          <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
            Body {view.chars.toLocaleString()} chars
          </div>
        )
      )}
      {!view.error && (
        <div>
          <ContentPreview title={view.title || host || view.url} content={body} />
        </div>
      )}
      <RawData content={content} />
    </div>
  );
}

function SkillRow({
  content,
  state,
  kind,
}: {
  content: any;
  state?: string | null;
  kind: 'library' | 'manage';
}) {
  const view = skillView(content);
  const title = content.displayName || (kind === 'library' ? 'Skill Library' : 'Skill Manage');
  const summary =
    kind === 'library' && view.total != null
      ? `${view.total} skills`
      : view.action;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: view.error ? '#fff1f0' : '#fafafa',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>{title}</TypographyStrong>
        <span
          style={{
            fontSize: 10,
            color: '#722ed1',
            background: '#f9f0ff',
            borderRadius: 4,
            padding: '0 5px',
          }}
        >
          {summary}
        </span>
        {!isSucceededState(state) && <StateTag state={state} />}
      </div>
      {view.preview && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
          {view.preview.slice(0, 180)}
          {view.preview.length > 180 ? '…' : ''}
        </div>
      )}
      {view.names.length > 0 && (
        <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {view.names.map((name) => (
            <span
              key={name}
              style={{
                fontSize: 10,
                border: '1px solid #efdbff',
                color: '#722ed1',
                borderRadius: 4,
                padding: '0 5px',
              }}
            >
              {name}
            </span>
          ))}
        </div>
      )}
      {view.error && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {view.error}
        </div>
      )}
      <RawData content={content} />
    </div>
  );
}

function ReadToolResultRow({
  content,
  state,
}: {
  content: any;
  state?: string | null;
}) {
  const view = readToolResultView(content);
  const end = view.nextOffset ?? view.totalChars;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: view.error ? '#fff1f0' : '#fafafa',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>Read tool result</TypographyStrong>
        {view.callId && (
          <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#8c8c8c' }}>
            {view.callId}
          </span>
        )}
        {!isSucceededState(state) && <StateTag state={state} />}
      </div>
      {view.totalChars != null ? (
        <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
          Chars {view.offset ?? 0}–{end ?? view.totalChars} /{' '}
          {view.totalChars.toLocaleString()}
          {view.truncated ? ' · truncated' : ''}
        </div>
      ) : (
        !view.error && (
          <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
            {view.toolName || view.callId}
          </div>
        )
      )}
      {view.error && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {view.error}
        </div>
      )}
      <RawData content={content} />
    </div>
  );
}

function CliRow({ content, state }: { content: any; state?: string | null }) {
  const view = cliView(content);
  const output = (view.stderr || view.stdout || '').trim();
  const firstLine = view.firstLine || output.split('\n')[0] || '';
  const ok = view.exitCode === 0 && !view.error;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: ok ? '#fafafa' : '#fff1f0',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>{content.displayName || 'Command execution'}</TypographyStrong>
        {view.exitCode != null && (
          <span
            style={{
              fontSize: 10,
              color: view.exitCode === 0 ? '#389e0d' : '#cf1322',
              background: view.exitCode === 0 ? '#d9f7be' : '#ffccc7',
              borderRadius: 4,
              padding: '0 5px',
            }}
          >
            exit {view.exitCode}
          </span>
        )}
        {!isSucceededState(state) && <StateTag state={state} />}
      </div>
      {firstLine && (
        <div
          title={output}
          style={{
            marginTop: 4,
            fontSize: 11,
            color: ok ? '#595959' : '#cf1322',
            fontFamily: 'monospace',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {firstLine.slice(0, 160)}
        </div>
      )}
      {view.error && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {view.error}
        </div>
      )}
      <div>
        <ContentPreview title={content.displayName || 'Command output'} content={output} />
      </div>
      <RawData content={content} />
    </div>
  );
}

function BrowserRow({
  content,
  state,
  loadFile,
}: {
  content: any;
  state?: string | null;
  loadFile: (fileKey: string) => Promise<string>;
}) {
  const brow = browserResult(content, content.displayName);
  let args: any = {};
  let artifact: any = {};
  try {
    args = content.args ? JSON.parse(content.args) : {};
  } catch {
    // ignore
  }
  try {
    artifact = content.artifact ? JSON.parse(content.artifact) : {};
  } catch {
    // ignore
  }
  const action =
    typeof content.meta?.action === 'string'
      ? content.meta.action
      : typeof args.action === 'string'
        ? args.action
        : '';
  const url =
    typeof content.meta?.url === 'string'
      ? content.meta.url
      : typeof args.url === 'string'
        ? args.url
        : artifact?.data?.url;
  let host = '';
  try {
    host = url ? new URL(url).host : '';
  } catch {
    host = '';
  }
  const tabId = content.meta?.tabId ?? args.tabId ?? artifact?.data?.tabId;
  const target =
    args.ref != null
      ? `ref #${args.ref}`
      : typeof args.selector === 'string'
        ? args.selector
        : typeof args.text === 'string'
          ? args.text
          : '';
  const screenshot = artifact?.data?.screenshot || null;
  const screenshotSize =
    screenshot?.width && screenshot?.height
      ? `${screenshot.width}×${screenshot.height}`
      : '';
  const scopeLabel =
    args?.scope === 'full'
      ? 'Full page'
      : args?.scope === 'viewport'
        ? 'Viewport'
        : args?.scope;
  const screenshotImages =
    Array.isArray(content.images) && content.images.length > 0
      ? content.images
      : screenshot?.fileKey
        ? [
            {
              fileKey: screenshot.fileKey,
              contentType: screenshot.contentType,
            },
          ]
        : [];
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: brow.failed ? '#fff1f0' : '#fafafa',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ToolIcon />
        <TypographyStrong>Browser</TypographyStrong>
        {action && (
          <span
            style={{
              fontSize: 10,
              color: '#1677ff',
              background: '#d6e4ff',
              borderRadius: 4,
              padding: '0 5px',
            }}
          >
            {action}
          </span>
        )}
        {brow.failed ? (
          <span
            style={{
              fontSize: 10,
              color: '#cf1322',
              background: '#ffccc7',
              borderRadius: 4,
              padding: '0 5px',
            }}
          >
            {brow.errorCategory || 'failed'}
          </span>
        ) : (
          !isSucceededState(state) && <StateTag state={state} />
        )}
      </div>
      {(host || tabId != null) && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
          {host}
          {host && tabId != null ? ' · ' : ''}
          {tabId != null ? `tab ${tabId}` : ''}
        </div>
      )}
      {target && (
        <div
          title={target}
          style={{
            marginTop: 3,
            fontSize: 11,
            color: '#595959',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {target}
        </div>
      )}
      {screenshotImages.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <div style={{ marginBottom: 4, fontSize: 10.5, color: '#a0a0a0' }}>
            {['Screenshot', screenshotSize, scopeLabel].filter(Boolean).join(' · ')}
          </div>
          <UserImages
            images={screenshotImages}
            loadFile={loadFile}
            variant="screenshot"
          />
        </div>
      )}
      {(brow.method || brow.resultType) && (
        <div style={{ marginTop: 3, fontSize: 10.5, color: '#a0a0a0' }}>
          {[brow.method, brow.resultType].filter(Boolean).join(' · ')}
        </div>
      )}
      {brow.warning && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#d46b08' }}>
          ⚠ {brow.warning}
        </div>
      )}
      {brow.errorMessage && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {brow.errorMessage}
        </div>
      )}
      <RawData content={content} />
    </div>
  );
}

function toFiniteNumber(value: any): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function formatWaitDuration(ms?: number | null): string | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes}m` : `${minutes}m${rest}s`;
}

function formatWaitClock(value: string | null, epochMs: number | null): string | null {
  const date =
    epochMs != null ? new Date(epochMs) : value ? new Date(value.replace(' ', 'T')) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString('zh-CN', { hour12: false });
}

function parseWaitView(content: any) {
  const meta = content?.meta ?? {};
  let args: any = null;
  let artifact: any = null;
  try {
    args = content?.args ? JSON.parse(content.args) : null;
  } catch {
    // ignore malformed args
  }
  try {
    artifact = content?.artifact ? JSON.parse(content.artifact) : null;
  } catch {
    // ignore malformed artifact
  }
  return {
    waitMs: toFiniteNumber(meta.waitMs) ?? toFiniteNumber(args?.ms),
    elapsedMs:
      toFiniteNumber(meta.elapsedMs) ??
      toFiniteNumber(artifact?.elapsed_ms) ??
      toFiniteNumber(meta.durationMs) ??
      toFiniteNumber(args?.ms),
    startedAtMs: toFiniteNumber(meta.startedAtMs),
    resumedAtMs:
      toFiniteNumber(meta.resumedAtMs) ?? toFiniteNumber(artifact?.resumed_at_ms),
    resumedAtRaw:
      typeof meta.resumedAt === 'string'
        ? meta.resumedAt
        : typeof artifact?.resumed_at === 'string'
          ? artifact.resumed_at
          : null,
    error: typeof meta.error === 'string' ? meta.error : null,
  };
}

function WaitRow({ content, state }: { content: any; state?: string | null }) {
  const normalized = String(state ?? '').toLowerCase();
  const failed = normalized === TOOL_STATE.FAILED || normalized === TOOL_STATE.ERROR;
  const cancelled = normalized === TOOL_STATE.CANCELLED;
  const completed =
    !failed && !cancelled && ([TOOL_STATE.SUCCEEDED, TOOL_STATE.COMPLETED, TOOL_STATE.SUCCESS] as string[]).includes(normalized);
  const waiting = !failed && !cancelled && !completed;

  const view = parseWaitView(content);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), TIMING.CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const deadline =
    view.startedAtMs != null && view.waitMs != null
      ? view.startedAtMs + view.waitMs
      : null;
  const remainingMs = waiting && deadline != null ? Math.max(0, deadline - now) : null;
  const liveElapsedMs = waiting
    ? view.startedAtMs != null
      ? Math.max(0, now - view.startedAtMs)
      : null
    : view.elapsedMs;
  const totalMs = view.waitMs ?? view.elapsedMs;
  const progress =
    waiting && totalMs != null && totalMs > 0 && liveElapsedMs != null
      ? Math.min(1, Math.max(0, liveElapsedMs / totalMs))
      : null;

  const label = failed
    ? 'Wait failed'
    : cancelled
      ? 'Wait cancelled'
      : completed
        ? 'Wait completed'
        : 'Waiting';
  const color = failed
    ? '#cf1322'
    : cancelled
      ? '#d46b08'
      : completed
        ? '#389e0d'
        : '#1677ff';

  const remainingText = formatWaitDuration(remainingMs);
  const totalText = formatWaitDuration(totalMs);
  const elapsedText = formatWaitDuration(liveElapsedMs);
  const durationText = waiting
    ? remainingText && totalText
      ? `Remaining ${remainingText} / ${totalText} total`
      : totalText
        ? `${totalText} total`
        : null
    : elapsedText
      ? `${elapsedText} elapsed`
      : null;
  const resumedClock = completed
    ? formatWaitClock(view.resumedAtRaw, view.resumedAtMs)
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ClockIcon />
        <span style={{ fontSize: 12, fontWeight: 600, color }}>{label}</span>
        {durationText ? (
          <span style={{ color: '#9ca3af', fontSize: 11 }}>{durationText}</span>
        ) : null}
        {resumedClock ? (
          <span style={{ color: '#9ca3af', fontSize: 11 }}>· resumed {resumedClock}</span>
        ) : null}
      </div>
      {waiting && progress != null ? (
        <div
          style={{
            width: '100%',
            maxWidth: 260,
            height: 3,
            borderRadius: 2,
            overflow: 'hidden',
            background: '#f0f0f0',
          }}
        >
          <div
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: '100%',
              background: '#1677ff',
              transition: 'width 1s linear',
            }}
          />
        </div>
      ) : null}
      {failed && view.error ? (
        <span style={{ color: '#cf1322', fontSize: 11 }}>{view.error}</span>
      ) : null}
    </div>
  );
}

function CurrentTimeRow({ content, state }: { content: any; state?: string | null }) {
  let time = '';
  let timezone = '';
  try {
    const artifact = content.artifact ? JSON.parse(content.artifact) : null;
    time = typeof artifact?.time === 'string' ? artifact.time : '';
    timezone = typeof artifact?.timezone === 'string' ? artifact.timezone : '';
  } catch {
    // ignore malformed artifact
  }
  const display = time
    ? time.replace('T', ' ').replace(/([+-]\d{2}:\d{2})$/, '').slice(0, 16)
    : '';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <ClockIcon />
      <TypographyStrong>Current Time</TypographyStrong>
      {display ? <span style={{ fontSize: 12 }}>· {display}</span> : null}
      {timezone ? <span style={{ color: '#9ca3af', fontSize: 11 }}>{timezone}</span> : null}
      <StateTag state={state} />
    </div>
  );
}

const APPROVAL_DECISION_LABEL: Record<string, string> = {
  ALLOW_ONCE: 'Allow once',
  ALLOW_RUN: 'Allow for this message',
  ALLOW_SESSION: 'Allow for this session',
  DENY: 'Deny',
};

function ToolApprovalRow({ row }: { row: TimelineRow }) {
  const c = row.content || {};
  const calls = parseJsonArray(c.toolCalls);
  const decisions = parseJsonArray(c.decisions);
  const byCall = new Map<string, string>();
  for (const d of decisions) {
    if (d?.callId) byCall.set(String(d.callId), String(d.decision || 'DENY'));
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ApprovalIcon />
        <TypographyStrong>{c.text || row.title || 'Tool approval'}</TypographyStrong>
        <StateTag state={displayState(row)} />
      </div>
      <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {calls.map((call: any, index: number) => {
          const decision = byCall.get(String(call.callId));
          return (
            <div key={String(call.callId || index)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ToolIcon />
              <span style={{ fontSize: 12 }}>
                {call.displayName || call.toolName || 'Tool'}
                {call.action ? ` · ${call.action}` : ''}
              </span>
              {decision ? (
                <span
                  style={{
                    fontSize: 11,
                    color: decision === 'DENY' ? '#cf1322' : '#1677ff',
                    border: `1px solid ${decision === 'DENY' ? '#ffccc7' : '#91caff'}`,
                    borderRadius: 4,
                    padding: '0 4px',
                  }}
                >
                  {APPROVAL_DECISION_LABEL[decision] || decision}
                </span>
              ) : (
                <span style={{ color: '#9ca3af', fontSize: 11 }}>Pending</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ClarifyRow({
  row,
}: {
  row: TimelineRow;
  onRespondClarify?: (runId: number, clarificationId: string, response: string) => void;
  onCancelClarify?: () => void;
}) {
  const c = row.content || {};
  const options = parseJsonArray(c.options);
  const description =
    typeof c.description === 'string' ? c.description.trim() : '';
  let selected: string[] = [];
  let text = '';
  if (c.response) {
    try {
      const parsed = JSON.parse(String(c.response));
      if (parsed && typeof parsed === 'object') {
        selected = Array.isArray(parsed.selected) ? parsed.selected.map(String) : [];
        text = typeof parsed.text === 'string' ? parsed.text : '';
      } else {
        text = String(c.response);
      }
    } catch {
      text = String(c.response);
    }
  }
  const cancelled = c.response === '__dismissed__' || displayState(row) === RUN_STATE.CANCELLED;
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <MessageIcon />
        <strong>{String(c.title || row.title || 'Clarification')}</strong>
        <StateTag state={displayState(row)} />
      </div>
      <div style={{ marginTop: 6, color: '#8c8c8c', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {description ? (
          <div style={{ whiteSpace: 'pre-wrap', color: '#4b5563', fontSize: 12 }}>{description}</div>
        ) : null}
        {displayState(row) === RUN_STATE.PENDING ? (
          'Answer in the panel below'
        ) : (
          <>
            {options.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {options.map((o: any, index: number) => {
                  const value = String(o?.value ?? o?.label ?? '');
                  const label = String(o?.label ?? value);
                  const isSelected = selected.includes(value);
                  return (
                    <span
                      key={`${value}-${index}`}
                      style={{
                        color: isSelected ? '#1677ff' : '#595959',
                        border: `1px solid ${isSelected ? '#91caff' : '#e5e7eb'}`,
                        background: isSelected ? '#e6f4ff' : 'transparent',
                        borderRadius: 4,
                        padding: '0 6px',
                        fontSize: 11,
                        opacity: isSelected || cancelled ? 1 : 0.7,
                      }}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>
            ) : null}
            {text ? <span style={{ color: '#333' }}>{text}</span> : null}
            {cancelled ? (
              <span>Cancelled</span>
            ) : selected.length === 0 && !text ? (
              <span>Answered</span>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function SubAgentLlmItem({ s }: { s: any }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <BrainIcon />
        <strong style={{ fontSize: 12 }}>Model reasoning</strong>
        {s.modelName ? (
          <span
            style={{
              color: '#1677ff',
              border: '1px solid #1677ff33',
              background: '#1677ff12',
              borderRadius: 4,
              padding: '0 4px',
fontSize: 11,
            }}
          >
            {s.modelName}
          </span>
        ) : null}
        <StateTag
          state={s.success === false ? RUN_STATE.FAILED : s.running ? RUN_STATE.RUNNING : RUN_STATE.COMPLETED}
        />
      </div>
      {s.reasoning ? (
        <div>
          <div className="aw-tl-thinking-toggle">Model Reason</div>
          <div className="aw-tl-thinking">{s.reasoning}</div>
        </div>
      ) : null}
      {s.reply ? (
        <div>
          <div className="aw-tl-thinking-toggle">Reply</div>
          <div style={{ fontSize: 12 }}>
            <Md text={s.reply} />
          </div>
          {s.running && <span style={{ color: '#9ca3af', fontSize: 11 }}>Generating…</span>}
        </div>
      ) : null}
    </div>
  );
}

function SubAgentToolItem({
  s,
  detailOpen,
  onDetailToggle,
  loadFile,
}: {
  s: any;
  detailOpen: boolean;
  onDetailToggle: () => void;
  loadFile: (fileKey: string) => Promise<string>;
}) {
  const reason = toolCallReason({ args: s.argumentsJson });
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ToolIcon />
        <TypographyStrong>
          {s.displayNameCn || s.displayNameEn || s.toolName || 'Tool'}
        </TypographyStrong>
        <StateTag state={s.toolStatus || s.status} />
      </div>
      {reason && (
        <div
          title={reason}
          style={{
            marginTop: 3,
            fontSize: 11,
            lineHeight: '16px',
            color: '#8c8c8c',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          Reason: {reason.slice(0, 120)}
        </div>
      )}
      {Array.isArray(s.images) && s.images.length > 0 && (
        <UserImages
          images={s.images}
          loadFile={loadFile}
          variant={s.toolName === 'builtin_5' ? 'screenshot' : 'attachment'}
        />
      )}
      <button className="aw-tl-detail-toggle" onClick={onDetailToggle}>
        {detailOpen ? '▾' : '▸'} Details
      </button>
      {detailOpen ? (
        <div>
          {s.argumentsJson ? (
            <pre className="aw-tl-pre">{prettyJson(s.argumentsJson)}</pre>
          ) : null}
          {s.artifact ? <pre className="aw-tl-pre">{prettyJson(s.artifact)}</pre> : null}
          {s.toolErrorMessage ? (
            <div style={{ fontSize: 11, color: '#cf1322' }}>{s.toolErrorMessage}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SubAgentCard({
  row,
  subAgentLiveMap,
  loadSubAgentSteps,
  loadFile,
}: {
  row: TimelineRow;
  subAgentLiveMap: SubAgentLiveMap;
  loadSubAgentSteps: (subAgentRunId: number) => Promise<SubAgentTimelineItemVO[]>;
  loadFile: (fileKey: string) => Promise<string>;
}) {
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<SubAgentTimelineItemVO[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeToolKey, setActiveToolKey] = useState<string | null>(null);
  const stepsBoxRef = useRef<HTMLDivElement | null>(null);
  const subId = row.refSubAgentRunId;
  const isRunning = displayState(row) === RUN_STATE.RUNNING;
  const live = subId != null && isRunning ? (subAgentLiveMap[subId] ?? []) : [];

  const stepKey = (s: any, i: number) =>
    String(
      s?.interactionId ??
        s?.id ??
        s?.stepId ??
        (s?.type === 'tool_call' ? `live-tool-${s?.publishId}` : `live-llm-${i}`),
    );

  const list = useMemo<readonly any[]>(() => {
    const displaySteps = steps ?? (isRunning && live.length ? live : null);
    return displaySteps ?? [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, isRunning, live]);

  const latestToolKey = useMemo(() => {
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (s?.activityType === 'tool_call' || s?.type === 'tool_call') {
        return stepKey(s, i);
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);

  useEffect(() => {
    if (latestToolKey && latestToolKey !== activeToolKey) {
      setActiveToolKey(latestToolKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestToolKey]);

  useEffect(() => {
    if (!open) return;
    const el = stepsBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, live, steps]);

  const stepsRef = useRef<SubAgentTimelineItemVO[] | null>(null);
  stepsRef.current = steps;
  const sync = () => {
    if (!loadSubAgentSteps || subId == null) return;
    if (stepsRef.current === null) setLoading(true);
    void loadSubAgentSteps(Number(subId))
      .then((s) => setSteps(Array.isArray(s) ? s : []))
      .catch(() => setSteps([]))
      .finally(() => setLoading(false));
  };

  const expand = () => {
    setOpen((o) => !o);
    if (steps === null && !isRunning) sync();
  };

  const prevStateRef = useRef(displayState(row));
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = displayState(row);
    if (prev === 'RUNNING' && displayState(row) !== RUN_STATE.RUNNING && open) {
      sync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayState(row)]);

  return (
    <div className="aw-subagent">
      <div className="aw-subagent-head">
        <BrainIcon />
        <strong>
          {stripSubAgentMarkerPrefix(row.content?.displayName || row.title) ||
            'Sub-agent'}
        </strong>
        <StateTag state={displayState(row)} />
        {open && isRunning ? (
          <span style={{ color: '#9ca3af', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}><RefreshIcon size={11} /> Live updates</span>
        ) : null}
      </div>
      <div style={{ marginTop: 4 }}>
        <button type="button" className="aw-subagent-expand" onClick={expand}>
          {open ? '▾' : '▸'} {open ? 'Collapse steps' : 'Expand steps'}
        </button>
        {open ? (
          <div ref={stepsBoxRef} className="aw-subagent-steps">
            {loading && steps === null ? (
              <span className="aw-subagent-empty">Loading…</span>
            ) : list.length ? (
              list.map((s: any, i: number) => {
                const isTool =
                  s?.activityType === 'tool_call' || s?.type === 'tool_call';
                const key = stepKey(s, i);
                return (
                  <div key={key} className="aw-subagent-step">
                    {isTool ? (
                      <SubAgentToolItem
                        s={s}
                        detailOpen={activeToolKey === key}
                        onDetailToggle={() =>
                          setActiveToolKey((cur) => (cur === key ? null : key))
                        }
                        loadFile={loadFile}
                      />
                    ) : (
                      <SubAgentLlmItem s={s} />
                    )}
                  </div>
                );
              })
            ) : (
              <span className="aw-subagent-empty">
                {isRunning ? '(Waiting for live steps…)' : '(No detailed steps)'}
              </span>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- shell

function UserImages({
  images,
  loadFile,
  variant = 'attachment',
}: {
  images?: { fileKey: string; contentType?: string }[];
  loadFile: (fileKey: string) => Promise<string>;
  variant?: 'attachment' | 'screenshot';
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  // loadFile is read through a ref: it stays out of the effect dependencies, avoiding an infinite refetch when an inline function identity changes upstream
  const loadFileRef = useRef(loadFile);
  loadFileRef.current = loadFile;
  const imagesKey = (images || [])
    .map((im) => im.fileKey || '')
    .join(',');
  useEffect(() => {
    // Refetch reactively only when the set of fileKeys changes (objectURLs are owned by fileCache; the component no longer revokes)
    const list = (images || []).filter((im) => im.fileKey);
    if (list.length === 0) return;
    let alive = true;
    Promise.all(
      list.map(async (im) => {
        try {
          return [im.fileKey, await loadFileRef.current(im.fileKey)] as const;
        } catch (err) {
          console.warn('[widget] load image failed', im.fileKey, err);
          return [im.fileKey, ''] as const;
        }
      }),
    ).then((entries) => {
      if (!alive) return;
      const next: Record<string, string> = {};
      for (const [key, url] of entries) {
        if (url) next[key] = url;
      }
      // Do not setState when the content is unchanged, avoiding needless re-renders
      setUrls((prev) => {
        const pk = Object.keys(prev);
        const nk = Object.keys(next);
        if (pk.length === nk.length && nk.every((k) => prev[k] === next[k])) {
          return prev;
        }
        return next;
      });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagesKey]);
  const list = (images || []).filter((im) => im.fileKey && urls[im.fileKey]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  if (list.length === 0) return null;
  return (
    <div className="aw-tl-user-images">
      {list.map((im, idx) => (
        <img
          key={im.fileKey || idx}
          src={urls[im.fileKey]}
          alt="attachment"
          className={
            variant === 'screenshot'
              ? 'aw-tl-user-img aw-tl-user-img-screenshot'
              : 'aw-tl-user-img'
          }
          style={{ cursor: 'pointer' }}
          onClick={() => setPreviewUrl(urls[im.fileKey])}
        />
      ))}
      {previewUrl ? (
        <div className="aw-tl-image-preview" onClick={() => setPreviewUrl(null)}>
          <img src={previewUrl} alt="preview" className="aw-tl-image-preview-img" />
          <button type="button" className="aw-tl-image-preview-close" aria-label="Close">
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** LLM retry countdown: targetAt is an absolute timestamp; shows "retrying..." at zero. */
function RetryCountdown({ targetAt }: { targetAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((targetAt - now) / 1000));
  return <span>{seconds > 0 ? `Retry in ${seconds}s` : 'Retrying…'}</span>;
}

function RowView({
  row,
  subAgentLiveMap,
  loadSubAgentSteps,
  loadFile,
  onRespondClarify,
  onCancelClarify,
  retryState,
}: {
  row: TimelineRow;
  subAgentLiveMap: SubAgentLiveMap;
  loadSubAgentSteps: (subAgentRunId: number) => Promise<SubAgentTimelineItemVO[]>;
  loadFile: (fileKey: string) => Promise<string>;
  onRespondClarify: (runId: number, clarificationId: string, response: string) => void;
  onCancelClarify?: () => void;
  retryState?: {
    runId: number;
    attempt?: number | null;
    max?: number | null;
    remainingMs: number;
  } | null;
}) {
  const c = row.content || {};
  const isUser = row.kind === 'user';
  const isAssistant = row.kind === 'assistant';

  if (row.kind === 'compaction') {
    const text = c.text || '';
    const running = displayState(row) === RUN_STATE.RUNNING;
    const failed = displayState(row) === RUN_STATE.FAILED || displayState(row) === TOOL_STATE.FAILED;
    return (
      <div className="aw-tl-compaction">
        <div className="aw-tl-divider">
          {running ? (
            <span className="aw-running-dot" />
          ) : failed ? (
            <CloseIcon size={12} className="aw-icon-failed" />
          ) : (
            <RefreshIcon />
          )}
          <span>{row.title || 'Context compaction'}</span>
        </div>
        {text ? (
          <div className="aw-tl-compaction-body">
            <Md text={text} />
          </div>
        ) : running ? (
          <div className="aw-tl-compaction-hint">(Compacting…)</div>
        ) : null}
      </div>
    );
  }

  if (row.kind === 'run_status') {
    const state = displayState(row);
    const terminal =
      state === RUN_STATE.COMPLETED || state === RUN_STATE.FAILED || state === RUN_STATE.CANCELLED;
    const duration = formatDuration(c.durationMs);
    const rawText = String(c.text || row.title || '');
    // Strip the backend status prefix (error/stop/pause/hourglass/play), using a red cross for failures
    const text = rawText.replace(/^[❌⏹️⏸️⏳▶️]\s*/u, '');
    const parts = [
      text,
      terminal ? duration : '',
      terminal ? c.modelName : '',
    ].filter((p): p is string => !!p);
    const failed =
      /fail|失败|错误/i.test(text) || String(displayState(row)) === RUN_STATE.FAILED;
    const retryActive =
      retryState != null &&
      Number(row.runId) === Number(retryState.runId) &&
      state === RUN_STATE.WAITING &&
      String(row.subtype ?? '').toUpperCase() === 'LLM_RETRY';
    const retryTarget = retryActive
      ? Date.now() + Math.max(0, Number(retryState.remainingMs) || 0)
      : null;
    return (
      <div className="aw-tl-divider">
        {state === RUN_STATE.RUNNING ? (
          <span className="aw-running-dot" />
        ) : state === RUN_STATE.WAITING ? (
          <ClockIcon />
        ) : state === 'RESUMED' ? (
          <RefreshIcon size={12} />
        ) : failed ? (
          <CloseIcon size={12} className="aw-icon-failed" />
        ) : state === RUN_STATE.AWAITING_USER ? (
          <PauseIcon size={12} />
        ) : (
          <CheckIcon size={12} />
        )}
        <span>{parts.join(' · ') || text}</span>
        {retryTarget != null ? (
          <>
            <span>·</span>
            <RetryCountdown targetAt={retryTarget} />
          </>
        ) : null}
        {terminal ? <UsageChip usage={c.usage ?? undefined} /> : null}
      </div>
    );
  }

  const body = (() => {
    switch (row.kind) {
      case 'user':
        return (
          <span className="aw-tl-user-body">
            <UserImages images={c.images} loadFile={loadFile} />
            <span>{c.text || row.title || ''}</span>
          </span>
        );
      case 'assistant':
        return <AssistantRow row={row} />;
      case 'tool':
        return <ToolRow row={row} loadFile={loadFile} />;
      case 'tool_approval':
        return <ToolApprovalRow row={row} />;
      case 'clarification':
        return (
          <ClarifyRow
            row={row}
            onRespondClarify={onRespondClarify}
            onCancelClarify={onCancelClarify}
          />
        );
      case 'subagent':
        return (
          <SubAgentCard
            row={row}
            subAgentLiveMap={subAgentLiveMap}
            loadSubAgentSteps={loadSubAgentSteps}
            loadFile={loadFile}
          />
        );
      case 'error':
        return <span style={{ color: '#9ca3af' }}>{c.text || row.title}</span>;
      default:
        return <span>{c.text || row.title || ''}</span>;
    }
  })();

  if (isUser) {
    return (
      <div className="aw-tl-user aw-tl-copy-hover">
        <div>
          <div className="aw-tl-user-bubble">{body}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <CopyBtn text={c.text || row.title || ''} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`aw-tl-card${isAssistant ? ' aw-tl-copy-hover' : ''}`}>
      {body}
    </div>
  );
}

/** Parallel sub-agents: merge multiple subagent rows sharing a parentToolCallId into horizontal tabs. */
function ParallelSubAgentTabs({
  members,
  subAgentLiveMap,
  loadSubAgentSteps,
  loadFile,
}: {
  members: TimelineRow[];
  subAgentLiveMap: SubAgentLiveMap;
  loadSubAgentSteps: (subAgentRunId: number) => Promise<SubAgentTimelineItemVO[]>;
  loadFile: (fileKey: string) => Promise<string>;
}) {
  const [active, setActive] = useState(0);
  const idx = Math.min(active, members.length - 1);
  return (
    <div className="aw-subagent-tabs">
      <div className="aw-subagent-tabbar">
        {members.map((m, i) => (
          <button
            key={m.seq}
            type="button"
            className={`aw-subagent-tab${i === idx ? ' active' : ''}`}
            onClick={() => setActive(i)}
          >
            {stripSubAgentMarkerPrefix(m.content?.displayName || m.title) ||
              `Agent ${i + 1}`}
          </button>
        ))}
      </div>
      <SubAgentCard
        row={members[idx]}
        subAgentLiveMap={subAgentLiveMap}
        loadSubAgentSteps={loadSubAgentSteps}
        loadFile={loadFile}
      />
    </div>
  );
}

export function WidgetTimeline({
  rows,
  hasMore,
  loadingOlder,
  onLoadOlder,
  pendingUserRows = [],
  subAgentLiveMap,
  loadSubAgentSteps,
  loadFile,
  onRespondClarify,
  onCancelClarify,
  preparingTool,
  retryState,
}: WidgetTimelineProps) {
  // Multiple subagent rows sharing a parentToolCallId (>=2) are merged into parallel tabs
  const items = useMemo(() => {
    const groups = new Map<string, TimelineRow[]>();
    for (const r of rows) {
      if (isInternalToolRow(r)) {
        continue;
      }
      if (r.kind !== 'subagent') continue;
      const pid = r.content?.parentToolCallId;
      if (pid == null || pid === '') continue;
      const k = String(pid);
      const arr = groups.get(k) ?? [];
      arr.push(r);
      groups.set(k, arr);
    }
    const multi = new Set<string>();
    for (const [k, v] of groups) {
      if (v.length >= 2) multi.add(k);
    }
    const emitted = new Set<string>();
    const out: ReactNode[] = [];
    for (const row of rows) {
      // The wait/suspend state is shown independently by WaitRow; drawing another run_status line would duplicate it and mislead with run-level elapsed time.
      // LLM retries (subtype=LLM_RETRY) are kept: this is the only row where the user can see the failure reason and retry progress.
      if (
        row.kind === 'run_status' &&
        ['WAITING', 'RESUMED'].includes(String(row.state ?? '').toUpperCase()) &&
        String(row.subtype ?? '').toUpperCase() !== 'LLM_RETRY'
      ) {
        continue;
      }
      const pid = row.kind === 'subagent' ? row.content?.parentToolCallId : null;
      const k = pid != null && pid !== '' ? String(pid) : '';
      if (k && multi.has(k)) {
        if (emitted.has(k)) continue;
        emitted.add(k);
        out.push(
          <div key={`grp-${k}`} className="aw-tl-row">
            <ParallelSubAgentTabs
              members={groups.get(k)!}
              subAgentLiveMap={subAgentLiveMap}
              loadSubAgentSteps={loadSubAgentSteps}
              loadFile={loadFile}
            />
          </div>,
        );
        continue;
      }
      const key =
        row.seq < 0 ? `p-${row.refSubAgentRunId ?? 'x'}` : String(row.seq);
      out.push(
        <div key={key} className="aw-tl-row">
          <RowView
            row={row}
            subAgentLiveMap={subAgentLiveMap}
            loadSubAgentSteps={loadSubAgentSteps}
            loadFile={loadFile}
            onRespondClarify={onRespondClarify}
            onCancelClarify={onCancelClarify}
            retryState={retryState}
          />
        </div>,
      );
    }
    return out;
  }, [rows, subAgentLiveMap, loadSubAgentSteps, loadFile, onRespondClarify, onCancelClarify, retryState]);

  return (
    <div className="aw-tl">
      {hasMore ? (
        <button
          type="button"
          className="aw-tl-older"
          disabled={loadingOlder}
          onClick={onLoadOlder}
        >
          {loadingOlder ? 'Loading earlier messages…' : 'Load earlier messages'}
        </button>
      ) : null}
      {rows.length === 0 && pendingUserRows.length === 0 ? (
        <div className="aw-tl-empty">(No messages yet)</div>
      ) : (
        <>
          {items}
          {pendingUserRows.map((row) => (
            <div key={`local-${row.seq}`} className="aw-tl-row">
              <RowView
                row={row}
                subAgentLiveMap={subAgentLiveMap}
                loadSubAgentSteps={loadSubAgentSteps}
                loadFile={loadFile}
                onRespondClarify={onRespondClarify}
                onCancelClarify={onCancelClarify}
              />
            </div>
          ))}
        </>
      )}
      {preparingTool ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 0',
            color: '#6b7280',
            fontSize: 12,
          }}
        >
          <RefreshIcon />
          <span>{preparingTool.name || 'Tool'} · generating call arguments…</span>
        </div>
      ) : null}
    </div>
  );
}