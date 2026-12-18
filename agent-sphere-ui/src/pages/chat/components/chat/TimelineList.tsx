import {
  ArrowRightOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  CodeOutlined,
  CopyOutlined,
  DislikeFilled,
  DislikeOutlined,
  DownOutlined,
  ExportOutlined,
  FileTextOutlined,
  GlobalOutlined,
  LikeFilled,
  LikeOutlined,
  LoadingOutlined,
  MessageOutlined,
  PauseCircleOutlined,
  ReadOutlined,
  RightOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ShareAltOutlined,
  StopOutlined,
  SyncOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import XMarkdown from '@ant-design/x-markdown';
import {
  COMPLETED_TIMELINE_STATES,
  TIMELINE_STATE,
  TODO_STATUS,
} from '@/constants/timeline';
import { TIMING } from '@/constants/timing';
import {
  DEFAULT_RENDER_LIMIT,
  displayState,
  formatDuration,
  formatWaitClock,
  formatWaitDuration,
  isBackgroundPromptRow,
  isInternalToolRow,
  isSucceededState,
  KIND_LABEL_KEY,
  parallelGroupKey,
  parseJsonArray,
  parseWaitView,
  prettyJsonSafe,
  RENDER_LIMIT_STEP,
  subAgentMemberKey,
  TEXT_MATCH_MODE_LABEL,
  toFiniteNumber,
} from './timelineModel';
import '@ant-design/x-markdown/es/XMarkdown/index.css';
import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Checkbox,
  Divider,
  Image,
  Modal,
  Radio,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { agentApi } from '@/services/agentSphere/api';
import { getWebOrigin } from '@/utils/runtimeEnv';
import { useStyles } from '../../style';
import UsageChip, { formatTokens } from '../Usage';
import { stripSubAgentMarkerPrefix } from './subAgentMarker';
import type { SubAgentLiveMap } from './subAgentTypes';
import {
  backgroundJobScreenshotImages,
  browserResult,
  cliView,
  docSummary,
  docSummaryZh,
  extractTodos,
  genericSummary,
  isBrowserTool,
  progressView,
  readToolResultView,
  searchResultView,
  skillView,
  type TodoItem,
  type ToolFamily,
  textContainsView,
  todoProgress,
  todoTotal,
  toolCallReason,
  toolFamily,
  toolResultText,
  webPageView,
} from './toolRenderers';

/**
 * Display state: run_status uses the row snapshot state (one run may have several waiting/resume/
 * terminal rows), while other kinds prefer content.state overridden by the backend from source
 * tables.
 * The timeline snapshot state is only a fallback when content is missing and does not take part
 * in any control decisions.
 */
/**
 * Streaming Markdown throttling: content changes on every token, but re-parsing the whole block
 * does not need 60fps.
 * Non-streaming (ms=0) returns the value as is with no added delay.
 */
function useThrottledValue<T>(value: T, ms: number): T {
  const [throttled, setThrottled] = useState(value);
  useEffect(() => {
    if (!ms) {
      setThrottled(value);
      return;
    }
    const timer = window.setTimeout(() => setThrottled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return ms ? throttled : value;
}

interface TimelineListProps {
  rows: any[];
  hasMore: boolean;
  sessionId?: number;
  onLoadOlder: () => void;
  onRespondClarify?: (c: any, resp: string) => void;
  onCancelClarification?: (row: any) => void;
  onOpenToolApproval?: (row: any) => void;
  loadSubAgentSteps?: (subId: number) => Promise<any[]>;
  subAgentLive?: SubAgentLiveMap;
  preparingTool?: { publishId?: string; name?: string } | null;
  /** LLM retry countdown: from /runtime/{sid}/state, matched to run_status rows by run. */
  retryState?: {
    runId: number;
    attempt?: number | null;
    max?: number | null;
    remainingMs: number;
  } | null;
  onWithdrawQueued?: (messageId: string) => void;
  /** Move a running sync tool card to background observation. */
  onBackgroundTool?: (row: any) => Promise<void> | void;
  /** Stop a running background job (shared with the floating dock). */
  onStopBackgroundJob?: (jobId: string) => Promise<void> | void;
  stoppingBackgroundJobIds?: Record<string, boolean>;
}

/** Assistant RUNNING state: a bouncing dot (not rendered, simply gone, in terminal states). */
function RunningDot() {
  const { styles } = useStyles();
  return <span className={styles.runningDot} />;
}

/** One-click copy: click to copy to the clipboard, show "copied", then restore the icon to a check mark. */
function CopyButton({ text }: { text: string }) {
  const { message } = App.useApp();
  const intl = useIntl();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const onCopy = () => {
    if (!text) return;
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(true);
        message.success(
          intl.formatMessage({ id: 'chat.copied', defaultMessage: 'Copied' }),
        );
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(
          () => setCopied(false),
          TIMING.COPY_RESET_MS,
        );
      })
      .catch(() =>
        message.error(
          intl.formatMessage({
            id: 'pages.chat.copyFailed',
            defaultMessage: 'Copy failed',
          }),
        ),
      );
  };
  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);
  return (
    <Button
      type="text"
      size="small"
      icon={copied ? <CheckOutlined /> : <CopyOutlined />}
      onClick={onCopy}
      title={intl.formatMessage({
        id: 'pages.chat.copy',
        defaultMessage: 'Copy',
      })}
      style={{
        width: 24,
        height: 24,
        padding: 0,
        border: '1px solid #e5e7eb',
        borderRadius: 6,
        background: '#fff',
        color: '#8c8c8c',
      }}
    />
  );
}

function StateTag({ state, small }: { state?: string; small?: boolean }) {
  const color =
    state === TIMELINE_STATE.COMPLETED ||
    state === TIMELINE_STATE.TOOL_SUCCEEDED ||
    state === 'ANSWERED'
      ? 'success'
      : state === TIMELINE_STATE.FAILED ||
          state === TIMELINE_STATE.TOOL_FAILED ||
          state === TIMELINE_STATE.CANCELLED ||
          state === TIMELINE_STATE.TIMEOUT
        ? 'error'
        : 'processing';
  return (
    <Tag
      color={color}
      style={
        small ? { margin: 0, fontSize: 11, color: '#8c8c8c' } : { margin: 0 }
      }
    >
      {state || TIMELINE_STATE.RUNNING}
    </Tag>
  );
}

/** Expandable block with self-managed collapse state: clicking toggles only this block, no longer collapses the whole card; controlled when open/onToggle are passed; faint dims it (used by tool cards). */
function Block({
  defaultOpen = false,
  title,
  children,
  open,
  onToggle,
  faint = false,
}: {
  defaultOpen?: boolean;
  title: string;
  children: React.ReactNode;
  open?: boolean;
  onToggle?: () => void;
  faint?: boolean;
}) {
  const [selfOpen, setSelfOpen] = useState(defaultOpen);
  const isOpen = open !== undefined ? open : selfOpen;
  const toggle = () => (onToggle ? onToggle() : setSelfOpen((o) => !o));
  return (
    <div style={{ marginTop: 4 }}>
      <Button
        type="link"
        size="small"
        onClick={toggle}
        style={{
          padding: 0,
          fontSize: faint ? 11 : 12,
          color: faint ? '#999' : undefined,
        }}
      >
        {isOpen ? <DownOutlined /> : <RightOutlined />} {title}
      </Button>
      {isOpen && <div style={{ marginTop: 4 }}>{children}</div>}
    </div>
  );
}

function AssistantCard({ row, sessionId, isLatest, preparingTool }: any) {
  const intl = useIntl();
  const { message } = App.useApp();
  const content = row.content || {};
  const thinking =
    typeof content.thinking === 'string' ? content.thinking.trim() : '';
  const reply = typeof content.reply === 'string' ? content.reply.trim() : '';
  const hasThinking = thinking.length > 0 && thinking !== '{}';
  const hasReply = reply.length > 0 && reply !== '{}';
  const isRunning =
    !displayState(row) || displayState(row) === TIMELINE_STATE.RUNNING;
  const streaming = Boolean(isLatest && isRunning);
  const renderedReply = useThrottledValue(reply, streaming ? 120 : 0);
  const [thinkingOpen, setThinkingOpen] = useState(
    Boolean(isLatest && !hasReply && isRunning),
  );
  const [feedback, setFeedback] = useState<string | undefined>(
    content.feedback,
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [shareCount, setShareCount] = useState(3);
  const thinkingBoxRef = useRef<HTMLPreElement | null>(null);
  useEffect(() => {
    setFeedback(content.feedback);
  }, [content.feedback]);
  useEffect(() => {
    if (hasReply || !isLatest || !isRunning) setThinkingOpen(false);
  }, [hasReply, isLatest, isRunning]);
  useEffect(() => {
    if (!thinkingOpen) return;
    const el = thinkingBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thinking, thinkingOpen]);

  const seconds =
    content.durationMs != null && Number(content.durationMs) > 0
      ? Math.max(1, Math.round(Number(content.durationMs) / 1000))
      : null;
  const isThinking = hasThinking && !hasReply;
  const interactionId = row.refInteractionId;
  const submitFeedback = async (value: 'LIKE' | 'DISLIKE') => {
    if (!sessionId || interactionId == null) return;
    const next = feedback === value ? 'NONE' : value;
    const previous = feedback;
    setFeedback(next === 'NONE' ? undefined : next);
    try {
      await agentApi.sessions.feedback(
        sessionId,
        interactionId,
        row.runId,
        next,
      );
    } catch (e: any) {
      setFeedback(previous);
      message.error(e?.message || 'Feedback failed');
    }
  };
  const share = async () => {
    if (!sessionId || row.runId == null) return;
    try {
      const res = await agentApi.sessions.share(
        sessionId,
        row.runId,
        shareCount,
      );
      if (res?.shareToken) {
        setShareOpen(false);
        window.open(
          `${getWebOrigin()}/share/${res.shareToken}`,
          '_blank',
          'noopener,noreferrer',
        );
      }
    } catch (e: any) {
      message.error(e?.message || 'Share failed');
    }
  };

  return (
    <div>
      {hasThinking && (
        <div>
          <button
            type="button"
            onClick={() => setThinkingOpen((v) => !v)}
            style={{
              padding: 0,
              border: 'none',
              background: 'transparent',
              color: '#8c8c8c',
              fontWeight: 600,
              fontSize: 12,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {isThinking
              ? intl.formatMessage({
                  id: 'pages.chat.assistant.thinking',
                  defaultMessage: 'Thinking',
                })
              : seconds != null
                ? intl.formatMessage(
                    {
                      id: 'pages.chat.assistant.thoughtForSeconds',
                      defaultMessage: 'Thought for {seconds}s',
                    },
                    { seconds },
                  )
                : intl.formatMessage({
                    id: 'pages.chat.assistant.thought',
                    defaultMessage: 'Thought',
                  })}
            {thinkingOpen ? <DownOutlined /> : <RightOutlined />}
          </button>
          {thinkingOpen && (
            <pre
              ref={thinkingBoxRef}
              style={{
                whiteSpace: 'pre-wrap',
                fontSize: 12,
                color: '#8c8c8c',
                maxHeight: 240,
                overflow: 'auto',
                marginTop: 4,
              }}
            >
              {thinking}
            </pre>
          )}
        </div>
      )}
      {hasReply && (
        <div style={{ fontSize: 13 }}>
          <XMarkdown content={renderedReply} />
        </div>
      )}
      {isLatest && preparingTool ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: '#8c8c8c',
            marginTop: 6,
          }}
        >
          <LoadingOutlined spin style={{ fontSize: 12 }} />
          <span>
            {preparingTool.name ||
              intl.formatMessage({
                id: 'pages.chat.tool.tool',
                defaultMessage: 'Tool',
              })}{' '}
            ·{' '}
            {intl.formatMessage({
              id: 'pages.chat.tool.preparingArguments',
              defaultMessage: 'Generating call arguments…',
            })}
          </span>
        </div>
      ) : null}
      {(hasReply || hasThinking) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 6,
          }}
        >
          <Button
            type="text"
            size="small"
            icon={feedback === 'LIKE' ? <LikeFilled /> : <LikeOutlined />}
            onClick={() => submitFeedback('LIKE')}
            title={intl.formatMessage({
              id: 'pages.chat.assistant.like',
              defaultMessage: 'Like',
            })}
          />
          <Button
            type="text"
            size="small"
            icon={
              feedback === 'DISLIKE' ? <DislikeFilled /> : <DislikeOutlined />
            }
            onClick={() => submitFeedback('DISLIKE')}
            title={intl.formatMessage({
              id: 'pages.chat.assistant.dislike',
              defaultMessage: 'Dislike',
            })}
          />
          <Button
            type="text"
            size="small"
            icon={<ShareAltOutlined />}
            onClick={() => setShareOpen(true)}
            title={intl.formatMessage({
              id: 'pages.chat.assistant.share',
              defaultMessage: 'Share',
            })}
          />
          {hasReply && <CopyButton text={reply} />}
        </div>
      )}
      <UsageChip usage={content.usage} />
      <Modal
        open={shareOpen}
        title={intl.formatMessage({
          id: 'pages.chat.assistant.shareTitle',
          defaultMessage: 'Share conversation',
        })}
        onCancel={() => setShareOpen(false)}
        onOk={share}
        okText={intl.formatMessage({
          id: 'pages.chat.assistant.shareConfirm',
          defaultMessage: 'Create link',
        })}
        cancelText={intl.formatMessage({
          id: 'pages.chat.assistant.cancel',
          defaultMessage: 'Cancel',
        })}
      >
        <div style={{ marginBottom: 8, color: '#8c8c8c' }}>
          {intl.formatMessage({
            id: 'pages.chat.assistant.shareCountHint',
            defaultMessage: 'Choose how many conversation turns to share',
          })}
        </div>
        <Radio.Group
          value={shareCount}
          onChange={(e) => setShareCount(e.target.value)}
        >
          <Radio.Button value={1}>1</Radio.Button>
          <Radio.Button value={3}>3</Radio.Button>
          <Radio.Button value={5}>5</Radio.Button>
          <Radio.Button value={10}>10</Radio.Button>
        </Radio.Group>
      </Modal>
    </div>
  );
}

const TODO_STYLE: Record<
  string,
  {
    color?: string;
    strikethrough?: boolean;
    muted?: boolean;
    indeterminate?: boolean;
  }
> = {
  completed: { color: '#389e0d', strikethrough: true },
  in_progress: { color: '#d46b08', indeterminate: true },
  pending: {},
  cancelled: { color: '#8c8c8c', strikethrough: true, muted: true },
};

const PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

function sortTodos(todos: TodoItem[]): TodoItem[] {
  return [...todos].sort(
    (a, b) =>
      (PRIORITY_ORDER[a.priority ?? ''] ?? 9) -
      (PRIORITY_ORDER[b.priority ?? ''] ?? 9),
  );
}

function formatToolDuration(ms?: number) {
  if (typeof ms !== 'number' || ms < 0) return '';
  if (ms < 1000) return `${ms}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s`;
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m${Math.round(seconds % 60)}s`;
}

/** Durations beyond this are treated as slow tools (red + ⚠). */
const SLOW_TOOL_MS = TIMING.SLOW_TOOL_MS;

/** Tool duration: over 5s is a slow tool, flagged in red with ⚠. */
function ToolDuration({ ms }: { ms?: number }) {
  const intl = useIntl();
  const text = formatToolDuration(ms);
  if (!text || typeof ms !== 'number') return null;
  const slow = ms >= SLOW_TOOL_MS;
  return (
    <div
      title={intl.formatMessage({
        id: slow ? 'pages.chat.tool.slowTool' : 'pages.chat.tool.toolDuration',
        defaultMessage: slow ? 'Slow tool' : 'Tool duration',
      })}
      style={{
        marginTop: 4,
        fontSize: 10.5,
        color: slow ? '#cf1322' : '#a0a0a0',
        userSelect: 'none',
      }}
    >
      {slow ? `⚠ ${text}` : text}
    </div>
  );
}

/** Long-content preview: offer a modal once the body exceeds the threshold, keeping the full text out of the timeline. */
function ContentPreviewButton({
  title,
  content,
}: {
  title: string;
  content?: string | null;
}) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  if (!content || content.length < 200) return null;
  return (
    <>
      <Button
        type="link"
        size="small"
        style={{ padding: 0, height: 'auto', fontSize: 11 }}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        {intl.formatMessage(
          {
            id: 'pages.chat.tool.previewChars',
            defaultMessage: 'Preview ({count} chars)',
          },
          { count: content.length },
        )}
      </Button>
      <Modal
        open={open}
        title={title}
        footer={null}
        width={760}
        onCancel={() => setOpen(false)}
      >
        <pre
          style={{
            margin: 0,
            maxHeight: '60vh',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontSize: 12,
            lineHeight: 1.6,
          }}
        >
          {content}
        </pre>
      </Modal>
    </>
  );
}

/** Fold arguments + result into one collapsible block so each tool does not take two rows of raw JSON. */
function RawDataBlock({ content, label }: { content: any; label?: string }) {
  const intl = useIntl();
  return (
    <details style={{ marginTop: 5 }}>
      <summary
        style={{
          cursor: 'pointer',
          fontSize: 10.5,
          color: '#a0a0a0',
          userSelect: 'none',
        }}
      >
        {label ||
          intl.formatMessage({
            id: 'pages.chat.tool.rawData',
            defaultMessage: 'Raw data',
          })}
      </summary>
      <div style={{ marginTop: 4, fontSize: 10, color: '#a0a0a0' }}>
        {intl.formatMessage({
          id: 'pages.chat.tool.arguments',
          defaultMessage: 'Arguments',
        })}
      </div>
      <pre
        style={{
          whiteSpace: 'pre-wrap',
          fontSize: 10.5,
          color: '#999',
          maxHeight: 120,
          overflow: 'auto',
          margin: '2px 0 0',
        }}
      >
        {prettyJsonSafe(content.args)}
      </pre>
      <div style={{ marginTop: 4, fontSize: 10, color: '#a0a0a0' }}>
        {intl.formatMessage({
          id: 'pages.chat.tool.result',
          defaultMessage: 'Result',
        })}
      </div>
      <pre
        style={{
          whiteSpace: 'pre-wrap',
          fontSize: 10.5,
          color: '#999',
          maxHeight: 120,
          overflow: 'auto',
          margin: '2px 0 0',
        }}
      >
        {prettyJsonSafe(content.artifact)}
      </pre>
    </details>
  );
}

function TodoCard({ content }: { content: any }) {
  const intl = useIntl();
  const todos = extractTodos(content);
  const realTotal = todoTotal(content);
  const { done } = todoProgress(todos);
  const total = Math.max(realTotal, todos.length);
  const sorted = sortTodos(todos);
  const summaryChip =
    total > 0 ? (
      <Tag
        style={{
          fontSize: 10,
          lineHeight: '16px',
          color: done === total ? '#389e0d' : '#d46b08',
        }}
      >
        {intl.formatMessage(
          {
            id: 'pages.chat.tool.completedCount',
            defaultMessage: '{done}/{total} completed',
          },
          { done, total },
        )}
      </Tag>
    ) : null;
  return (
    <div
      style={{
        marginTop: 4,
        borderRadius: 8,
        padding: '8px 12px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          marginBottom: 4,
        }}
      >
        <span style={{ fontSize: 12, opacity: 0.7 }}>☑️</span>
        <Typography.Text style={{ fontSize: 12, color: '#8c8c8c' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.todoProgress',
            defaultMessage: 'Todo progress',
          })}
        </Typography.Text>
        {summaryChip}
      </div>
      {todos.length === 0 ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.noTodos',
            defaultMessage: 'No todo items',
          })}
        </Typography.Text>
      ) : (
        sorted.map((t, i) => {
          const st = TODO_STYLE[t.status ?? ''] ?? TODO_STYLE.pending;
          return (
            <div
              key={`${t.content}-${t.status ?? ''}`}
              data-todo-index={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '2px 0',
                opacity: st.muted ? 0.55 : 1,
              }}
            >
              <Checkbox
                checked={t.status === TODO_STATUS.COMPLETED}
                indeterminate={st.indeterminate}
                disabled
              />
              <Typography.Text
                style={{
                  fontSize: 12,
                  color: st.color || undefined,
                  textDecoration: st.strikethrough ? 'line-through' : undefined,
                }}
              >
                {t.content}
              </Typography.Text>
              {t.priority === 'high' && (
                <Tag
                  color="red"
                  style={{ fontSize: 9, lineHeight: '15px', marginLeft: 4 }}
                >
                  high
                </Tag>
              )}
              {(t.skillId != null || t.stepId) && (
                <Tag
                  color="purple"
                  style={{ fontSize: 9, lineHeight: '15px', marginLeft: 4 }}
                  title={
                    t.skillId != null && t.stepId
                      ? intl.formatMessage(
                          {
                            id: 'pages.chat.tool.skillStepTitle',
                            defaultMessage: 'Skill #{skillId} · Step {stepId}',
                          },
                          { skillId: t.skillId, stepId: t.stepId },
                        )
                      : t.skillId != null
                        ? intl.formatMessage(
                            {
                              id: 'pages.chat.tool.skillTitle',
                              defaultMessage: 'Skill #{skillId}',
                            },
                            { skillId: t.skillId },
                          )
                        : intl.formatMessage(
                            {
                              id: 'pages.chat.tool.stepTitle',
                              defaultMessage: 'Step {stepId}',
                            },
                            { stepId: t.stepId },
                          )
                  }
                >
                  {t.skillId != null ? `skill#${t.skillId}` : ''}
                  {t.stepId ? ` ${t.stepId}` : ''}
                </Tag>
              )}
            </div>
          );
        })
      )}
      <RawDataBlock content={content} />
    </div>
  );
}

function DocCard({ content }: { content: any }) {
  const intl = useIntl();
  const isEn = intl.locale === 'en-US';
  const summary = isEn ? docSummary(content) : docSummaryZh(content);
  const artifact = content.artifact;
  let artifactObj: any = null;
  try {
    artifactObj = artifact ? JSON.parse(artifact) : null;
  } catch {
    artifactObj = null;
  }
  let argsObj: any = null;
  try {
    argsObj = content.args ? JSON.parse(content.args) : null;
  } catch {
    argsObj = null;
  }
  const meta = content.meta || {};
  const documentId =
    meta.documentId != null ? meta.documentId : artifactObj?.documentId;
  const contentChars =
    typeof meta.chars === 'number'
      ? meta.chars
      : typeof artifactObj?.content === 'string'
        ? artifactObj.content.length
        : typeof argsObj?.content === 'string'
          ? argsObj.content.length
          : null;
  const totalLines =
    meta.totalLines != null
      ? meta.totalLines
      : typeof artifactObj?.totalLines === 'number'
        ? artifactObj.totalLines
        : null;
  const version = meta.version != null ? meta.version : artifactObj?.version;
  const documentTitle =
    [meta.title, artifactObj?.title, argsObj?.title]
      .find((value) => typeof value === 'string' && value.trim())
      ?.trim() || '';
  const documentContent =
    typeof artifactObj?.content === 'string'
      ? artifactObj.content
      : typeof argsObj?.content === 'string'
        ? argsObj.content
        : '';
  const artifactPreview =
    typeof artifactObj?.preview === 'string' ? artifactObj.preview : '';
  return (
    <div style={{ marginTop: 4 }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}
      >
        <FileTextOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
        <Typography.Text
          style={{ fontSize: 12, color: '#8c8c8c', flexShrink: 0 }}
        >
          {content.displayName ||
            intl.formatMessage({
              id: 'pages.chat.tool.docOperation',
              defaultMessage: 'Document operation',
            })}
        </Typography.Text>
        <ArrowRightOutlined
          style={{ fontSize: 11, color: '#a0a0a0', flexShrink: 0 }}
        />
        <Typography.Text
          strong
          title={summary}
          style={{
            fontSize: 12,
            minWidth: 0,
            maxWidth: 420,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {summary}
        </Typography.Text>
      </div>
      {(documentId != null || contentChars != null) && (
        <div style={{ marginTop: 4 }}>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 11, lineHeight: '16px' }}
          >
            {[
              documentId != null ? `documentId=${documentId}` : null,
              version != null ? `v${version}` : null,
              contentChars != null
                ? intl.formatMessage(
                    {
                      id: 'pages.chat.tool.charsCount',
                      defaultMessage: '{count} chars',
                    },
                    { count: contentChars.toLocaleString() },
                  )
                : null,
              totalLines != null
                ? intl.formatMessage(
                    {
                      id: 'pages.chat.tool.linesCount',
                      defaultMessage: '{count} lines',
                    },
                    { count: totalLines },
                  )
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography.Text>
          {(artifactPreview || documentTitle) && (
            <Typography.Text
              type="secondary"
              style={{ display: 'block', fontSize: 11, lineHeight: '16px' }}
            >
              {documentTitle ||
                intl.formatMessage({
                  id: 'pages.chat.tool.document',
                  defaultMessage: 'Document',
                })}
              {artifactPreview ? `: ${artifactPreview.slice(0, 60)}…` : ''}
            </Typography.Text>
          )}
          <div>
            <ContentPreviewButton
              title={
                documentTitle ||
                intl.formatMessage({
                  id: 'pages.chat.tool.document',
                  defaultMessage: 'Document',
                })
              }
              content={documentContent}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function GenericCard({
  content,
  family,
  hideJson = false,
  stateLabel,
}: {
  content: any;
  family: ToolFamily;
  hideJson?: boolean;
  stateLabel?: string;
}) {
  const intl = useIntl();
  const summary = genericSummary(content);
  const displayName =
    (intl.locale === 'en-US'
      ? content.displayNameEn || content.displayName
      : content.displayName || content.displayNameEn) ||
    (family === 'todo'
      ? intl.formatMessage({
          id: 'pages.chat.tool.todoWrite',
          defaultMessage: 'Todo write',
        })
      : content.toolName) ||
    intl.formatMessage({ id: 'pages.chat.tool.tool', defaultMessage: 'Tool' });
  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ToolOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
        <Typography.Text strong style={{ fontSize: 12, color: '#8c8c8c' }}>
          {displayName}
        </Typography.Text>
        {summary !== displayName && (
          <>
            <ArrowRightOutlined style={{ fontSize: 10, color: '#a0a0a0' }} />
            <Typography.Text style={{ fontSize: 12 }}>
              {summary}
            </Typography.Text>
          </>
        )}
        {stateLabel && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              color: '#ff4d4f',
            }}
          >
            <CloseOutlined style={{ fontSize: 10 }} />
            <Typography.Text style={{ fontSize: 12, color: '#ff4d4f' }}>
              {stateLabel}
            </Typography.Text>
          </span>
        )}
      </div>
      {!hideJson && <RawDataBlock content={content} />}
    </div>
  );
}

function ToolCardBody({ row }: any) {
  const intl = useIntl();
  const content = row.content || {};
  if (/^mcp_\d+_\d+$/.test(content.toolName || '')) {
    return <McpToolCard content={content} state={displayState(row)} />;
  }
  if (
    content.toolName === 'builtin_10' ||
    content.displayName === '等待' ||
    content.displayName === 'Wait'
  ) {
    return <WaitCard row={row} />;
  }
  if (
    content.toolName === 'builtin_13' ||
    content.displayName === '当前时间' ||
    content.displayName === 'Current Time'
  ) {
    return <CurrentTimeCard content={content} state={displayState(row)} />;
  }
  if (
    content.toolName === 'builtin_11' ||
    content.displayName === '文本包含判断' ||
    content.displayName === 'Text Contains'
  ) {
    return <TextContainsCard content={content} state={displayState(row)} />;
  }
  if (
    content.toolName === 'builtin_16' ||
    content.displayName === '报告进度' ||
    content.displayName === 'Progress'
  ) {
    return <ProgressCard content={content} state={displayState(row)} />;
  }
  if (
    content.toolName === 'builtin_4' ||
    content.displayName === '网页读取' ||
    content.displayName === 'Web Read'
  ) {
    return (
      <WebPageCard content={content} state={displayState(row)} kind="read" />
    );
  }
  if (
    content.toolName === 'builtin_2' ||
    content.displayName === '网页获取' ||
    content.displayName === 'Web Fetch'
  ) {
    return (
      <WebPageCard content={content} state={displayState(row)} kind="fetch" />
    );
  }
  if (
    content.toolName === 'builtin_8' ||
    content.displayName === '技能库' ||
    content.displayName === 'Skill Library'
  ) {
    return (
      <SkillCard content={content} state={displayState(row)} kind="library" />
    );
  }
  if (
    content.toolName === 'builtin_9' ||
    content.displayName === '技能管理' ||
    content.displayName === 'Skill Manage'
  ) {
    return (
      <SkillCard content={content} state={displayState(row)} kind="manage" />
    );
  }
  if (
    content.toolName === 'builtin_14' ||
    /回读工具结果|read tool result/i.test(content.displayName || '')
  ) {
    return <ReadToolResultCard content={content} state={displayState(row)} />;
  }
  if (/^cli_\d+$/.test(content.toolName || '')) {
    return <CliCard content={content} state={displayState(row)} />;
  }
  if (
    content.toolName === 'builtin_5' ||
    isBrowserTool(content, content.displayName)
  ) {
    return <BrowserCard content={content} state={displayState(row)} />;
  }
  const family = toolFamily(content, content.displayName);
  const name =
    (intl.locale === 'en-US'
      ? content.displayNameEn || content.displayName
      : content.displayName || content.displayNameEn) ||
    row.title ||
    intl.formatMessage({ id: 'pages.chat.tool.tool', defaultMessage: 'Tool' });
  // The "delegate sub-agent" tool call is fully shown below by SubAgentCard, so the top title
  // row is redundant and hidden.
  const isDelegate = /委派|子 ?agent/i.test(name);
  // Browser tools: the backend encodes timeouts/failures into artifact (the snapshot state is
  // always SUCCEEDED), so the real state is parsed from artifact here.
  const isBrowser = isBrowserTool(content, content.displayName);
  const isSkillLibrary =
    content.toolName === 'builtin_8' || /技能库|skill library/i.test(name);
  const brow = browserResult(content, content.displayName);
  const stateLabel = brow.failed
    ? brow.errorCategory === 'timeout'
      ? 'timeout'
      : 'failed'
    : undefined;
  // Browser/doc: the top title row is redundant, rendered by GenericCard/DocCard itself, so hide it here.
  const hideTitleRow = isDelegate || family === 'doc' || isBrowser;
  return (
    <div>
      {!hideTitleRow && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ToolOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
          <Typography.Text strong style={{ fontSize: 12, color: '#8c8c8c' }}>
            {name}
          </Typography.Text>
          {family !== 'todo' && <StateTag state={displayState(row)} small />}
        </div>
      )}
      {Array.isArray(content.images) && content.images.length > 0 && (
        <UserImages images={content.images} />
      )}
      {family === 'todo' ? (
        <TodoCard content={content} />
      ) : family === 'doc' ? (
        <DocCard content={content} />
      ) : (
        <GenericCard
          content={content}
          family={family}
          hideJson={isDelegate || isBrowser || isSkillLibrary}
          stateLabel={stateLabel}
        />
      )}
    </div>
  );
}

function ToolCard({ row, onBackgroundTool }: any) {
  const intl = useIntl();
  const [backgrounding, setBackgrounding] = useState(false);
  const duration = row?.content?.meta?.durationMs;
  const reason = toolCallReason(row?.content || {});
  const content = row?.content || {};
  const isWait =
    content.toolName === 'builtin_10' ||
    content.displayName === '等待' ||
    content.displayName === 'Wait';
  const canBackground =
    Boolean(content.backgroundable) &&
    !content.backgrounded &&
    !isWait &&
    typeof onBackgroundTool === 'function';
  const moveToBackground = async () => {
    if (backgrounding) return;
    setBackgrounding(true);
    try {
      await onBackgroundTool(row);
    } finally {
      setBackgrounding(false);
    }
  };
  return (
    <div>
      <ToolCardBody row={row} />
      {canBackground && (
        <div style={{ marginTop: 6 }}>
          <Button
            size="small"
            icon={<ExportOutlined />}
            loading={backgrounding}
            onClick={() => void moveToBackground()}
          >
            {intl.formatMessage({
              id: 'pages.chat.backgroundJob.move',
              defaultMessage: 'Run in background',
            })}
          </Button>
        </div>
      )}
      {reason && (
        <div
          title={reason}
          style={{
            marginTop: 4,
            maxWidth: 560,
            fontSize: 11,
            lineHeight: '16px',
            color: '#8c8c8c',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {intl.formatMessage({
            id: 'pages.chat.tool.reason',
            defaultMessage: 'Reason: ',
          })}
          {reason.slice(0, 120)}
        </div>
      )}
      {!isWait && (
        <ToolDuration
          ms={typeof duration === 'number' ? duration : undefined}
        />
      )}
    </div>
  );
}

function WaitCard({ row }: any) {
  const intl = useIntl();
  const content = row?.content ?? {};
  const state = String(displayState(row) ?? '').toLowerCase();
  const failed = state === TIMELINE_STATE.TOOL_FAILED || state === 'error';
  const cancelled = state === TIMELINE_STATE.TOOL_CANCELLED;
  const completed =
    !failed && !cancelled && COMPLETED_TIMELINE_STATES.includes(state);
  const waiting = !failed && !cancelled && !completed;

  const view = parseWaitView(content);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => setNow(Date.now()),
      TIMING.CLOCK_TICK_MS,
    );
    return () => window.clearInterval(timer);
  }, [waiting]);

  const deadline =
    view.startedAtMs != null && view.waitMs != null
      ? view.startedAtMs + view.waitMs
      : null;
  const remainingMs =
    waiting && deadline != null ? Math.max(0, deadline - now) : null;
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

  const labelId = failed
    ? 'pages.chat.tool.waitFailed'
    : cancelled
      ? 'pages.chat.tool.waitCancelled'
      : completed
        ? 'pages.chat.tool.waitCompleted'
        : 'pages.chat.tool.waitRunning';
  const defaultLabel = failed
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
      ? intl.formatMessage(
          {
            id: 'pages.chat.tool.waitRemaining',
            defaultMessage: '{remaining} left / {total} total',
          },
          { remaining: remainingText, total: totalText },
        )
      : totalText
        ? intl.formatMessage(
            {
              id: 'pages.chat.tool.waitTotal',
              defaultMessage: '{total} total',
            },
            { total: totalText },
          )
        : null
    : elapsedText
      ? intl.formatMessage(
          {
            id: 'pages.chat.tool.waitElapsed',
            defaultMessage: '{elapsed} elapsed',
          },
          { elapsed: elapsedText },
        )
      : null;

  const resumedClock = completed
    ? formatWaitClock(view.resumedAtRaw, view.resumedAtMs)
    : null;
  const resumedText = resumedClock
    ? intl.formatMessage(
        {
          id: 'pages.chat.tool.waitResumedAt',
          defaultMessage: 'resumed at {time}',
        },
        { time: resumedClock },
      )
    : null;

  return (
    <div
      style={{
        marginTop: 4,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <ClockCircleOutlined style={{ fontSize: 12, color }} />
        <Typography.Text strong style={{ fontSize: 12, color }}>
          {intl.formatMessage({ id: labelId, defaultMessage: defaultLabel })}
        </Typography.Text>
        {durationText && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {durationText}
          </Typography.Text>
        )}
        {resumedText && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            · {resumedText}
          </Typography.Text>
        )}
      </div>
      {waiting && progress != null && (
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
      )}
      {failed && view.error && (
        <Typography.Text type="danger" style={{ fontSize: 11 }}>
          {view.error}
        </Typography.Text>
      )}
    </div>
  );
}

function McpToolCard({ content, state }: any) {
  const intl = useIntl();
  const name =
    content.displayName ||
    content.toolName ||
    intl.formatMessage({
      id: 'pages.chat.tool.tool',
      defaultMessage: 'Tool',
    });
  const server =
    typeof content.meta?.server === 'string' ? content.meta.server : '';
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
    resultStatus =
      artifact?.status ||
      artifact?.data?.status ||
      artifact?.data?.action ||
      artifact?.action ||
      '';
  } catch {
    if (typeof content.artifact === 'string' && content.artifact.length <= 40) {
      resultStatus = content.artifact;
    }
  }
  return (
    <div>
      <div
        style={{
          marginTop: 4,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <ToolOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
        <Typography.Text strong style={{ fontSize: 12, color: '#8c8c8c' }}>
          {name}
        </Typography.Text>
        {server && (
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            · {server}
          </Typography.Text>
        )}
        {action && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            · {action}
          </Typography.Text>
        )}
        {resultStatus && (
          <Tag style={{ margin: 0, fontSize: 10 }} color="blue">
            {String(resultStatus)}
          </Tag>
        )}
        <StateTag state={state} small />
      </div>
      {results.length > 0 && (
        <div
          style={{
            marginTop: 5,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          {results.map((result) => (
            <div
              key={result.url || result.title}
              style={{ fontSize: 11, lineHeight: '16px', minWidth: 0 }}
            >
              <div
                title={result.url || result.title}
                style={{
                  color: '#1677ff',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {result.title}
              </div>
              <div
                title={result.summary}
                style={{
                  color: '#a0a0a0',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {[result.host, result.summary].filter(Boolean).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}
      <div>
        <ContentPreviewButton title={name} content={toolResultText(content)} />
      </div>
      <RawDataBlock content={content} />
    </div>
  );
}

function CurrentTimeCard({ content, state }: any) {
  const intl = useIntl();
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
    ? time
        .replace('T', ' ')
        .replace(/([+-]\d{2}:\d{2})$/, '')
        .slice(0, 16)
    : '';
  return (
    <div
      style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}
    >
      <ClockCircleOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
      <Typography.Text strong style={{ fontSize: 12, color: '#8c8c8c' }}>
        {intl.formatMessage({
          id: 'pages.chat.tool.currentTime',
          defaultMessage: 'Current time',
        })}
      </Typography.Text>
      {display && (
        <>
          <Typography.Text type="secondary">·</Typography.Text>
          <Typography.Text style={{ fontSize: 12 }}>{display}</Typography.Text>
        </>
      )}
      {timezone && (
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {timezone}
        </Typography.Text>
      )}
      <StateTag state={state} small />
    </div>
  );
}

/** Text-contains check: results take priority; arguments keep only needle/mode/length, avoiding two raw JSON blocks. */
function TextContainsCard({ content, state }: any) {
  const intl = useIntl();
  const view = textContainsView(content);
  const modeId = TEXT_MATCH_MODE_LABEL[view.mode];
  const modeLabel = modeId
    ? intl.formatMessage({ id: modeId, defaultMessage: view.mode })
    : view.mode.toLowerCase();
  const failed = view.error != null;
  const matched = !failed && view.hit === true;
  const unknown = !failed && view.hit === null;
  const resultLabel = failed
    ? intl.formatMessage({
        id: 'pages.chat.tool.checkFailed',
        defaultMessage: 'failed',
      })
    : matched
      ? intl.formatMessage({
          id: 'pages.chat.tool.matched',
          defaultMessage: 'matched',
        })
      : unknown
        ? intl.formatMessage({
            id: 'pages.chat.tool.unknownResult',
            defaultMessage: 'unknown',
          })
        : intl.formatMessage({
            id: 'pages.chat.tool.notFound',
            defaultMessage: 'not found',
          });
  const accent = failed
    ? '#cf1322'
    : matched
      ? '#389e0d'
      : unknown
        ? '#1677ff'
        : '#8c8c8c';
  const background = failed
    ? '#fff1f0'
    : matched
      ? '#f6ffed'
      : unknown
        ? '#f0f5ff'
        : '#fafafa';
  const showState = failed || String(state ?? '').toLowerCase() !== 'succeeded';
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background,
        maxWidth: 560,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <SearchOutlined style={{ fontSize: 12, color: accent }} />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.textContains',
            defaultMessage: 'Text contains',
          })}
        </Typography.Text>
        <Tag
          color={matched ? 'green' : unknown ? 'blue' : 'default'}
          style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
        >
          {resultLabel}
        </Tag>
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {modeLabel}
        </Typography.Text>
        {showState && <StateTag state={state} small />}
      </div>
      {failed && (
        <Typography.Text
          type="danger"
          style={{ display: 'block', marginTop: 4, fontSize: 11 }}
        >
          {view.error}
        </Typography.Text>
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
              <span style={{ flexShrink: 0 }}>
                {intl.formatMessage({
                  id: 'pages.chat.tool.needle',
                  defaultMessage: 'needle',
                })}
              </span>
              <Typography.Text
                code
                title={view.needle}
                style={{
                  fontSize: 11,
                  maxWidth: 280,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {view.needle}
              </Typography.Text>
            </>
          )}
          {view.haystackChars != null && (
            <span style={{ flexShrink: 0 }}>
              ·{' '}
              {intl.formatMessage({
                id: 'pages.chat.tool.target',
                defaultMessage: 'target',
              })}{' '}
              {view.haystackChars.toLocaleString()}{' '}
              {intl.formatMessage({
                id: 'pages.chat.tool.charsUnit',
                defaultMessage: 'chars',
              })}
            </span>
          )}
        </div>
      )}
      <details style={{ marginTop: 5 }}>
        <summary
          style={{
            cursor: 'pointer',
            fontSize: 10.5,
            color: '#a0a0a0',
            userSelect: 'none',
          }}
        >
          {intl.formatMessage({
            id: 'pages.chat.tool.rawData',
            defaultMessage: 'Raw data',
          })}
        </summary>
        <div style={{ marginTop: 4, fontSize: 10, color: '#a0a0a0' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.arguments',
            defaultMessage: 'Arguments',
          })}
        </div>
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            fontSize: 10.5,
            color: '#999',
            maxHeight: 120,
            overflow: 'auto',
            margin: '2px 0 0',
          }}
        >
          {prettyJsonSafe(content.args)}
        </pre>
        <div style={{ marginTop: 4, fontSize: 10, color: '#a0a0a0' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.result',
            defaultMessage: 'Result',
          })}
        </div>
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            fontSize: 10.5,
            color: '#999',
            maxHeight: 120,
            overflow: 'auto',
            margin: '2px 0 0',
          }}
        >
          {prettyJsonSafe(content.artifact)}
        </pre>
      </details>
    </div>
  );
}

function ProgressCard({ content, state }: any) {
  const intl = useIntl();
  const view = progressView(content);
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: '#f0f7ff',
        maxWidth: 560,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <SyncOutlined
          spin={
            String(state ?? '').toLowerCase() === TIMELINE_STATE.TOOL_RUNNING
          }
          style={{ fontSize: 12, color: '#1677ff' }}
        />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.progress',
            defaultMessage: 'Progress',
          })}
        </Typography.Text>
        {view.percent != null && (
          <Tag
            color="blue"
            style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
          >
            {view.percent}%
          </Tag>
        )}
        {!isSucceededState(state) && <StateTag state={state} small />}
      </div>
      {view.summary && (
        <div style={{ marginTop: 5, fontSize: 12, color: '#434343' }}>
          {view.summary}
        </div>
      )}
      {view.nextAction && (
        <div style={{ marginTop: 3, fontSize: 11, color: '#8c8c8c' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.next',
            defaultMessage: 'Next: ',
          })}
          {view.nextAction}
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
      <RawDataBlock content={content} />
    </div>
  );
}

function WebPageCard({
  content,
  state,
  kind,
}: {
  content: any;
  state?: string;
  kind: 'read' | 'fetch';
}) {
  const intl = useIntl();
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
        maxWidth: 560,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <GlobalOutlined
          style={{ fontSize: 12, color: view.error ? '#cf1322' : '#1677ff' }}
        />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {content.displayName ||
            (kind === 'read'
              ? intl.formatMessage({
                  id: 'pages.chat.tool.webRead',
                  defaultMessage: 'Web read',
                })
              : intl.formatMessage({
                  id: 'pages.chat.tool.webFetch',
                  defaultMessage: 'Web fetch',
                }))}
        </Typography.Text>
        {view.statusCode != null && (
          <Tag
            color={okStatus ? 'green' : 'red'}
            style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
          >
            {view.statusCode}
          </Tag>
        )}
        {!isSucceededState(state) && <StateTag state={state} small />}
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
            {intl.formatMessage(
              {
                id: 'pages.chat.tool.charsCount',
                defaultMessage: '{count} chars',
              },
              { count: view.chars.toLocaleString() },
            )}
          </div>
        )
      )}
      {!view.error && (
        <div>
          <ContentPreviewButton
            title={view.title || host || view.url}
            content={body}
          />
        </div>
      )}
      <RawDataBlock content={content} />
    </div>
  );
}

function SkillCard({
  content,
  state,
  kind,
}: {
  content: any;
  state?: string;
  kind: 'library' | 'manage';
}) {
  const intl = useIntl();
  const view = skillView(content);
  const title =
    content.displayName ||
    (kind === 'library'
      ? intl.formatMessage({
          id: 'pages.chat.tool.skillLibrary',
          defaultMessage: 'Skill library',
        })
      : intl.formatMessage({
          id: 'pages.chat.tool.skillManage',
          defaultMessage: 'Skill manage',
        }));
  const summary =
    kind === 'library' && view.total != null
      ? intl.formatMessage(
          {
            id: 'pages.chat.tool.skillsCount',
            defaultMessage: '{count} skills',
          },
          { count: view.total },
        )
      : view.action;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: view.error ? '#fff1f0' : '#fafafa',
        maxWidth: 560,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <ReadOutlined
          style={{ fontSize: 12, color: view.error ? '#cf1322' : '#722ed1' }}
        />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {title}
        </Typography.Text>
        <Tag
          color="purple"
          style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
        >
          {summary}
        </Tag>
        {!isSucceededState(state) && <StateTag state={state} small />}
      </div>
      {view.preview && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
          {view.preview.slice(0, 180)}
          {view.preview.length > 180 ? '…' : ''}
        </div>
      )}
      {view.names.length > 0 && (
        <div
          style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}
        >
          {view.names.map((name) => (
            <Tag key={name} style={{ margin: 0, fontSize: 10 }}>
              {name}
            </Tag>
          ))}
        </div>
      )}
      {view.error && (
        <div style={{ marginTop: 4, fontSize: 11, color: '#cf1322' }}>
          {view.error}
        </div>
      )}
      <RawDataBlock content={content} />
    </div>
  );
}

function ReadToolResultCard({ content, state }: any) {
  const intl = useIntl();
  const view = readToolResultView(content);
  const end = view.nextOffset ?? view.totalChars;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '7px 10px',
        borderRadius: 8,
        background: view.error ? '#fff1f0' : '#fafafa',
        maxWidth: 560,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <FileTextOutlined
          style={{ fontSize: 12, color: view.error ? '#cf1322' : '#8c8c8c' }}
        />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.readToolResult',
            defaultMessage: 'Read tool result',
          })}
        </Typography.Text>
        {view.callId && (
          <Typography.Text code style={{ fontSize: 10 }}>
            {view.callId}
          </Typography.Text>
        )}
        {!isSucceededState(state) && <StateTag state={state} small />}
      </div>
      {view.totalChars != null ? (
        <div style={{ marginTop: 4, fontSize: 11, color: '#8c8c8c' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.charsUnit',
            defaultMessage: 'chars',
          })}{' '}
          {view.offset ?? 0}–{end ?? view.totalChars} /{' '}
          {view.totalChars.toLocaleString()}
          {view.truncated
            ? ` · ${intl.formatMessage({
                id: 'pages.chat.tool.truncated',
                defaultMessage: 'truncated',
              })}`
            : ''}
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
      <RawDataBlock content={content} />
    </div>
  );
}

function CliCard({ content, state }: any) {
  const intl = useIntl();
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
        maxWidth: 560,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <CodeOutlined
          style={{ fontSize: 12, color: ok ? '#8c8c8c' : '#cf1322' }}
        />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {content.displayName ||
            intl.formatMessage({
              id: 'pages.chat.tool.command',
              defaultMessage: 'Command',
            })}
        </Typography.Text>
        {view.exitCode != null && (
          <Tag
            color={view.exitCode === 0 ? 'green' : 'red'}
            style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
          >
            exit {view.exitCode}
          </Tag>
        )}
        {!isSucceededState(state) && <StateTag state={state} small />}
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
        <ContentPreviewButton
          title={
            content.displayName ||
            intl.formatMessage({
              id: 'pages.chat.tool.commandOutput',
              defaultMessage: 'Command output',
            })
          }
          content={output}
        />
      </div>
      <RawDataBlock content={content} />
    </div>
  );
}

function BrowserCard({ content, state }: any) {
  const intl = useIntl();
  const brow = browserResult(content, content.displayName);
  let args: any = {};
  let artifact: any = {};
  try {
    args = content.args ? JSON.parse(content.args) : {};
  } catch {
    // ignore malformed args
  }
  try {
    artifact = content.artifact ? JSON.parse(content.artifact) : {};
  } catch {
    // ignore malformed artifact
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
  const method = brow.method || '';
  const resultType = brow.resultType || '';
  const screenshot = artifact?.data?.screenshot || null;
  const screenshotSize =
    screenshot?.width && screenshot?.height
      ? `${screenshot.width}×${screenshot.height}`
      : '';
  const scopeLabel =
    args?.scope === 'full'
      ? intl.formatMessage({
          id: 'pages.chat.tool.fullPage',
          defaultMessage: 'full page',
        })
      : args?.scope === 'viewport'
        ? intl.formatMessage({
            id: 'pages.chat.tool.viewport',
            defaultMessage: 'viewport',
          })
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
        maxWidth: 560,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <GlobalOutlined
          style={{ fontSize: 12, color: brow.failed ? '#cf1322' : '#1677ff' }}
        />
        <Typography.Text strong style={{ fontSize: 12, color: '#595959' }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.browser',
            defaultMessage: 'Browser',
          })}
        </Typography.Text>
        {action && (
          <Tag
            color="blue"
            style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
          >
            {action}
          </Tag>
        )}
        {brow.failed && brow.errorCategory && (
          <Tag
            color="red"
            style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
          >
            {brow.errorCategory}
          </Tag>
        )}
        {brow.failed && !brow.errorCategory && (
          <Tag
            color="red"
            style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
          >
            {intl.formatMessage({
              id: 'pages.chat.tool.checkFailed',
              defaultMessage: 'failed',
            })}
          </Tag>
        )}
        {!brow.failed && !isSucceededState(state) && (
          <StateTag state={state} small />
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
            {[
              intl.formatMessage({
                id: 'pages.chat.tool.screenshot',
                defaultMessage: 'Screenshot',
              }),
              screenshotSize,
              scopeLabel,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <UserImages images={screenshotImages} variant="screenshot" />
        </div>
      )}
      {(method || resultType) && (
        <div style={{ marginTop: 3, fontSize: 10.5, color: '#a0a0a0' }}>
          {[method, resultType].filter(Boolean).join(' · ')}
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
      <RawDataBlock content={content} />
    </div>
  );
}

function ToolApprovalCard({ row, onOpen }: any) {
  const intl = useIntl();
  const content = row.content || {};
  const calls = parseJsonArray(content.toolCalls);
  const decisions = parseJsonArray(content.decisions);
  const byCall = new Map<string, string>();
  for (const d of decisions) {
    if (d?.callId) byCall.set(String(d.callId), String(d.decision || 'DENY'));
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <SafetyCertificateOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
        <Typography.Text strong style={{ fontSize: 12, color: '#8c8c8c' }}>
          {displayState(row) === TIMELINE_STATE.PENDING
            ? intl.formatMessage({
                id: 'pages.chat.tool.approvalWaiting',
                defaultMessage: 'Waiting for tool approval',
              })
            : displayState(row) === TIMELINE_STATE.CANCELLED
              ? intl.formatMessage({
                  id: 'pages.chat.tool.approvalCancelled',
                  defaultMessage: 'Tool approval cancelled',
                })
              : intl.formatMessage({
                  id: 'pages.chat.tool.approvalHandled',
                  defaultMessage: 'Tool approval handled',
                })}
        </Typography.Text>
        <StateTag state={displayState(row)} />
        {content.source === 'DESKTOP' ? (
          <Tag color="geekblue" style={{ margin: 0 }}>
            Desktop
          </Tag>
        ) : null}
        {displayState(row) === TIMELINE_STATE.PENDING &&
        content.approvalId &&
        onOpen ? (
          <Button size="small" type="link" onClick={() => onOpen(row)}>
            {intl.formatMessage({
              id: 'pages.chat.tool.review',
              defaultMessage: 'Review',
            })}
          </Button>
        ) : null}
      </div>
      <div
        style={{
          marginTop: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        {calls.map((call: any, index: number) => {
          const decision = byCall.get(String(call.callId));
          return (
            <div
              key={String(call.callId || index)}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <ToolOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
              <Typography.Text style={{ fontSize: 12 }}>
                {(intl.locale === 'en-US'
                  ? call.displayNameEn || call.displayName
                  : call.displayName || call.displayNameEn) ||
                  call.toolName ||
                  intl.formatMessage({
                    id: 'pages.chat.tool.tool',
                    defaultMessage: 'Tool',
                  })}
                {call.action ? ` · ${call.action}` : ''}
              </Typography.Text>
              {decision ? (
                <Tag
                  color={decision === 'DENY' ? 'red' : 'blue'}
                  style={{ margin: 0 }}
                >
                  {intl.formatMessage({
                    id:
                      decision === 'DENY'
                        ? 'pages.chat.tool.deny'
                        : decision === 'ALLOW_RUN'
                          ? 'pages.chat.tool.allowRun'
                          : decision === 'ALLOW_SESSION'
                            ? 'pages.chat.tool.allowSession'
                            : 'pages.chat.tool.allowOnce',
                    defaultMessage: decision,
                  })}
                </Tag>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                  {intl.formatMessage({
                    id: 'pages.chat.tool.waiting',
                    defaultMessage: 'Waiting',
                  })}
                </Typography.Text>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BackgroundJobCard({
  row,
  sessionId,
  onStopBackgroundJob,
  stoppingBackgroundJobIds = {},
}: any) {
  const intl = useIntl();
  const [current, setCurrent] = useState<any>(() => row?.content || {});
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    setCurrent(row?.content || {});
  }, [row?.content, row?.state]);
  const jobId = String(current.jobId || row?.refJobId || '');
  const status = String(
    current.status || row?.state || 'RUNNING',
  ).toUpperCase();
  const running = status === 'RUNNING';
  const screenshotImages = backgroundJobScreenshotImages({
    artifact: current.artifact,
  });
  const stateLabel =
    status === 'RUNNING'
      ? intl.formatMessage({
          id: 'pages.chat.backgroundJob.running',
          defaultMessage: 'Running',
        })
      : status === 'SUCCEEDED'
        ? intl.formatMessage({
            id: 'pages.chat.backgroundJob.completed',
            defaultMessage: 'Completed',
          })
        : status === 'CANCELLED'
          ? intl.formatMessage({
              id: 'pages.chat.backgroundJob.stopped',
              defaultMessage: 'Stopped',
            })
          : status === 'TIMED_OUT'
            ? intl.formatMessage({
                id: 'pages.chat.backgroundJob.timedOut',
                defaultMessage: 'Timed out',
              })
            : status === 'INTERRUPTED'
              ? intl.formatMessage({
                  id: 'pages.chat.backgroundJob.interrupted',
                  defaultMessage: 'Interrupted by restart',
                })
              : intl.formatMessage({
                  id: 'pages.chat.backgroundJob.failed',
                  defaultMessage: 'Failed',
                });
  const externalStopping = Boolean(stoppingBackgroundJobIds[jobId]);
  const stop = async () => {
    if (!sessionId || !jobId || stopping || externalStopping || !running)
      return;
    setStopping(true);
    try {
      if (typeof onStopBackgroundJob === 'function') {
        await onStopBackgroundJob(jobId);
      } else {
        const updated = await agentApi.sessions.stopBackgroundJob(
          sessionId,
          jobId,
        );
        setCurrent((prev: any) => ({
          ...prev,
          status: updated?.status || 'CANCELLED',
          state:
            updated?.status === 'SUCCEEDED'
              ? 'SUCCEEDED'
              : updated?.status === 'CANCELLED'
                ? 'CANCELLED'
                : 'FAILED',
          canStop: false,
          errorMessage: updated?.errorMessage || prev?.errorMessage,
        }));
      }
    } finally {
      setStopping(false);
    }
  };
  return (
    <div
      style={{
        border: '1px solid #e8e8e8',
        borderRadius: 8,
        padding: '8px 12px',
        background: '#fafafa',
        maxWidth: 720,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        {running ? (
          <LoadingOutlined spin style={{ color: '#1677ff' }} />
        ) : status === 'SUCCEEDED' ? (
          <CheckCircleOutlined style={{ color: '#52c41a' }} />
        ) : status === 'CANCELLED' ? (
          <StopOutlined style={{ color: '#8c8c8c' }} />
        ) : (
          <CloseCircleOutlined style={{ color: '#ff4d4f' }} />
        )}
        <Typography.Text strong>
          {current.displayName ||
            row?.title ||
            intl.formatMessage({
              id: 'pages.chat.backgroundJob.title',
              defaultMessage: 'Background task',
            })}
        </Typography.Text>
        <Tag
          color={
            running
              ? 'processing'
              : status === 'SUCCEEDED'
                ? 'success'
                : status === 'CANCELLED'
                  ? 'default'
                  : 'error'
          }
        >
          {stateLabel}
        </Tag>
        {running && current.canStop !== false && (
          <Button
            size="small"
            danger
            loading={stopping || externalStopping}
            onClick={() => void stop()}
          >
            {intl.formatMessage({
              id: 'pages.chat.backgroundJob.stop',
              defaultMessage: 'Stop',
            })}
          </Button>
        )}
      </div>
      {current.errorMessage && (
        <div style={{ marginTop: 6, color: '#cf1322', fontSize: 12 }}>
          {current.errorMessage}
        </div>
      )}
      {current.text && status !== 'RUNNING' && (
        <div
          style={{
            marginTop: 6,
            fontSize: 12,
            color: '#595959',
            whiteSpace: 'pre-wrap',
          }}
        >
          {current.text}
        </div>
      )}
      {screenshotImages.length > 0 && (
        <UserImages images={screenshotImages} variant="screenshot" />
      )}
    </div>
  );
}

function ClarificationCard({ row }: any) {
  const intl = useIntl();
  const content = row.content || {};
  const options = parseJsonArray(content.options);
  const description =
    typeof content.description === 'string' ? content.description.trim() : '';
  let selected: string[] = [];
  let text = '';
  if (content.response) {
    try {
      const parsed = JSON.parse(String(content.response));
      if (parsed && typeof parsed === 'object') {
        selected = Array.isArray(parsed.selected)
          ? parsed.selected.map(String)
          : [];
        text = typeof parsed.text === 'string' ? parsed.text : '';
      } else {
        text = String(content.response);
      }
    } catch {
      text = String(content.response);
    }
  }
  const cancelled =
    content.response === '__dismissed__' ||
    displayState(row) === TIMELINE_STATE.CANCELLED;
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <MessageOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
        <Typography.Text strong>
          {content.title ||
            row.title ||
            intl.formatMessage({
              id: 'pages.chat.timeline.kind.clarification',
              defaultMessage: 'Clarification',
            })}
        </Typography.Text>
        <StateTag state={displayState(row)} />
      </div>
      <div
        style={{
          marginTop: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        {description ? (
          <Typography.Paragraph
            style={{
              whiteSpace: 'pre-wrap',
              marginBottom: 0,
              color: '#595959',
              fontSize: 12,
            }}
          >
            {description}
          </Typography.Paragraph>
        ) : null}
        {displayState(row) === TIMELINE_STATE.PENDING ? (
          <Typography.Text type="secondary">
            {intl.formatMessage({
              id: 'pages.chat.tool.waitingInDrawer',
              defaultMessage: 'Answer in the bottom panel',
            })}
          </Typography.Text>
        ) : (
          <>
            {options.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {options.map((o: any) => {
                  const value = String(o?.value ?? o?.label ?? '');
                  const label = String(o?.label ?? value);
                  const isSelected = selected.includes(value);
                  return (
                    <Tag
                      key={value}
                      color={isSelected ? 'blue' : undefined}
                      style={{
                        margin: 0,
                        opacity: isSelected || cancelled ? 1 : 0.7,
                      }}
                    >
                      {label}
                    </Tag>
                  );
                })}
              </div>
            ) : null}
            {text ? <Typography.Text>{text}</Typography.Text> : null}
            {cancelled ? (
              <Typography.Text type="secondary">
                {intl.formatMessage({
                  id: 'pages.chat.tool.cancelled',
                  defaultMessage: 'Cancelled',
                })}
              </Typography.Text>
            ) : selected.length === 0 && !text ? (
              <Typography.Text type="secondary">
                {intl.formatMessage({
                  id: 'pages.chat.tool.answered',
                  defaultMessage: 'Answered',
                })}
              </Typography.Text>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/** Sub-agent single step: LLM interactions mirror the main agent (Model Reason + reply); the title no longer exposes internal enum names raw. */
function SubAgentLlmItem({ s }: any) {
  const intl = useIntl();
  const reasoningBoxRef = useRef<HTMLPreElement | null>(null);
  // Sub-agent streaming reasoning keeps growing: stick to the bottom (consistent with the main agent's thinking container)
  useEffect(() => {
    const el = reasoningBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [s.reasoning]);
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <BulbOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
        <Typography.Text strong>
          {intl.formatMessage({
            id: 'pages.chat.tool.thought',
            defaultMessage: 'Model reason',
          })}
        </Typography.Text>
        {s.modelName && (
          <Tag color="blue" style={{ margin: 0, fontSize: 11 }}>
            {s.modelName}
          </Tag>
        )}
        <StateTag
          state={
            s.success === false ? 'FAILED' : s.running ? 'RUNNING' : 'COMPLETED'
          }
        />
      </div>
      {s.reasoning && (
        <Block title="Model Reason">
          <pre
            ref={reasoningBoxRef}
            style={{
              whiteSpace: 'pre-wrap',
              fontSize: 12,
              color: '#8c8c8c',
              maxHeight: 160,
              overflow: 'auto',
            }}
          >
            {s.reasoning}
          </pre>
        </Block>
      )}
      {s.reply && (
        <Block
          defaultOpen
          title={intl.formatMessage({
            id: 'pages.chat.tool.reply',
            defaultMessage: 'Reply',
          })}
        >
          <div style={{ fontSize: 12 }}>
            <XMarkdown content={s.reply} />
          </div>
          {s.running && (
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {intl.formatMessage({
                id: 'pages.chat.tool.generating',
                defaultMessage: 'Generating…',
              })}
            </Typography.Text>
          )}
        </Block>
      )}
    </div>
  );
}

/** Sub-agent single step: tool calls mirror the main agent's tool card (🛠️ display name + status + details). */
function SubAgentToolItem({ s, detailOpen, onDetailToggle }: any) {
  const intl = useIntl();
  const argsJson = s.argumentsJson
    ? JSON.stringify(JSON.parse(s.argumentsJson), null, 2)
    : s.argumentsJson;
  const reason = toolCallReason({ args: s.argumentsJson });
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ToolOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
        <Typography.Text strong>
          {(intl.locale === 'en-US'
            ? s.displayNameEn || s.displayNameCn
            : s.displayNameCn || s.displayNameEn) ||
            s.toolName ||
            intl.formatMessage({
              id: 'pages.chat.tool.tool',
              defaultMessage: 'Tool',
            })}
        </Typography.Text>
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
          {intl.formatMessage({
            id: 'pages.chat.tool.reason',
            defaultMessage: 'Reason: ',
          })}
          {reason.slice(0, 120)}
        </div>
      )}
      {Array.isArray(s.images) && s.images.length > 0 && (
        <UserImages
          images={s.images}
          variant={s.toolName === 'builtin_5' ? 'screenshot' : 'attachment'}
        />
      )}
      {/* Controlled: the latest Tool detail is expanded by default; when the next one arrives, close the previous (single expansion) */}
      <Block
        title={intl.formatMessage({
          id: 'pages.chat.tool.details',
          defaultMessage: 'Details',
        })}
        open={detailOpen}
        onToggle={onDetailToggle}
      >
        {argsJson && (
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              fontSize: 11,
              maxHeight: 140,
              overflow: 'auto',
            }}
          >
            {argsJson}
          </pre>
        )}
        {s.artifact && (
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              fontSize: 11,
              maxHeight: 140,
              overflow: 'auto',
            }}
          >
            {s.artifact}
          </pre>
        )}
        {s.toolErrorMessage && (
          <div style={{ fontSize: 11, color: '#cf1322' }}>
            {s.toolErrorMessage}
          </div>
        )}
      </Block>
    </div>
  );
}

function SubAgentCard({
  row,
  loadSubAgentSteps,
  subAgentLive,
  sessionId,
}: any) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [activeToolKey, setActiveToolKey] = useState<string | null>(null);
  const stepsBoxRef = useRef<HTMLDivElement | null>(null);
  const subId = row.refSubAgentRunId;
  const isRunning = displayState(row) === TIMELINE_STATE.RUNNING;
  const live = subId != null && isRunning ? (subAgentLive?.[subId] ?? []) : [];

  const stopSubAgent = async () => {
    if (!sessionId || subId == null || stopping) return;
    setStopping(true);
    try {
      await agentApi.sessions.stopSubAgent(Number(sessionId), Number(subId));
    } catch {
      message.error(
        intl.formatMessage({
          id: 'pages.chat.backgroundJob.stopFailed',
          defaultMessage: 'Failed to stop task',
        }),
      );
    } finally {
      setStopping(false);
    }
  };

  // Consistent with list.map keys: historical steps use the primary key, SSE live steps use publishId/index
  const stepKey = (s: any, i: number) =>
    String(
      s?.interactionId ??
        s?.id ??
        s?.stepId ??
        (s?.type === 'tool_call'
          ? `live-tool-${s?.publishId}`
          : `live-llm-${i}`),
    );

  const list = useMemo<readonly any[]>(() => {
    const displaySteps = steps ?? (isRunning && live.length ? live : null);
    return displaySteps ?? [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, isRunning, live]);

  // The latest Tool detail is expanded by default; when the next one arrives, switch to it automatically (closing the previous)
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

  // Auto-scroll the latest content to the container bottom (stays pinned as streaming reasoning / artifact grows)
  useEffect(() => {
    if (!open) return;
    const el = stepsBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, live, steps]);

  // One-off authoritative sync: silently fetch when an ended sub-agent is expanded / on terminal-state correction, replacing the live display
  const stepsRef = useRef<any[] | null>(null);
  stepsRef.current = steps;
  const sync = () => {
    if (!loadSubAgentSteps || subId == null) return;
    if (stepsRef.current === null) setLoading(true);
    void loadSubAgentSteps(Number(subId))
      .then((s: any[]) => setSteps(Array.isArray(s) ? s : []))
      .catch(() => setSteps([]))
      .finally(() => setLoading(false));
  };

  const expand = () => {
    setOpen((o) => !o);
    // Running: pure SSE live rendering, no history fetch (avoids stacking two sources with live steps); fetch once only on terminal/ended
    if (steps === null && !isRunning) sync();
  };

  // Terminal state (COMPLETED/FAILED/…): one-off correction, replacing live wholesale with authoritative data
  const prevStateRef = useRef(displayState(row));
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = displayState(row);
    if (
      prev === TIMELINE_STATE.RUNNING &&
      displayState(row) !== TIMELINE_STATE.RUNNING &&
      open
    ) {
      sync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayState(row)]);

  return (
    <div
      style={{
        background: '#f4f7fb',
        border: '1px solid #e6edf5',
        borderRadius: 8,
        padding: '6px 10px 8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <RobotOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
        <Typography.Text strong>
          {stripSubAgentMarkerPrefix(row.content?.displayName || row.title) ||
            intl.formatMessage({
              id: 'pages.chat.tool.subagent',
              defaultMessage: 'Sub-agent',
            })}
        </Typography.Text>
        <StateTag state={displayState(row)} />
        {isRunning && subId != null && (
          <Button
            size="small"
            danger
            icon={<StopOutlined />}
            loading={stopping}
            onClick={stopSubAgent}
            style={{ marginLeft: 'auto' }}
          >
            {intl.formatMessage({
              id: 'pages.chat.backgroundJob.stop',
              defaultMessage: 'Stop',
            })}
          </Button>
        )}
        {open && isRunning && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <LoadingOutlined spin style={{ fontSize: 11, marginRight: 4 }} />
            {intl.formatMessage({
              id: 'pages.chat.tool.liveUpdating',
              defaultMessage: 'Live updates',
            })}
          </Typography.Text>
        )}
      </div>
      <div style={{ marginTop: 4 }}>
        <Button
          type="link"
          size="small"
          onClick={expand}
          style={{ padding: 0, fontSize: 12 }}
        >
          {open ? <DownOutlined /> : <RightOutlined />}
          {open
            ? intl.formatMessage({
                id: 'pages.chat.tool.collapse',
                defaultMessage: 'Collapse',
              })
            : intl.formatMessage({
                id: 'pages.chat.tool.expand',
                defaultMessage: 'Expand',
              })}
        </Button>
        {open && (
          <div
            ref={stepsBoxRef}
            style={{
              marginTop: 4,
              maxHeight: 260,
              overflow: 'auto',
              paddingRight: 4,
            }}
          >
            {loading && steps === null ? (
              <Typography.Text type="secondary">
                {intl.formatMessage({
                  id: 'pages.chat.tool.loading',
                  defaultMessage: 'Loading…',
                })}
              </Typography.Text>
            ) : list.length ? (
              list.map((s: any, i: number) => {
                const isTool =
                  s?.activityType === 'tool_call' || s?.type === 'tool_call';
                const key = stepKey(s, i);
                return (
                  <div
                    key={key}
                    style={{
                      borderTop: '1px solid #f0f0f0',
                      padding: '6px 0',
                      fontSize: 12,
                    }}
                  >
                    {isTool ? (
                      <SubAgentToolItem
                        s={s}
                        detailOpen={activeToolKey === key}
                        onDetailToggle={() =>
                          setActiveToolKey((cur) => (cur === key ? null : key))
                        }
                      />
                    ) : (
                      <SubAgentLlmItem s={s} />
                    )}
                  </div>
                );
              })
            ) : (
              <Typography.Text type="secondary">
                {isRunning
                  ? intl.formatMessage({
                      id: 'pages.chat.tool.waitingSteps',
                      defaultMessage: 'Waiting for live steps…',
                    })
                  : intl.formatMessage({
                      id: 'pages.chat.tool.noSteps',
                      defaultMessage: 'No detailed steps',
                    })}
              </Typography.Text>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function UserImages({
  images,
  variant = 'attachment',
}: {
  images: any;
  variant?: 'attachment' | 'screenshot';
}) {
  const intl = useIntl();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const currentUrlsRef = useRef<Record<string, string>>({});
  const screenshot = variant === 'screenshot';
  const imagesKey = (images || [])
    .map((im: any) => im?.fileKey || '')
    .join(',');
  useEffect(() => {
    // Refetch responsively when the fileKey set changes: images added late by a live refresh can also load
    const list = (images || []).filter((im: any) => im?.fileKey);
    if (list.length === 0) return;
    let alive = true;
    const next: Record<string, string> = {};
    Promise.all(
      list.map(async (im: any) => {
        try {
          const blob = await agentApi.files.get(im.fileKey);
          if (alive) next[im.fileKey] = URL.createObjectURL(blob);
        } catch (err) {
          console.warn('[attachment] load failed', im.fileKey, err);
        }
      }),
    ).then(() => {
      if (!alive) return;
      // Release old URLs only after the new ones are ready, avoiding a brief broken image
      Object.values(currentUrlsRef.current).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
      currentUrlsRef.current = next;
      setUrls(next);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagesKey]);
  const list = (images || []).filter(
    (im: any) => im?.fileKey && urls[im.fileKey],
  );
  if (list.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
      <Image.PreviewGroup>
        {list.map((im: any, idx: number) => (
          <Image
            key={im.fileKey || idx}
            src={urls[im.fileKey]}
            alt="attachment"
            style={{
              maxWidth: screenshot ? 480 : 240,
              maxHeight: screenshot ? 360 : 240,
              borderRadius: 8,
              border: '1px solid #e5e5e5',
              objectFit: screenshot ? 'contain' : 'cover',
              background: screenshot ? '#f5f5f5' : undefined,
              cursor: 'pointer',
            }}
            preview={{
              mask: intl.formatMessage({
                id: 'pages.chat.tool.viewLargeImage',
                defaultMessage: 'View large image',
              }),
            }}
          />
        ))}
      </Image.PreviewGroup>
    </div>
  );
}

/**
 * Horizontal tab container for parallel sub-agents in the same batch: the tab strip scrolls horizontally natively,
 * and panels reuse SubAgentCard (live aggregation / expansion / step loading logic unchanged).
 * Inactive panels stay mounted by default, so switching tabs does not lose each card's state.
 */
function ParallelSubAgentTabsImpl({
  members,
  loadSubAgentSteps,
  subAgentLive,
  sessionId,
}: any) {
  const intl = useIntl();
  const keys = members.map((m: any) => subAgentMemberKey(m));
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined);
  const effectiveKey =
    activeKey != null && keys.includes(activeKey) ? activeKey : keys[0];
  const anyRunning = members.some(
    (m: any) => m.state === TIMELINE_STATE.RUNNING,
  );
  return (
    <div
      style={{
        width: '100%',
        maxWidth: 940,
        margin: '2px auto',
        fontSize: 13,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          marginBottom: 2,
        }}
      >
        <Tag style={{ margin: 0 }}>
          {intl.formatMessage({
            id: 'pages.chat.tool.subagent',
            defaultMessage: 'Sub-agent',
          })}
        </Tag>
        <Tag style={{ margin: 0, fontSize: 11, color: '#999' }}>
          {intl.formatMessage(
            {
              id: 'pages.chat.tool.parallel',
              defaultMessage: '{count} in parallel',
            },
            { count: members.length },
          )}
        </Tag>
        {anyRunning ? <RunningDot /> : null}
      </div>
      <Tabs
        size="small"
        style={{ width: '100%' }}
        tabBarStyle={{ marginBottom: 4 }}
        activeKey={effectiveKey}
        onChange={setActiveKey}
        items={members.map((m: any, i: number) => {
          const name =
            stripSubAgentMarkerPrefix(m.content?.displayName || m.title) ||
            `${intl.formatMessage({ id: 'pages.chat.tool.subagent', defaultMessage: 'Sub-agent' })} ${i + 1}`;
          return {
            key: subAgentMemberKey(m),
            label: (
              <span>
                {name}{' '}
                {m.state === TIMELINE_STATE.RUNNING ? (
                  <RunningDot />
                ) : (
                  <StateTag state={m.state} small />
                )}
              </span>
            ),
            children: (
              <SubAgentCard
                row={m}
                loadSubAgentSteps={loadSubAgentSteps}
                subAgentLive={subAgentLive}
                sessionId={sessionId}
              />
            ),
          };
        })}
      />
    </div>
  );
}

const ParallelSubAgentTabs = memo(
  ParallelSubAgentTabsImpl,
  (prev: any, next: any) =>
    prev.groupKey === next.groupKey &&
    prev.members === next.members &&
    prev.loadSubAgentSteps === next.loadSubAgentSteps &&
    prev.subAgentLive === next.subAgentLive &&
    prev.sessionId === next.sessionId,
);

/** LLM retry countdown: targetAt is an absolute timestamp; at zero it shows "retrying…". */
function RetryCountdown({ targetAt }: { targetAt: number }) {
  const intl = useIntl();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((targetAt - now) / 1000));
  return (
    <span>
      {seconds > 0
        ? intl.formatMessage(
            {
              id: 'pages.chat.tool.retryIn',
              defaultMessage: 'Retrying in {seconds}s',
            },
            { seconds },
          )
        : intl.formatMessage({
            id: 'pages.chat.tool.retrying',
            defaultMessage: 'Retrying…',
          })}
    </span>
  );
}

function RowCardImpl({
  row,
  sessionId,
  isLatestAssistant,
  preparingTool,
  onRespondClarify,
  onCancelClarification,
  onOpenToolApproval,
  onBackgroundTool,
  onStopBackgroundJob,
  stoppingBackgroundJobIds,
  loadSubAgentSteps,
  subAgentLive,
  retryState,
  onWithdrawQueued,
}: any) {
  const { styles } = useStyles();
  const intl = useIntl();
  const isUser = row.kind === 'user';
  // Copy target: user message / assistant reply body (original markdown)
  const isAssistant = row.kind === 'assistant';
  const copyText = isUser ? row.content?.text || row.title || '' : '';

  // Compaction row: divider + live output of the compaction model (tokens appended while generating; after refresh it uses summary_after)
  if (row.kind === 'compaction') {
    const text = row.content?.text || '';
    const running = displayState(row) === TIMELINE_STATE.RUNNING;
    const failed =
      displayState(row) === TIMELINE_STATE.FAILED ||
      displayState(row) === TIMELINE_STATE.TOOL_FAILED;
    return (
      <div style={{ width: '100%', maxWidth: 940, margin: '2px auto' }}>
        <Divider plain style={{ margin: '4px 0', fontSize: 12, color: '#999' }}>
          {running ? (
            <LoadingOutlined spin style={{ fontSize: 12 }} />
          ) : failed ? (
            <CloseOutlined style={{ fontSize: 12, color: '#ff4d4f' }} />
          ) : (
            <SyncOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
          )}{' '}
          {row.title ||
            intl.formatMessage({
              id: 'pages.chat.tool.contextCompaction',
              defaultMessage: 'Context compaction',
            })}
        </Divider>
        {text ? (
          <div
            style={{
              fontSize: 12,
              color: '#8c8c8c',
              borderRadius: 6,
              padding: '6px 10px',
              maxHeight: 260,
              overflow: 'auto',
            }}
          >
            <XMarkdown content={text} />
          </div>
        ) : running ? (
          <div style={{ fontSize: 12, color: '#bfbfbf', paddingLeft: 4 }}>
            {intl.formatMessage({
              id: 'pages.chat.tool.compacting',
              defaultMessage: 'Compacting…',
            })}
          </div>
        ) : null}
      </div>
    );
  }

  // Status row: hairline + status + elapsed + LLM model name (no longer renders a card)
  if (row.kind === 'run_status') {
    const state = displayState(row);
    const terminal =
      state === TIMELINE_STATE.COMPLETED ||
      state === TIMELINE_STATE.FAILED ||
      state === TIMELINE_STATE.CANCELLED;
    const duration = formatDuration(row.content?.durationMs);
    const usage = row.content?.usage;
    const isRunFailed =
      state === TIMELINE_STATE.FAILED || state === TIMELINE_STATE.TOOL_FAILED;
    // The backend failure text's "❌" cross is too heavy; strip it and draw a
    // thin red cross at the same font size as the row text.
    const text = (row.content?.text || row.title || '')
      .replace(/^❌\s*/, '')
      .replace(/^⏹️\s*/, '')
      .replace(/^⏸️\s*/, '')
      .replace(/^⏳\s*/, '')
      .replace(/^▶️\s*/, '');
    const parts = [
      text,
      // Waiting/resume/running rows do not show run-level elapsed, model or tokens: those values
      // describe the whole run, and placing them at a pause point would be misread as "time spent
      // waiting this round". Wait details are shown by WaitCard itself.
      terminal ? duration : null,
      terminal ? row.content?.modelName : null,
      terminal && usage && usage.totalTokens
        ? `Tokens ${formatTokens(usage.totalTokens)}`
        : null,
    ].filter((p): p is string => !!p);
    // LLM retry: show the countdown only on run_status rows of the currently active run; regular
    // waits are still shown by WaitCard.
    const retryActive =
      retryState != null &&
      Number(row.runId) === Number(retryState.runId) &&
      state === TIMELINE_STATE.WAITING &&
      String(row.subtype ?? '').toUpperCase() === 'LLM_RETRY';
    const retryTarget = retryActive
      ? Date.now() + Math.max(0, Number(retryState.remainingMs) || 0)
      : null;
    return (
      <div style={{ width: '100%', maxWidth: 940, margin: '2px auto' }}>
        <Divider plain style={{ margin: '4px 0', fontSize: 12, color: '#999' }}>
          {state === TIMELINE_STATE.RUNNING ? (
            <LoadingOutlined spin style={{ fontSize: 12 }} />
          ) : state === TIMELINE_STATE.WAITING ? (
            <ClockCircleOutlined style={{ fontSize: 12, color: '#1677ff' }} />
          ) : state === 'RESUMED' ? (
            <SyncOutlined style={{ fontSize: 12, color: '#1677ff' }} />
          ) : isRunFailed ? (
            <CloseCircleOutlined style={{ fontSize: 12, color: '#ff4d4f' }} />
          ) : state === TIMELINE_STATE.AWAITING_USER ? (
            <PauseCircleOutlined style={{ fontSize: 12 }} />
          ) : state === TIMELINE_STATE.CANCELLED ? (
            <StopOutlined style={{ fontSize: 12 }} />
          ) : (
            <CheckCircleOutlined style={{ fontSize: 12 }} />
          )}{' '}
          {parts.join(' · ')}
          {retryTarget != null && (
            <>
              {' · '}
              <RetryCountdown targetAt={retryTarget} />
            </>
          )}
        </Divider>
      </div>
    );
  }

  const body = (() => {
    switch (row.kind) {
      case 'user':
        return (
          <>
            {Array.isArray(row.content?.images) && (
              <UserImages images={row.content.images} />
            )}
            <Typography.Text>{row.content?.text || row.title}</Typography.Text>
          </>
        );
      case 'assistant':
        return (
          <AssistantCard
            row={row}
            sessionId={sessionId}
            isLatest={isLatestAssistant}
            preparingTool={isLatestAssistant ? preparingTool : null}
          />
        );
      case 'background_job':
        return (
          <BackgroundJobCard
            row={row}
            sessionId={sessionId}
            onStopBackgroundJob={onStopBackgroundJob}
            stoppingBackgroundJobIds={stoppingBackgroundJobIds}
          />
        );
      case 'tool':
        return <ToolCard row={row} onBackgroundTool={onBackgroundTool} />;
      case 'tool_approval':
        return <ToolApprovalCard row={row} onOpen={onOpenToolApproval} />;
      case 'clarification':
        return (
          <ClarificationCard
            row={row}
            onRespondClarify={onRespondClarify}
            onCancelClarification={onCancelClarification}
          />
        );
      case 'subagent':
        return (
          <SubAgentCard
            row={row}
            loadSubAgentSteps={loadSubAgentSteps}
            subAgentLive={subAgentLive}
            sessionId={sessionId}
            retryState={retryState}
          />
        );
      case 'run_status':
      case 'error':
        return (
          <Typography.Text type="secondary">
            {row.content?.text || row.title}
          </Typography.Text>
        );
      default:
        return <Typography.Text>{row.title}</Typography.Text>;
    }
  })();

  return (
    <div
      className={isUser || isAssistant ? styles.copyHover : undefined}
      style={{
        width: '100%',
        maxWidth: 940,
        margin: '2px auto',
        fontSize: 13,
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'stretch',
      }}
    >
      {isUser ? (
        <div
          style={{
            background: '#e6f7ea',
            borderRadius: 8,
            padding: '8px 12px',
            maxWidth: '85%',
            whiteSpace: 'pre-wrap',
          }}
        >
          {row.content?.inputStatus &&
          displayState(row) !== TIMELINE_STATE.COMPLETED ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 6,
                marginBottom: 4,
                fontSize: 11,
                color: '#8c8c8c',
              }}
            >
              <Tag style={{ margin: 0 }}>
                {row.content?.mode === 'INTERRUPT'
                  ? intl.formatMessage({
                      id: 'pages.chat.activeInputMode.interrupt',
                      defaultMessage: 'Interrupt current run',
                    })
                  : intl.formatMessage({
                      id: 'pages.chat.activeInputMode.append',
                      defaultMessage: 'Append guidance',
                    })}
              </Tag>
              <Tag
                style={{ margin: 0 }}
                color={
                  displayState(row) === TIMELINE_STATE.FAILED
                    ? 'red'
                    : displayState(row) === TIMELINE_STATE.PENDING
                      ? 'blue'
                      : 'default'
                }
              >
                {displayState(row) === TIMELINE_STATE.PENDING
                  ? intl.formatMessage({
                      id: 'pages.chat.pendingInput.pending',
                      defaultMessage: 'Pending',
                    })
                  : displayState(row) === TIMELINE_STATE.FAILED
                    ? intl.formatMessage({
                        id: 'pages.chat.pendingInput.failed',
                        defaultMessage: 'Failed',
                      })
                    : displayState(row) === 'IN_PROGRESS'
                      ? intl.formatMessage({
                          id: 'pages.chat.pendingInput.delivering',
                          defaultMessage: 'Delivering',
                        })
                      : intl.formatMessage({
                          id: 'pages.chat.pendingInput.cancelled',
                          defaultMessage: 'Cancelled',
                        })}
              </Tag>
              {displayState(row) === TIMELINE_STATE.PENDING &&
              row.content?.messageId ? (
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', fontSize: 11 }}
                  onClick={() =>
                    onWithdrawQueued?.(String(row.content?.messageId))
                  }
                >
                  {intl.formatMessage({
                    id: 'pages.chat.withdraw',
                    defaultMessage: 'Withdraw',
                  })}
                </Button>
              ) : null}
            </div>
          ) : null}
          {body}
        </div>
      ) : (
        <>
          {row.kind === 'subagent' ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 2,
              }}
            >
              <Tag style={{ margin: 0 }}>
                {intl.formatMessage({
                  id: KIND_LABEL_KEY[row.kind] ?? row.kind,
                  defaultMessage: row.kind,
                })}
              </Tag>
              <StateTag state={displayState(row)} />
            </div>
          ) : row.kind === 'assistant' &&
            displayState(row) === TIMELINE_STATE.RUNNING ? (
            <div style={{ marginBottom: 2 }}>
              <RunningDot />
            </div>
          ) : (
            <div style={{ marginBottom: 2 }} />
          )}
          {body}
        </>
      )}
      {copyText && (
        <div
          className="copy-btn"
          style={{
            alignSelf: isUser ? 'flex-end' : 'flex-start',
            marginTop: 2,
          }}
        >
          <CopyButton text={copyText} />
        </div>
      )}
    </div>
  );
}

const RowCard = memo(RowCardImpl, (prev: any, next: any) => {
  if (prev.row !== next.row) return false;
  if (prev.isLatestAssistant !== next.isLatestAssistant) return false;
  if (prev.preparingTool !== next.preparingTool) return false;
  if (prev.sessionId !== next.sessionId) return false;
  if (prev.onRespondClarify !== next.onRespondClarify) return false;
  if (prev.onCancelClarification !== next.onCancelClarification) return false;
  if (prev.onWithdrawQueued !== next.onWithdrawQueued) return false;
  if (prev.onOpenToolApproval !== next.onOpenToolApproval) return false;
  if (prev.onBackgroundTool !== next.onBackgroundTool) return false;
  if (prev.onStopBackgroundJob !== next.onStopBackgroundJob) return false;
  if (prev.stoppingBackgroundJobIds !== next.stoppingBackgroundJobIds)
    return false;
  if (prev.loadSubAgentSteps !== next.loadSubAgentSteps) return false;
  if (prev.retryState?.runId !== next.retryState?.runId) return false;
  if (prev.retryState?.attempt !== next.retryState?.attempt) return false;
  if (prev.retryState?.remainingMs !== next.retryState?.remainingMs)
    return false;
  // subAgentLive is a map for the whole session; only sub-agent rows need to refresh with it.
  // Other rows are unaffected by sub-agent tokens, otherwise one sub-agent output would re-render the whole list.
  if (prev.row?.kind === 'subagent') {
    return prev.subAgentLive === next.subAgentLive;
  }
  return true;
});

export default function TimelineList({
  rows,
  hasMore,
  sessionId,
  onLoadOlder,
  onRespondClarify,
  onCancelClarification,
  onOpenToolApproval,
  loadSubAgentSteps,
  subAgentLive,
  preparingTool,
  retryState,
  onWithdrawQueued,
  onBackgroundTool,
  onStopBackgroundJob,
  stoppingBackgroundJobIds,
}: TimelineListProps) {
  const intl = useIntl();
  // Merge parallel sub-agents in the same batch (shared parentToolCallId and ≥2 of them) into horizontal tabs;
  // a single sub-agent / transitional state without a group key still goes through the original RowCard, keeping behavior unchanged.
  // Placeholder and authoritative rows for the same subId may coexist briefly; when deduplicating, keep the authoritative row (seq>=0).
  const latestAssistantSeq = useMemo(() => {
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (rows[i]?.kind === 'assistant') return rows[i].seq;
    }
    return null;
  }, [rows]);

  const items = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) {
      const k = parallelGroupKey(r);
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const consumed = new Set<string>();
    const out: Array<
      { type: 'row'; row: any } | { type: 'group'; key: string; members: any[] }
    > = [];
    for (const r of rows) {
      if (isInternalToolRow(r) || isBackgroundPromptRow(r)) {
        continue;
      }
      // Wait waiting/resume states are shown independently by WaitCard; drawing another run_status row would duplicate it and mislead with run-level elapsed time.
      // LLM retry (subtype=LLM_RETRY) must be kept: it is the only row where the user can see "failure reason + retry progress".
      if (
        r.kind === 'run_status' &&
        ['WAITING', 'RESUMED'].includes(String(r.state ?? '').toUpperCase()) &&
        String(r.subtype ?? '').toUpperCase() !== 'LLM_RETRY'
      ) {
        continue;
      }
      const k = parallelGroupKey(r);
      if (k && (counts.get(k) ?? 0) >= 2 && !consumed.has(k)) {
        consumed.add(k);
        const bySub = new Map<string, any>();
        for (const m of rows) {
          if (parallelGroupKey(m) !== k) continue;
          const mk = subAgentMemberKey(m);
          const prev = bySub.get(mk);
          if (!prev || (prev.seq ?? 0) < 0) bySub.set(mk, m);
        }
        out.push({
          type: 'group',
          key: `parallel-${k}`,
          members: [...bySub.values()],
        });
      } else if (k && consumed.has(k)) {
      } else {
        out.push({ type: 'row', row: r });
      }
    }
    return out;
  }, [rows]);

  const [renderLimit, setRenderLimit] = useState(DEFAULT_RENDER_LIMIT);
  useEffect(() => {
    setRenderLimit(DEFAULT_RENDER_LIMIT);
  }, [sessionId]);
  const hiddenCount = Math.max(0, items.length - renderLimit);
  const visibleItems = hiddenCount > 0 ? items.slice(-renderLimit) : items;

  return (
    <>
      {hasMore && (
        <div style={{ textAlign: 'center' }}>
          <Button type="link" size="small" onClick={onLoadOlder}>
            {intl.formatMessage({
              id: 'pages.chat.tool.loadOlder',
              defaultMessage: 'Load older',
            })}
          </Button>
        </div>
      )}
      {hiddenCount > 0 && (
        <div style={{ textAlign: 'center' }}>
          <Button
            type="link"
            size="small"
            onClick={() => setRenderLimit((n) => n + RENDER_LIMIT_STEP)}
          >
            {intl.formatMessage(
              {
                id: 'pages.chat.tool.showEarlier',
                defaultMessage: 'Show {count} earlier',
              },
              { count: hiddenCount },
            )}
          </Button>
        </div>
      )}
      {visibleItems.map((it) =>
        it.type === 'row' ? (
          <RowCard
            key={`${it.row.seq}-${it.row.kind}`}
            row={it.row}
            sessionId={sessionId}
            isLatestAssistant={
              it.row.kind === 'assistant' && it.row.seq === latestAssistantSeq
            }
            preparingTool={
              it.row.kind === 'assistant' && it.row.seq === latestAssistantSeq
                ? preparingTool
                : null
            }
            onRespondClarify={onRespondClarify}
            onCancelClarification={onCancelClarification}
            onOpenToolApproval={onOpenToolApproval}
            onBackgroundTool={onBackgroundTool}
            onStopBackgroundJob={onStopBackgroundJob}
            stoppingBackgroundJobIds={stoppingBackgroundJobIds}
            onWithdrawQueued={onWithdrawQueued}
            loadSubAgentSteps={loadSubAgentSteps}
            subAgentLive={subAgentLive}
            retryState={retryState}
          />
        ) : (
          <ParallelSubAgentTabs
            key={it.key}
            groupKey={it.key}
            members={it.members}
            loadSubAgentSteps={loadSubAgentSteps}
            subAgentLive={subAgentLive}
            sessionId={sessionId}
            retryState={retryState}
          />
        ),
      )}
      {preparingTool && latestAssistantSeq == null ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: '#8c8c8c',
            padding: '4px 0',
          }}
        >
          <LoadingOutlined spin style={{ fontSize: 12 }} />
          <span>
            {preparingTool.name ||
              intl.formatMessage({
                id: 'pages.chat.tool.tool',
                defaultMessage: 'Tool',
              })}{' '}
            ·{' '}
            {intl.formatMessage({
              id: 'pages.chat.tool.preparingArguments',
              defaultMessage: 'Generating call arguments…',
            })}
          </span>
        </div>
      ) : null}
    </>
  );
}
