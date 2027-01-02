import {
  ArrowDownOutlined,
  HistoryOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Spin } from 'antd';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AiAvatar } from '@/components/ui/AiAvatar';
import { ChatBrandEmblem } from '@/components/ui/ChatBrandEmblem';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { TIMELINE_KIND } from '@/constants/timeline';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApprovalCard,
  type ApprovalDecisionInput,
} from '@/features/chat/components/ApprovalCard';
import { AssistantMessage } from '@/features/chat/components/AssistantMessage';
import { BackgroundJobCard } from '@/features/chat/components/BackgroundJobCard';
import { ClarificationCard } from '@/features/chat/components/ClarificationCard';
import { CompactionCard } from '@/features/chat/components/CompactionCard';
import { MessageNavigationLadder } from '@/features/chat/components/MessageNavigationLadder';
import { ToolCard } from '@/features/chat/components/ToolCard';
import { UserMessage } from '@/features/chat/components/UserMessage';
import {
  CHAT_NAV_JUMP_OFFSET,
  CHAT_TIMELINE_LOAD_EARLIER_THRESHOLD,
  CHAT_TIMELINE_STICK_THRESHOLD,
  TIMELINE_KIND_FALLBACK_LABEL_KEY,
  TIMELINE_KIND_LABEL_KEYS,
  TIMELINE_STATE_LABEL_KEYS,
} from '@/features/chat/constants';
import {
  buildMessageNavTurns,
  type MessageNavBox,
  messageNavTurnKey,
  resolveMessageNavActiveKey,
} from '@/features/chat/messageNav';
import { localizedToolName } from '@/features/chat/model';
import { DocumentPreviewProvider } from '@/features/documents/DocumentPreviewContext';
import {
  parseStreamKey,
  type StreamingDeltaMap,
  streamKeyForSeq,
} from '@/models/chatStream';
import {
  rowImages,
  rowKind,
  rowState,
  rowText,
  type TimelineRow,
  timelineRowKey,
  visibleTimelineRows,
} from '@/models/timeline';

function stateLabel(intl: ReturnType<typeof useIntl>, state: string): string {
  const key = TIMELINE_STATE_LABEL_KEYS[state.toUpperCase()];
  return key ? intl.formatMessage({ id: key }) : state;
}

function kindLabel(intl: ReturnType<typeof useIntl>, kind: string): string {
  const key =
    TIMELINE_KIND_LABEL_KEYS[kind] || TIMELINE_KIND_FALLBACK_LABEL_KEY;
  return intl.formatMessage({ id: key });
}

function rowToolFields(row: TimelineRow) {
  const content = row?.content || {};
  return {
    displayNameEn: content.displayNameEn,
    displayNameCn: content.displayNameCn,
    displayName: content.displayName,
    title: content.title ?? row?.title,
    name: content.name,
    toolName: content.toolName,
    toolRef: content.toolRef,
  };
}

function rowTitle(
  intl: ReturnType<typeof useIntl>,
  row: TimelineRow,
  kind: string,
): string {
  const content = row?.content || {};
  const fallback = kindLabel(intl, kind);
  if (kind === TIMELINE_KIND.RUN_STATUS || kind === TIMELINE_KIND.ERROR) {
    return fallback;
  }
  if (kind === TIMELINE_KIND.COMPACTION) {
    return fallback;
  }
  if (kind === TIMELINE_KIND.TOOL_APPROVAL) {
    return fallback;
  }
  if (kind === TIMELINE_KIND.CLARIFICATION) {
    const title = content.title ?? row?.title;
    return typeof title === 'string' && title.trim() ? title : fallback;
  }
  const localized = localizedToolName(intl.locale, rowToolFields(row));
  return localized || fallback;
}

function rowBody(row: TimelineRow, kind: string): string {
  const content = row?.content || {};
  if (kind === TIMELINE_KIND.RUN_STATUS) {
    return typeof content.modelName === 'string' ? content.modelName : '';
  }
  if (kind === TIMELINE_KIND.CLARIFICATION) {
    return String(content.description || content.text || rowText(row) || '');
  }
  if (typeof content.errorMessage === 'string' && content.errorMessage.trim()) {
    return content.errorMessage;
  }
  return String(content.text || rowText(row) || '');
}

interface TimelineProps {
  sessionId?: number;
  rows: TimelineRow[];
  streaming: StreamingDeltaMap;
  /** Increment to force the timeline back to the latest message (e.g. user sent a message). */
  scrollToBottomSignal?: number;
  instanceName?: string;
  modelName?: string;
  loading: boolean;
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onLoadEarlier: () => void;
  onBackgroundTool?: (row: TimelineRow) => Promise<void> | void;
  onStopBackgroundJob?: (jobId: string) => Promise<void> | void;
  onWithdrawPendingInput?: (messageId: string) => Promise<void> | void;
  stoppingBackgroundJobIds?: Record<string, boolean>;
  onResolveApproval?: (
    row: TimelineRow,
    decisions: ApprovalDecisionInput[],
  ) => Promise<void> | void;
  readOnly?: boolean;
}

export function Timeline(props: TimelineProps) {
  const intl = useIntl();
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const autoLoadEarlierLockedRef = useRef(false);
  const previousRef = useRef<{
    sessionId?: number;
    firstSeq?: number;
    scrollHeight: number;
    scrollTop: number;
  }>({
    sessionId: undefined,
    firstSeq: undefined,
    scrollHeight: 0,
    scrollTop: 0,
  });

  const rows = useMemo(() => visibleTimelineRows(props.rows), [props.rows]);
  const rowSeqs = useMemo(() => {
    const seqs = new Set<number>();
    for (const row of rows) {
      if (row?.seq === null || row?.seq === undefined) continue;
      const seq = Number(row.seq);
      if (Number.isFinite(seq)) seqs.add(seq);
    }
    return seqs;
  }, [rows]);

  const standaloneStreaming = useMemo(() => {
    return Object.entries(props.streaming).filter(([key]) => {
      const seq = parseStreamKey(key);
      return seq == null || !rowSeqs.has(seq);
    });
  }, [props.streaming, rowSeqs]);

  const firstSeq = (() => {
    if (!rows.length) return undefined;
    const value = Number(rows[0]?.seq);
    return Number.isFinite(value) ? value : undefined;
  })();

  const navTurns = useMemo(() => buildMessageNavTurns(rows), [rows]);
  const navTurnsRef = useRef(navTurns);
  navTurnsRef.current = navTurns;
  const [navActiveKey, setNavActiveKey] = useState<string | undefined>(
    undefined,
  );
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const navRafRef = useRef<number | undefined>(undefined);
  const lastScrollSignalRef = useRef<number | undefined>(
    props.scrollToBottomSignal,
  );

  const syncScrollToBottomVisibility = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) {
        setShowScrollToBottom(false);
        return;
      }
      const visible =
        node.scrollHeight - node.scrollTop - node.clientHeight >
        CHAT_TIMELINE_STICK_THRESHOLD;
      setShowScrollToBottom((previous) =>
        previous === visible ? previous : visible,
      );
    },
    [],
  );

  const handleScrollToBottom = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    stickToBottomRef.current = true;
    setShowScrollToBottom(false);
    if (typeof node.scrollTo === 'function') {
      node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
    } else {
      node.scrollTop = node.scrollHeight;
    }
  }, []);

  const measureVisibleNav = useCallback(() => {
    const scroller = scrollRef.current;
    const turns = navTurnsRef.current;
    let nextActiveKey: string | undefined;

    if (scroller && turns.length) {
      const viewport = scroller.getBoundingClientRect();
      const boxes: MessageNavBox[] = [];
      const nodes = scroller.querySelectorAll<HTMLElement>(
        '[data-nav-turn-key]',
      );
      nodes.forEach((node) => {
        const key = node.dataset.navTurnKey;
        if (!key) return;
        const rect = node.getBoundingClientRect();
        if (rect.height <= 0 || rect.width <= 0) return;
        boxes.push({ key, top: rect.top, bottom: rect.bottom });
      });
      nextActiveKey = resolveMessageNavActiveKey(
        turns,
        boxes,
        viewport.top,
        viewport.bottom,
      );
    }

    setNavActiveKey((previous) =>
      previous === nextActiveKey ? previous : nextActiveKey,
    );
  }, []);

  const scheduleNavMeasure = useCallback(() => {
    if (typeof window === 'undefined' || navRafRef.current !== undefined) {
      return;
    }
    navRafRef.current = window.requestAnimationFrame(() => {
      navRafRef.current = undefined;
      measureVisibleNav();
    });
  }, [measureVisibleNav]);

  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node || props.loading) return;
    const previous = previousRef.current;
    const forceScrollToBottom =
      props.scrollToBottomSignal !== undefined &&
      props.scrollToBottomSignal !== lastScrollSignalRef.current;
    if (forceScrollToBottom) {
      lastScrollSignalRef.current = props.scrollToBottomSignal;
    }
    if (previous.sessionId !== props.sessionId || forceScrollToBottom) {
      node.scrollTop = node.scrollHeight;
      stickToBottomRef.current = true;
      if (previous.sessionId !== props.sessionId) {
        autoLoadEarlierLockedRef.current = false;
      }
    } else {
      const prepended =
        previous.firstSeq != null &&
        firstSeq != null &&
        firstSeq < previous.firstSeq;
      if (prepended) {
        const delta = node.scrollHeight - previous.scrollHeight;
        node.scrollTop = previous.scrollTop + Math.max(0, delta);
      } else if (stickToBottomRef.current) {
        node.scrollTop = node.scrollHeight;
      }
    }
    previousRef.current = {
      sessionId: props.sessionId,
      firstSeq,
      scrollHeight: node.scrollHeight,
      scrollTop: node.scrollTop,
    };
    syncScrollToBottomVisibility(node);
    scheduleNavMeasure();
  }, [
    props.sessionId,
    props.loading,
    props.scrollToBottomSignal,
    rows,
    props.streaming,
    firstSeq,
    scheduleNavMeasure,
    syncScrollToBottomVisibility,
  ]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || typeof window === 'undefined') return;
    const handleResize = () => scheduleNavMeasure();
    window.addEventListener('resize', handleResize);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      observer.observe(scroller);
      const inner = scroller.querySelector('.timeline-inner');
      if (inner) observer.observe(inner);
    }
    scheduleNavMeasure();
    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
      if (navRafRef.current !== undefined) {
        window.cancelAnimationFrame(navRafRef.current);
        navRafRef.current = undefined;
      }
    };
  }, [props.sessionId, props.loading, scheduleNavMeasure]);

  const handleLoadEarlier = () => {
    const node = scrollRef.current;
    if (!node) return;
    previousRef.current.scrollHeight = node.scrollHeight;
    previousRef.current.scrollTop = node.scrollTop;
    stickToBottomRef.current = false;
    props.onLoadEarlier();
  };

  const handleScroll = () => {
    const node = scrollRef.current;
    if (!node) return;
    stickToBottomRef.current =
      node.scrollHeight - node.scrollTop - node.clientHeight <=
      CHAT_TIMELINE_STICK_THRESHOLD;
    previousRef.current.scrollHeight = node.scrollHeight;
    previousRef.current.scrollTop = node.scrollTop;
    const nearTop = node.scrollTop <= CHAT_TIMELINE_LOAD_EARLIER_THRESHOLD;
    if (!nearTop) {
      autoLoadEarlierLockedRef.current = false;
    } else if (
      !autoLoadEarlierLockedRef.current &&
      props.hasEarlier &&
      !props.loadingEarlier &&
      !props.loading
    ) {
      autoLoadEarlierLockedRef.current = true;
      handleLoadEarlier();
    }
    syncScrollToBottomVisibility(node);
    scheduleNavMeasure();
  };

  const handleJumpToTurn = useCallback((turnKey: string) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const matches = Array.from(
      scroller.querySelectorAll<HTMLElement>('[data-nav-turn-key]'),
    ).filter((node) => node.dataset.navTurnKey === turnKey);
    const target =
      matches.find((node) => node.dataset.navTurnKind === 'user') || matches[0];
    if (!target) return;
    stickToBottomRef.current = false;
    const viewport = scroller.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const nextTop =
      scroller.scrollTop + rect.top - viewport.top - CHAT_NAV_JUMP_OFFSET;
    scroller.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
  }, []);

  const renderShell = (content: ReactNode, ladder?: ReactNode) => (
    <div className="timeline-region">
      <div className="timeline-scroll" ref={scrollRef} onScroll={handleScroll}>
        {content}
      </div>
      {showScrollToBottom ? (
        <button
          type="button"
          className="timeline-scroll-bottom"
          title={intl.formatMessage({ id: 'chat.scrollToBottom' })}
          aria-label={intl.formatMessage({ id: 'chat.scrollToBottom' })}
          onClick={handleScrollToBottom}
        >
          <ArrowDownOutlined />
        </button>
      ) : null}
      {ladder}
    </div>
  );

  const welcome = (
    <div className="chat-welcome">
      <div className="chat-welcome-inner">
        <ChatBrandEmblem />
        <h1>{intl.formatMessage({ id: 'chat.welcomeTitle' })}</h1>
        <p>
          {intl.formatMessage({
            id: props.sessionId ? 'chat.emptyThread' : 'chat.welcomeSubtitle',
          })}
        </p>
      </div>
    </div>
  );

  if (!props.sessionId) {
    return renderShell(welcome);
  }
  if (props.loading) {
    return renderShell(
      <div className="loading-block">
        <Spin />
      </div>,
    );
  }
  if (!rows.length && !standaloneStreaming.length) {
    return renderShell(welcome);
  }

  const assistantName =
    props.instanceName || intl.formatMessage({ id: 'chat.assistant' });

  return (
    <DocumentPreviewProvider>
      {renderShell(
        <div className="timeline-inner">
          {props.hasEarlier ? (
            <div className="timeline-earlier">
              <button
                type="button"
                className="timeline-load-earlier"
                disabled={props.loadingEarlier}
                onClick={handleLoadEarlier}
              >
                {props.loadingEarlier ? (
                  <LoadingOutlined spin />
                ) : (
                  <HistoryOutlined />
                )}
                <span>{intl.formatMessage({ id: 'chat.loadEarlier' })}</span>
              </button>
            </div>
          ) : null}
          {rows.map((row, index) => {
            const kind = rowKind(row);
            const key = timelineRowKey(row, index);
            const navKey = messageNavTurnKey(row, index);
            const state = rowState(row);
            const text = rowText(row);
            const content = row?.content || {};
            const images = rowImages(row);
            if (kind === TIMELINE_KIND.USER) {
              if (!text && !images.length) return null;
              return (
                <div
                  className="msg user"
                  key={key}
                  data-nav-turn-key={navKey}
                  data-nav-turn-kind="user"
                >
                  <UserMessage
                    row={row}
                    onWithdrawPendingInput={props.onWithdrawPendingInput}
                    readOnly={props.readOnly}
                  />
                  <UserAvatar
                    src={user?.avatar}
                    name={user?.displayName || user?.username}
                    className="msg-user-avatar"
                  />
                </div>
              );
            }
            if (kind === TIMELINE_KIND.ASSISTANT) {
              const streamKey = streamKeyForSeq(row?.seq);
              const streamEntry = streamKey
                ? props.streaming[streamKey]
                : undefined;
              const baseText = text;
              const baseThinking =
                typeof content.thinking === 'string' ? content.thinking : '';
              const reply = baseText || streamEntry?.reply || '';
              const thinking = baseThinking || streamEntry?.thinking || '';
              if (!reply && !thinking) return null;
              return (
                <div
                  className="msg assistant"
                  key={key}
                  data-nav-turn-key={navKey}
                  data-nav-turn-kind="assistant"
                >
                  <AiAvatar />
                  <div className="msg-main">
                    <AssistantMessage
                      row={row}
                      sessionId={props.sessionId}
                      assistantName={assistantName}
                      modelName={props.modelName}
                      thinking={thinking}
                      reply={reply}
                      streaming={Boolean(streamEntry)}
                      readOnly={props.readOnly}
                    />
                  </div>
                </div>
              );
            }
            const title = rowTitle(intl, row, kind);
            const stateText = state ? stateLabel(intl, state) : '';
            const body = rowBody(row, kind);
            const withNav = (node: ReactNode) => (
              <div
                key={key}
                className="timeline-nav-row"
                data-nav-turn-key={navKey}
                data-nav-turn-kind={kind || 'row'}
              >
                {node}
              </div>
            );
            if (kind === TIMELINE_KIND.COMPACTION) {
              return withNav(
                <CompactionCard
                  row={row}
                  title={title}
                  stateText={stateText}
                />,
              );
            }
            if (kind === TIMELINE_KIND.TOOL_APPROVAL) {
              return withNav(
                <ApprovalCard
                  row={row}
                  title={title}
                  onResolve={
                    props.onResolveApproval
                      ? (decisions) => props.onResolveApproval?.(row, decisions)
                      : undefined
                  }
                />,
              );
            }
            if (kind === TIMELINE_KIND.BACKGROUND_JOB) {
              const jobId = String(content.jobId ?? row?.refJobId ?? '');
              return withNav(
                <BackgroundJobCard
                  row={row}
                  title={title}
                  stopping={Boolean(props.stoppingBackgroundJobIds?.[jobId])}
                  onStop={props.onStopBackgroundJob}
                />,
              );
            }
            if (kind === TIMELINE_KIND.CLARIFICATION) {
              return withNav(<ClarificationCard row={row} title={title} />);
            }
            return withNav(
              <ToolCard
                row={row}
                kind={kind}
                title={title}
                stateText={stateText}
                body={body}
                images={images}
                onBackgroundTool={props.onBackgroundTool}
              />,
            );
          })}
          {standaloneStreaming.map(([key, entry]) => {
            const reply = entry.reply || '';
            const thinking = entry.thinking || '';
            if (!reply && !thinking) return null;
            const streamSeq = parseStreamKey(key);
            return (
              <div
                className="msg assistant"
                key={streamSeq != null ? key : `stream-${key}`}
              >
                <AiAvatar />
                <div className="msg-main">
                  <AssistantMessage
                    sessionId={props.sessionId}
                    assistantName={assistantName}
                    modelName={props.modelName}
                    thinking={thinking}
                    reply={reply}
                    streaming
                    readOnly={props.readOnly}
                  />
                </div>
              </div>
            );
          })}
        </div>,
        <MessageNavigationLadder
          turns={navTurns}
          activeKey={navActiveKey}
          onJump={handleJumpToTurn}
        />,
      )}
    </DocumentPreviewProvider>
  );
}
