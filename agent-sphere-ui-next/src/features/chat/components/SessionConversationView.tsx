import { ExportOutlined, LoadingOutlined } from '@ant-design/icons';
import {
  type InfiniteData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Spin } from 'antd';
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ChatBrandEmblem } from '@/components/ui/ChatBrandEmblem';
import {
  ACTIVE_INPUT_MODE,
  ACTIVE_RUN_STATUSES,
  type ActiveInputMode,
  RUN_MODE,
  type RunMode,
  SESSION_TYPE,
  SSE_STATUS,
} from '@/constants/status';
import { INPUT_WITHDRAW_RESULT, TIMELINE_KIND } from '@/constants/timeline';
import { TIMING } from '@/constants/timing';
import { useAuth } from '@/contexts/AuthContext';
import {
  BACKGROUND_JOB_DELIVERY_MODE,
  type BackgroundJobLike,
  backgroundJobRecordId,
  mergeBackgroundJobs,
  normalizeRunningBackgroundJobs,
  removeBackgroundJob,
  stopBackgroundJobRow,
  toBackgroundJobRow,
} from '@/features/chat/backgroundJobModel';
import {
  buildSessionPath,
  CHAT_SURFACE_BASE_PATH,
  type ChatSurface,
  normalizeChatBasePath,
} from '@/features/chat/chatSurface';
import { BackgroundJobDock } from '@/features/chat/components/BackgroundJobDock';
import { ChatComposer } from '@/features/chat/components/ChatComposer';
import type { ObsTab } from '@/features/chat/components/ObservabilityDock';
import { ObservabilityToolbar } from '@/features/chat/components/ObservabilityToolbar';
import { PendingActions } from '@/features/chat/components/PendingActions';
import { Timeline } from '@/features/chat/components/Timeline';
import {
  CHAT_DEVICE_AUTO_VALUE,
  CHAT_MESSAGE_MAX_LENGTH,
  REASONING_DEFAULT_LABEL_KEY,
  REASONING_LEVEL_LABEL_KEYS,
} from '@/features/chat/constants';
import { useRuntimeStream } from '@/features/chat/hooks/useRuntimeStream';
import {
  timelineQueryKey,
  useSessionTimeline,
} from '@/features/chat/hooks/useSessionTimeline';
import {
  type ComposerAttachment,
  isHistoryUpNavigationAllowed,
  type SelectOption,
  validateChatAttachment,
} from '@/features/chat/model';
import {
  mergeOptimisticTimelineRows,
  OPTIMISTIC_MESSAGE_STATUS,
  type OptimisticUserMessage,
  removeSettledOptimisticMessages,
} from '@/features/chat/optimistic';
import { seedNewSessionCaches } from '@/features/chat/sessionCache';
import {
  fetchPersonalChatInstances,
  fetchPersonalModelRoutes,
} from '@/features/instances/chatQueries';
import { PERSONAL_INSTANCE_SCOPE } from '@/features/instances/constants';
import { filterPersonalChatInstances } from '@/features/instances/model';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import {
  appendCompactionStreamDelta,
  appendStreamingDelta,
  applyCompactionStatus,
  COMPACTION_STATE,
  type CompactionStreamMap,
  classifyStreamDelta,
  compactionSeq,
  compactionStatusState,
  isTerminalRunEvent,
  mergeCompactionStreamRows,
  parseStreamKey,
  pruneCompactionStreams,
  pruneStreamingDeltas,
  RUNTIME_EVENT,
  RUNTIME_SUBTYPE,
  STREAM_DELTA_KIND,
  type StreamingDeltaMap,
} from '@/models/chatStream';
import {
  highestTimelineSeq,
  rowKind,
  type TimelinePage,
  type TimelineRow,
  visibleTimelineRows,
} from '@/models/timeline';
import { deviceApi } from '@/services/agentSphere/devices';
import { sessionApi } from '@/services/agentSphere/sessions';
import { toErrorMessage } from '@/services/http';
import { contextPercent, formatTokens } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';

export interface LockedInstance {
  id: number;
  name?: string;
  modelRouteId?: number;
}

export interface LockedRoute {
  id: number;
  modelName?: string;
  providerName?: string;
  maxInputTokens?: number;
}

export interface SessionConversationObservability {
  tabs: ObsTab[];
  activeTab: ObsTab;
  onToggle: (tab: ObsTab) => void;
  onConsoleClick?: () => void;
  consoleActive?: boolean;
  browserActive?: boolean;
  localFilesActive?: boolean;
  browserSessionId?: number;
  onBrowserToggle?: () => void;
  onLocalFilesToggle?: () => void;
}

export interface SessionComposerPreferences {
  runMode: RunMode;
  activeInputMode: string;
  deviceConnectionId?: number;
}

export interface SessionConversationViewProps {
  sessionId?: number;
  instanceId?: number;
  selectedInstanceId?: number;
  onSelectInstance?: (id: number) => void;
  trainingMode?: boolean;
  embedded?: boolean;
  minimal?: boolean;
  surface?: ChatSurface;
  basePath?: string;
  lockedInstance?: LockedInstance;
  lockedRoute?: LockedRoute;
  variant?: 'docked' | 'floating';
  readOnly?: boolean;
  observability?: SessionConversationObservability;
  onSseStatusChange?: (connected: boolean) => void;
  onSessionLoaded?: (session: {
    id: number;
    title: string;
    agentInstanceId?: number;
  }) => void;
  onSessionCreated?: (session: {
    id: number;
    title: string;
    agentInstanceId: number;
  }) => void;
  onModelRouteChange?: (modelRouteId?: number) => void;
  onPreferencesChange?: (preferences: SessionComposerPreferences) => void;
  onWorkingChange?: (sessionId: number | undefined, working: boolean) => void;
}

function releaseAttachmentPreview(
  attachment: ComposerAttachment | null | undefined,
) {
  if (attachment?.previewUrl) {
    URL.revokeObjectURL(attachment.previewUrl);
  }
}

export function SessionConversationView({
  sessionId,
  instanceId,
  selectedInstanceId,
  onSelectInstance,
  trainingMode = false,
  embedded = false,
  minimal: minimalProp,
  surface = 'console',
  basePath,
  lockedInstance,
  lockedRoute,
  variant = 'docked',
  readOnly: readOnlyProp,
  observability,
  onSseStatusChange,
  onSessionLoaded,
  onSessionCreated,
  onModelRouteChange,
  onPreferencesChange,
  onWorkingChange,
}: SessionConversationViewProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const embeddedMode = trainingMode || embedded;
  const minimal = minimalProp ?? surface === 'minimal';
  const resolvedBasePath = normalizeChatBasePath(
    basePath ?? CHAT_SURFACE_BASE_PATH[surface],
  );
  const resolvedSessionId = sessionId;

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingAcceptedRun, setPendingAcceptedRun] = useState<{
    sessionId?: number;
    runId?: number;
  } | null>(null);
  const [timelineScrollSignal, setTimelineScrollSignal] = useState(0);
  const [streamingDeltas, setStreamingDeltas] = useState<StreamingDeltaMap>({});
  const [compactionStreams, setCompactionStreams] =
    useState<CompactionStreamMap>({});
  const [stoppingBackgroundJobIds, setStoppingBackgroundJobIds] = useState<
    Record<string, boolean>
  >({});
  const [backgroundingAll, setBackgroundingAll] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<
    OptimisticUserMessage[]
  >([]);
  const [runMode, setRunMode] = useState<RunMode>(RUN_MODE.WRITE);
  const [activeInputMode, setActiveInputMode] = useState('');
  const [deviceConnectionId, setDeviceConnectionId] = useState<number>();
  const [modelRouteId, setModelRouteId] = useState<number>();
  const [reasoningEffort, setReasoningEffort] = useState<string>();

  const lastRunningBackgroundJobSignatureRef = useRef('');
  const refreshTimerRef = useRef<number | undefined>(undefined);
  const finishClearTimerRef = useRef<number | undefined>(undefined);
  const finishEpochRef = useRef(0);
  const timelineRowsRef = useRef<TimelineRow[]>([]);
  const sessionEpochRef = useRef(0);
  const sendTokenRef = useRef(0);
  const pendingSendSessionIdRef = useRef<number | undefined>(undefined);
  const historyRunIdRef = useRef<number | undefined>(undefined);
  const historyDraftRef = useRef('');
  const historyLoadingRef = useRef(false);
  const attachmentsRef = useRef<ComposerAttachment[]>(attachments);
  const inputRef = useRef(input);
  const activeSessionIdRef = useRef<number | undefined>(undefined);

  const onSessionLoadedRef = useRef(onSessionLoaded);
  onSessionLoadedRef.current = onSessionLoaded;
  const onSessionCreatedRef = useRef(onSessionCreated);
  onSessionCreatedRef.current = onSessionCreated;
  const onModelRouteChangeRef = useRef(onModelRouteChange);
  onModelRouteChangeRef.current = onModelRouteChange;
  const onPreferencesChangeRef = useRef(onPreferencesChange);
  onPreferencesChangeRef.current = onPreferencesChange;
  const onWorkingChangeRef = useRef(onWorkingChange);
  onWorkingChangeRef.current = onWorkingChange;

  const locked = Boolean(lockedInstance?.id);
  const instancesQuery = useQuery({
    queryKey: instanceQueryKeys.all(tenantId),
    queryFn: async ({ signal }) => {
      const rows = await fetchPersonalChatInstances({ signal });
      return filterPersonalChatInstances(rows, user?.username);
    },
    enabled: !locked,
  });
  const routeSessionQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-detail', resolvedSessionId),
    queryFn: ({ signal }) =>
      sessionApi.get(resolvedSessionId as number, { signal }),
    enabled: Boolean(resolvedSessionId),
  });
  const routesQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'model-routes', PERSONAL_INSTANCE_SCOPE),
    queryFn: ({ signal }) => fetchPersonalModelRoutes({ signal }),
  });
  const devicesQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'devices'),
    queryFn: ({ signal }) => deviceApi.list({ signal }),
  });

  const instances = useMemo(() => {
    if (lockedInstance?.id) {
      return [
        {
          id: lockedInstance.id,
          name: lockedInstance.name,
          modelRouteId: lockedInstance.modelRouteId,
        },
      ];
    }
    return instancesQuery.data || [];
  }, [
    instancesQuery.data,
    lockedInstance?.id,
    lockedInstance?.name,
    lockedInstance?.modelRouteId,
  ]);
  const routes = useMemo(() => {
    const personalRoutes = routesQuery.data || [];
    if (
      !lockedRoute?.id ||
      personalRoutes.some(
        (route: any) => Number(route.id) === Number(lockedRoute.id),
      )
    ) {
      return personalRoutes;
    }
    return [lockedRoute, ...personalRoutes];
  }, [routesQuery.data, lockedRoute]);
  const routeSession = resolvedSessionId
    ? routeSessionQuery.data || undefined
    : undefined;
  const preferredInstanceId = instanceId ?? selectedInstanceId;
  const preferredInstanceAvailable =
    preferredInstanceId != null &&
    instances.some((item) => Number(item.id) === Number(preferredInstanceId));
  const resolvedInstanceId =
    routeSession?.agentInstanceId ??
    (preferredInstanceAvailable ? preferredInstanceId : undefined) ??
    instances[0]?.id;
  const activeSession = routeSession;
  const activeSessionId = routeSessionQuery.isError
    ? activeSession?.id
    : (resolvedSessionId ?? activeSession?.id);
  const currentInstanceId =
    activeSession?.agentInstanceId ?? resolvedInstanceId;
  const activeInstance = instances.find(
    (item) => item.id === currentInstanceId,
  );
  // A session bound to a shared/enterprise instance (for example the Project Assistant)
  // is not part of the user's personal instances. In that case the backend must resolve
  // the model route from the instance itself; passing a personal route override would
  // fail the enterprise/shared-instance ownership check.
  const hideModelSelector =
    Boolean(activeSession) &&
    !activeInstance &&
    !locked &&
    !instancesQuery.isLoading;
  const effectiveModelRouteId = hideModelSelector ? undefined : modelRouteId;

  useEffect(() => {
    if (!activeSession?.id) return;
    onSessionLoadedRef.current?.({
      id: Number(activeSession.id),
      title: activeSession.title || '',
      agentInstanceId: activeSession.agentInstanceId,
    });
  }, [activeSession?.id, activeSession?.title, activeSession?.agentInstanceId]);

  useEffect(() => {
    if (
      embeddedMode ||
      locked ||
      variant !== 'docked' ||
      !onSelectInstance ||
      routeSession?.agentInstanceId == null
    ) {
      return;
    }
    if (Number(routeSession.agentInstanceId) !== Number(selectedInstanceId)) {
      onSelectInstance(Number(routeSession.agentInstanceId));
    }
  }, [
    routeSession?.agentInstanceId,
    selectedInstanceId,
    onSelectInstance,
    embeddedMode,
    locked,
    variant,
  ]);

  useEffect(() => {
    if (embeddedMode || locked) return;
    if (variant !== 'docked' || !onSelectInstance) return;
    if (!instances.length) return;
    const exists =
      selectedInstanceId != null &&
      instances.some(
        (item: any) => Number(item.id) === Number(selectedInstanceId),
      );
    if (!exists) onSelectInstance(Number(instances[0].id));
  }, [
    embeddedMode,
    locked,
    variant,
    onSelectInstance,
    instances,
    selectedInstanceId,
  ]);

  const {
    query: timelineQuery,
    rows: timelineRows,
    refresh: refreshTimeline,
  } = useSessionTimeline(activeSessionId);
  const runtimeStateQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'runtime-state', activeSessionId),
    queryFn: ({ signal }) =>
      sessionApi.runtimeState(activeSessionId as number, { signal }),
    enabled: Boolean(activeSessionId),
  });
  const reasoningQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'session-reasoning',
      activeSessionId,
      effectiveModelRouteId,
    ),
    queryFn: ({ signal }) =>
      sessionApi.reasoning(activeSessionId as number, effectiveModelRouteId, {
        signal,
      }),
    enabled: Boolean(activeSessionId),
  });
  const usageForRingQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-usage', activeSessionId),
    queryFn: ({ signal }) =>
      sessionApi.usage(activeSessionId as number, { signal }),
    enabled: Boolean(activeSessionId),
  });
  const backgroundJobsQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'session-background-jobs',
      activeSessionId,
    ),
    queryFn: ({ signal }) =>
      sessionApi.backgroundJobs(
        activeSessionId as number,
        {
          deliveryMode: BACKGROUND_JOB_DELIVERY_MODE,
        },
        { signal },
      ),
    enabled: Boolean(activeSessionId),
    refetchInterval: activeSessionId ? TIMING.BACKGROUND_JOB_POLL_MS : false,
  });
  const runningBackgroundJobs = useMemo(
    () => normalizeRunningBackgroundJobs(backgroundJobsQuery.data),
    [backgroundJobsQuery.data],
  );
  const runningBackgroundJobSignature = runningBackgroundJobs
    .map((job) => `${job.jobId ?? ''}:${job.status ?? ''}`)
    .join('|');
  useEffect(() => {
    if (
      runningBackgroundJobSignature ===
      lastRunningBackgroundJobSignatureRef.current
    ) {
      return;
    }
    lastRunningBackgroundJobSignatureRef.current =
      runningBackgroundJobSignature;
    if (activeSessionId) void refreshTimeline(activeSessionId);
  }, [runningBackgroundJobSignature, activeSessionId, refreshTimeline]);

  const runtimeState = runtimeStateQuery.data;
  const runtimeRunning = ACTIVE_RUN_STATUSES.has(
    String(runtimeState?.runStatus || ''),
  );
  const effectiveActiveInputMode: ActiveInputMode =
    (runtimeState?.activeInputMode as ActiveInputMode) ||
    ACTIVE_INPUT_MODE.APPEND;
  const reasoningLevels = reasoningQuery.data?.levels || [];
  const effectiveReasoning =
    reasoningEffort ||
    reasoningQuery.data?.selectedLevel ||
    reasoningQuery.data?.defaultLevel;
  const liveTimelineRows = useMemo(
    () => mergeCompactionStreamRows(timelineRows, compactionStreams),
    [timelineRows, compactionStreams],
  );
  const reconciledTimelineRows = useMemo(() => {
    if (!runningBackgroundJobs.length) return liveTimelineRows;
    const byCallId = new Map<string, BackgroundJobLike>();
    for (const job of runningBackgroundJobs) {
      const callId = String(job?.callId ?? '');
      if (callId) byCallId.set(callId, job);
    }
    if (!byCallId.size) return liveTimelineRows;
    return liveTimelineRows.map((row) => {
      if (rowKind(row) !== TIMELINE_KIND.TOOL) return row;
      const callId = String(row?.content?.callId ?? '');
      const job = callId ? byCallId.get(callId) : undefined;
      return job ? toBackgroundJobRow(row, job) : row;
    });
  }, [liveTimelineRows, runningBackgroundJobs]);
  const visibleRows = useMemo(
    () =>
      visibleTimelineRows(
        mergeOptimisticTimelineRows(
          reconciledTimelineRows,
          optimisticMessages,
          activeSessionId,
        ),
      ),
    [reconciledTimelineRows, optimisticMessages, activeSessionId],
  );
  timelineRowsRef.current = liveTimelineRows;
  const backgroundableCount = useMemo(
    () =>
      visibleRows.filter(
        (row) =>
          rowKind(row) === TIMELINE_KIND.TOOL &&
          Boolean(row?.content?.backgroundable) &&
          !row?.content?.backgrounded,
      ).length,
    [visibleRows],
  );
  const timelineLoading = timelineQuery.isLoading && Boolean(activeSessionId);
  const streamingActive = useMemo(
    () => Object.keys(streamingDeltas).length > 0,
    [streamingDeltas],
  );

  const selectedRoute = useMemo(
    () =>
      routes.find((route: any) => route.id === effectiveModelRouteId) ||
      routes.find((route: any) => route.id === activeInstance?.modelRouteId),
    [routes, effectiveModelRouteId, activeInstance?.modelRouteId],
  );
  const maxInputTokens = selectedRoute?.maxInputTokens;
  const isTaskSession = activeSession?.sessionType === SESSION_TYPE.TASK;
  const computedReadOnly = Boolean(activeSession?.readOnly) || isTaskSession;
  const readOnly = readOnlyProp ?? computedReadOnly;
  const sendBlocked = runtimeState?.canSend === false;

  attachmentsRef.current = attachments;
  inputRef.current = input;
  activeSessionIdRef.current = activeSessionId;

  useEffect(() => {
    onModelRouteChangeRef.current?.(modelRouteId);
  }, [modelRouteId]);

  useEffect(() => {
    onPreferencesChangeRef.current?.({
      runMode,
      activeInputMode,
      deviceConnectionId,
    });
  }, [runMode, activeInputMode, deviceConnectionId]);

  const clearFinishTimer = useCallback(() => {
    finishEpochRef.current += 1;
    if (finishClearTimerRef.current) {
      window.clearTimeout(finishClearTimerRef.current);
      finishClearTimerRef.current = undefined;
    }
  }, []);

  const refreshSessionQueries = useCallback(
    (sessionIdToRefresh: number) => {
      const timelineRefresh = refreshTimeline(sessionIdToRefresh);
      const keys: Array<readonly unknown[]> = [
        tenantQueryKey(tenantId, 'runtime-state', sessionIdToRefresh),
        tenantQueryKey(tenantId, 'session-usage', sessionIdToRefresh),
        tenantQueryKey(tenantId, 'session-context', sessionIdToRefresh),
        tenantQueryKey(tenantId, 'session-tool-stats', sessionIdToRefresh),
        tenantQueryKey(tenantId, 'session-latest-tools', sessionIdToRefresh),
        tenantQueryKey(
          tenantId,
          'session-pending-approvals',
          sessionIdToRefresh,
        ),
        tenantQueryKey(
          tenantId,
          'session-pending-clarifications',
          sessionIdToRefresh,
        ),
        tenantQueryKey(tenantId, 'session-reasoning', sessionIdToRefresh),
        tenantQueryKey(tenantId, 'session-background-jobs', sessionIdToRefresh),
      ];
      for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
      }
      return timelineRefresh;
    },
    [queryClient, refreshTimeline, tenantId],
  );

  const invalidateRuntime = useCallback(() => {
    if (!activeSessionId) return Promise.resolve();
    return refreshSessionQueries(activeSessionId);
  }, [activeSessionId, refreshSessionQueries]);

  const scheduleRuntimeRefresh = useCallback(() => {
    if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = undefined;
      void invalidateRuntime();
    }, TIMING.RUNTIME_REFRESH_DEBOUNCE_MS);
  }, [invalidateRuntime]);

  const patchTimelineRows = useCallback(
    (sessionIdToPatch: number, updater: (row: TimelineRow) => TimelineRow) => {
      queryClient.setQueryData<InfiniteData<TimelinePage>>(
        timelineQueryKey(tenantId, sessionIdToPatch),
        (old) => {
          if (!old) return old;
          let changed = false;
          const pages = old.pages.map((page) => {
            let pageChanged = false;
            const rows = (page.rows ?? []).map((row) => {
              const next = updater(row);
              if (next !== row) pageChanged = true;
              return next;
            });
            if (!pageChanged) return page;
            changed = true;
            return { ...page, rows };
          });
          return changed ? { ...old, pages } : old;
        },
      );
    },
    [queryClient, tenantId],
  );

  const handleBackgroundTool = useCallback(
    async (row: TimelineRow) => {
      const sid = activeSessionId;
      if (!sid || readOnly) return;
      let recordId = backgroundJobRecordId(row);
      if (recordId == null) {
        try {
          const latestCalls = await sessionApi.latestToolCalls(sid);
          recordId = backgroundJobRecordId(row, latestCalls);
        } catch {
          recordId = null;
        }
      }
      if (recordId == null) {
        message.warning(
          intl.formatMessage({ id: 'chat.backgroundJob.recordNotFound' }),
        );
        return;
      }
      try {
        const job = await sessionApi.backgroundToolCall(sid, recordId);
        if (job?.jobId) {
          const rowSeq = String(row.seq ?? '');
          patchTimelineRows(sid, (item) =>
            String(item.seq ?? '') === rowSeq
              ? toBackgroundJobRow(item, job)
              : item,
          );
          queryClient.setQueryData<BackgroundJobLike[]>(
            tenantQueryKey(tenantId, 'session-background-jobs', sid),
            (previous) =>
              mergeBackgroundJobs(Array.isArray(previous) ? previous : [], [
                job,
              ]),
          );
        }
        message.success(intl.formatMessage({ id: 'chat.backgroundJob.moved' }));
        void invalidateRuntime();
      } catch (error) {
        void invalidateRuntime();
        message.warning(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.backgroundJob.moveConflict' }),
          ),
        );
      }
    },
    [
      activeSessionId,
      readOnly,
      patchTimelineRows,
      queryClient,
      tenantId,
      message,
      intl,
      invalidateRuntime,
    ],
  );

  const handleBackgroundAll = useCallback(async () => {
    const sid = activeSessionId;
    if (!sid || readOnly || backgroundingAll) return;
    setBackgroundingAll(true);
    try {
      const res = await sessionApi.backgroundSessionJobs(sid);
      const jobs: BackgroundJobLike[] = Array.isArray(res?.jobs)
        ? res.jobs
        : [];
      if (jobs.length) {
        const byCallId = new Map<string, BackgroundJobLike>();
        for (const job of jobs) {
          const callId = String(job?.callId || '');
          if (callId) byCallId.set(callId, job);
        }
        patchTimelineRows(sid, (item) => {
          if (rowKind(item) !== TIMELINE_KIND.TOOL) return item;
          const callId = String(item?.content?.callId || '');
          const job = callId ? byCallId.get(callId) : undefined;
          return job ? toBackgroundJobRow(item, job) : item;
        });
        queryClient.setQueryData<BackgroundJobLike[]>(
          tenantQueryKey(tenantId, 'session-background-jobs', sid),
          (previous) =>
            mergeBackgroundJobs(Array.isArray(previous) ? previous : [], jobs),
        );
        message.success(
          intl.formatMessage(
            { id: 'chat.backgroundJob.movedAllCount' },
            { count: jobs.length },
          ),
        );
      }
      void invalidateRuntime();
    } catch (error) {
      void invalidateRuntime();
      message.warning(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.backgroundJob.moveConflict' }),
        ),
      );
    } finally {
      setBackgroundingAll(false);
    }
  }, [
    activeSessionId,
    readOnly,
    backgroundingAll,
    patchTimelineRows,
    queryClient,
    tenantId,
    message,
    intl,
    invalidateRuntime,
  ]);

  const handleStopBackgroundJob = useCallback(
    async (jobId: string) => {
      const sid = activeSessionId;
      if (!sid || !jobId || readOnly || stoppingBackgroundJobIds[jobId]) {
        return;
      }
      setStoppingBackgroundJobIds((previous) => ({
        ...previous,
        [jobId]: true,
      }));
      try {
        await sessionApi.stopBackgroundJob(sid, jobId);
        queryClient.setQueryData<BackgroundJobLike[]>(
          tenantQueryKey(tenantId, 'session-background-jobs', sid),
          (previous) =>
            removeBackgroundJob(Array.isArray(previous) ? previous : [], jobId),
        );
        patchTimelineRows(sid, (item) => stopBackgroundJobRow(item, jobId));
        void invalidateRuntime();
      } catch (error) {
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-background-jobs', sid),
        });
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.backgroundJob.stopFailed' }),
          ),
        );
      } finally {
        setStoppingBackgroundJobIds((previous) => {
          const next = { ...previous };
          delete next[jobId];
          return next;
        });
      }
    },
    [
      activeSessionId,
      readOnly,
      stoppingBackgroundJobIds,
      queryClient,
      tenantId,
      patchTimelineRows,
      invalidateRuntime,
      message,
      intl,
    ],
  );

  const handleWithdrawPendingInput = useCallback(
    async (messageId: string) => {
      const sid = activeSessionId;
      if (!sid || !messageId || readOnly) return;
      try {
        const res = await sessionApi.withdrawQueue(sid, messageId);
        if (res?.result === INPUT_WITHDRAW_RESULT.ALREADY_CONSUMED) {
          message.warning(
            intl.formatMessage({
              id: 'chat.pendingInput.withdrawAlreadyRunning',
            }),
          );
        } else if (res?.result === INPUT_WITHDRAW_RESULT.NOT_FOUND) {
          message.warning(
            intl.formatMessage({ id: 'chat.pendingInput.withdrawNotFound' }),
          );
        }
        await refreshSessionQueries(sid);
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.pendingInput.withdrawFailed' }),
          ),
        );
        await refreshSessionQueries(sid);
      }
    },
    [activeSessionId, readOnly, message, intl, refreshSessionQueries],
  );

  const streamStatus = useRuntimeStream(activeSessionId, {
    onOpen: () => {
      clearFinishTimer();
      setStreamingDeltas({});
      void invalidateRuntime();
    },
    onEvent: (eventType, data) => {
      if (eventType === RUNTIME_EVENT.HEARTBEAT) return;
      if (
        data?.sessionId != null &&
        activeSessionId != null &&
        Number(data.sessionId) !== activeSessionId
      ) {
        return;
      }
      if (
        String(eventType).toLowerCase() === RUNTIME_EVENT.INPUT_MESSAGE_UPDATED
      ) {
        if (activeSessionId && data?.seq != null) {
          const seq = Number(data.seq);
          if (Number.isFinite(seq)) {
            patchTimelineRows(activeSessionId, (row) => {
              if (Number(row.seq) !== seq) return row;
              const content =
                row?.content && typeof row.content === 'object'
                  ? row.content
                  : {};
              return {
                ...row,
                content: {
                  ...content,
                  ...(typeof data.inputStatus === 'string'
                    ? { inputStatus: data.inputStatus }
                    : {}),
                  ...(typeof data.inputMode === 'string'
                    ? { mode: data.inputMode }
                    : {}),
                  ...(typeof data.messageId === 'string'
                    ? { messageId: data.messageId }
                    : {}),
                },
              };
            });
          }
        }
        scheduleRuntimeRefresh();
        return;
      }
      if (
        String(eventType).toLowerCase() === RUNTIME_EVENT.BACKGROUND_JOB_UPDATED
      ) {
        if (activeSessionId) {
          void queryClient.invalidateQueries({
            queryKey: tenantQueryKey(
              tenantId,
              'session-background-jobs',
              activeSessionId,
            ),
          });
        }
        scheduleRuntimeRefresh();
        return;
      }
      const compactionState = compactionStatusState(data);
      if (compactionState) {
        const seq = compactionSeq(data);
        if (seq != null) {
          setCompactionStreams((previous) =>
            applyCompactionStatus(previous, seq, compactionState),
          );
          if (compactionState !== COMPACTION_STATE.RUNNING) {
            scheduleRuntimeRefresh();
          }
        } else {
          scheduleRuntimeRefresh();
        }
        return;
      }
      if (isTerminalRunEvent(eventType, data)) {
        clearFinishTimer();
        const finishEpoch = finishEpochRef.current;
        setSending(false);
        setPendingAcceptedRun(null);
        void invalidateRuntime().finally(() => {
          if (finishEpoch !== finishEpochRef.current) return;
          finishClearTimerRef.current = window.setTimeout(() => {
            finishClearTimerRef.current = undefined;
            if (finishEpoch !== finishEpochRef.current) return;
            setStreamingDeltas((previous) => {
              if (!Object.keys(previous).length) return previous;
              return {};
            });
          }, TIMING.CHAT_FINISH_STREAM_FALLBACK_MS);
        });
        return;
      }
      if (data?.reasoningSubType === RUNTIME_SUBTYPE.SESSION_UPDATED) {
        if (activeSessionId) {
          void queryClient.invalidateQueries({
            queryKey: tenantQueryKey(
              tenantId,
              'session-detail',
              activeSessionId,
            ),
          });
        }
      }
      const delta = classifyStreamDelta(eventType, data);
      if (delta) {
        if (delta.kind === STREAM_DELTA_KIND.COMPACTION) {
          const seq = parseStreamKey(delta.key);
          if (seq != null) {
            setCompactionStreams((previous) =>
              appendCompactionStreamDelta(previous, seq, delta.text),
            );
          }
          return;
        }
        setStreamingDeltas((previous) =>
          appendStreamingDelta(previous, delta.key, delta.field, delta.text),
        );
        return;
      }
      scheduleRuntimeRefresh();
    },
  });

  useEffect(() => {
    setStreamingDeltas((previous) =>
      pruneStreamingDeltas(previous, timelineRows),
    );
  }, [timelineRows]);

  useEffect(() => {
    setCompactionStreams((previous) =>
      pruneCompactionStreams(previous, timelineRows),
    );
  }, [timelineRows]);

  useEffect(() => {
    setOptimisticMessages((previous) =>
      removeSettledOptimisticMessages(previous, timelineRows),
    );
  }, [timelineRows]);

  useEffect(() => {
    if (refreshTimerRef.current) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = undefined;
    }
    sessionEpochRef.current += 1;
    historyRunIdRef.current = undefined;
    historyDraftRef.current = '';
    historyLoadingRef.current = false;
    clearFinishTimer();
    setStreamingDeltas({});
    setCompactionStreams({});
    setStoppingBackgroundJobIds({});
    setBackgroundingAll(false);
    setInput('');
    const previousAttachments = attachmentsRef.current;
    previousAttachments.forEach(releaseAttachmentPreview);
    setAttachments([]);
    const pendingSessionId = pendingSendSessionIdRef.current;
    const isPendingSendTarget =
      pendingSessionId != null && pendingSessionId === activeSession?.id;
    if (!isPendingSendTarget) {
      pendingSendSessionIdRef.current = undefined;
      sendTokenRef.current += 1;
      setSending(false);
    }
    setPendingAcceptedRun(null);
    if (!activeSession) {
      setRunMode(RUN_MODE.WRITE);
      setActiveInputMode('');
      setDeviceConnectionId(undefined);
      setModelRouteId(undefined);
      setReasoningEffort(undefined);
      return;
    }
    if (isPendingSendTarget) return;
    setRunMode((activeSession.runMode as RunMode) || RUN_MODE.WRITE);
    setActiveInputMode(activeSession.activeInputMode || '');
    setDeviceConnectionId(activeSession.deviceConnectionId ?? undefined);
    setModelRouteId(activeInstance?.modelRouteId ?? undefined);
    setReasoningEffort(undefined);
  }, [activeSession?.id]);

  useEffect(() => {
    if (modelRouteId != null) return;
    if (activeSession && activeInstance?.modelRouteId != null) {
      setModelRouteId(activeInstance.modelRouteId);
    }
  }, [activeSession, activeInstance?.modelRouteId, modelRouteId]);

  useEffect(() => {
    if (hideModelSelector) {
      setModelRouteId(undefined);
    }
  }, [hideModelSelector]);

  useEffect(() => {
    if (!activeInstance) return;
    if (!routes.length) return;
    const available = new Set(routes.map((route: any) => route.id));
    if (modelRouteId != null && available.has(modelRouteId)) return;
    const instanceRoute = activeInstance?.modelRouteId;
    const preferred =
      instanceRoute != null && available.has(instanceRoute)
        ? instanceRoute
        : routes[0]?.id;
    if (preferred != null) setModelRouteId(preferred);
  }, [routes, activeInstance?.id, activeInstance?.modelRouteId, modelRouteId]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      if (finishClearTimerRef.current) {
        window.clearTimeout(finishClearTimerRef.current);
        finishClearTimerRef.current = undefined;
      }
      attachmentsRef.current.forEach(releaseAttachmentPreview);
    };
  }, []);

  const createSession = async (targetInstanceId?: number): Promise<any> => {
    const id = targetInstanceId || currentInstanceId || instances[0]?.id;
    if (!id) {
      message.warning(intl.formatMessage({ id: 'chat.noAgentsAvailable' }));
      return null;
    }
    try {
      const created = await sessionApi.create({
        agentInstanceId: id,
        title: intl.formatMessage({ id: 'chat.newSessionTitle' }),
        deviceConnectionId,
      });
      if (created?.id) {
        if (!activeSessionId) {
          try {
            if (runMode !== RUN_MODE.WRITE) {
              await sessionApi.updateRunMode(created.id, runMode);
            }
            if (activeInputMode) {
              await sessionApi.updateActiveInputMode(
                created.id,
                activeInputMode,
              );
            }
          } catch {
            // Persisting pre-session overrides is best-effort.
          }
        }
        const normalized = {
          id: Number(created.id),
          title:
            created.title || intl.formatMessage({ id: 'chat.newSessionTitle' }),
          agentInstanceId: Number(created.agentInstanceId ?? id),
        };
        seedNewSessionCaches(queryClient, tenantId, {
          ...created,
          ...normalized,
        });
        onSessionCreatedRef.current?.(normalized);
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-search'),
        });
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-detail', created.id),
        });
        history.push(buildSessionPath(resolvedBasePath, normalized.id));
      }
      return created;
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.sessionCreateFailed' }),
        ),
      );
      return null;
    }
  };

  const uploadCountRef = useRef(0);
  const beginUpload = () => {
    uploadCountRef.current += 1;
    setUploading(true);
  };
  const endUpload = () => {
    uploadCountRef.current = Math.max(0, uploadCountRef.current - 1);
    if (uploadCountRef.current === 0) setUploading(false);
  };

  const uploadAttachment = async (file: File) => {
    if (readOnly || sendBlocked) return;
    const validation = validateChatAttachment(file);
    if (validation === 'type') {
      message.warning(intl.formatMessage({ id: 'chat.attachmentTypeInvalid' }));
      return;
    }
    if (validation === 'size') {
      message.warning(intl.formatMessage({ id: 'chat.attachmentTooLarge' }));
      return;
    }
    beginUpload();
    try {
      const result = await sessionApi.uploadFile(file);
      const previewUrl = URL.createObjectURL(file);
      setAttachments((previous) => [
        ...previous,
        {
          fileKey: result.fileKey,
          name: file.name || result.fileKey,
          contentType: result.contentType,
          previewUrl,
        },
      ]);
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.uploadFailed' })),
      );
    } finally {
      endUpload();
    }
  };

  const handlePickFile = (file: File) => {
    void uploadAttachment(file);
  };

  const handlePasteFiles = (files: File[]) => {
    if (readOnly || sendBlocked) return;
    for (const file of files) {
      void uploadAttachment(file);
    }
  };

  const removeAttachment = (fileKey: string) => {
    const target = attachments.find((item) => item.fileKey === fileKey);
    releaseAttachmentPreview(target);
    setAttachments((previous) =>
      previous.filter((item) => item.fileKey !== fileKey),
    );
  };

  const send = async () => {
    if (sending || uploading || readOnly || sendBlocked) return;
    const text = input.trim();
    const pendingAttachments = attachments;
    if (!text && !pendingAttachments.length) return;
    if (text.length > CHAT_MESSAGE_MAX_LENGTH) {
      message.warning(intl.formatMessage({ id: 'chat.messageTooLong' }));
      return;
    }
    const requestInput = input;
    const sendToken = ++sendTokenRef.current;
    const optimisticId = `optimistic-${sendToken}`;
    const baselineSeq = highestTimelineSeq(timelineRowsRef.current) ?? 0;
    const optimisticAttachments = pendingAttachments.map((item) => ({
      fileKey: item.fileKey,
      contentType: item.contentType,
    }));
    let targetSessionId = activeSessionId;
    const restoreDraft = () => {
      setOptimisticMessages((previous) =>
        previous.filter((item) => item.id !== optimisticId),
      );
      const currentSessionId = activeSessionIdRef.current;
      const sameTarget =
        targetSessionId != null
          ? currentSessionId === targetSessionId
          : currentSessionId == null;
      if (!sameTarget) return;
      setInput((previous) => (previous ? previous : requestInput));
      setAttachments((previous) =>
        previous.length ? previous : pendingAttachments,
      );
    };
    clearFinishTimer();
    setSending(true);
    setPendingAcceptedRun(null);
    setStreamingDeltas({});
    setOptimisticMessages((previous) => [
      ...previous,
      {
        id: optimisticId,
        sessionId: targetSessionId,
        text,
        attachments: optimisticAttachments,
        baselineSeq,
        status: OPTIMISTIC_MESSAGE_STATUS.PENDING,
        createdAt: Date.now(),
      },
    ]);
    setTimelineScrollSignal((value) => value + 1);
    setInput('');
    setAttachments([]);
    try {
      if (!targetSessionId) {
        if (embeddedMode) {
          restoreDraft();
          return;
        }
        const created = await createSession(currentInstanceId);
        targetSessionId = created?.id;
        if (!targetSessionId) {
          restoreDraft();
          return;
        }
        setOptimisticMessages((previous) =>
          previous.map((item) =>
            item.id === optimisticId
              ? { ...item, sessionId: targetSessionId }
              : item,
          ),
        );
      }
      pendingSendSessionIdRef.current = targetSessionId;
      const result = await sessionApi.chat(targetSessionId, {
        message: text || undefined,
        modelRouteId: effectiveModelRouteId,
        attachmentKeys: pendingAttachments.map((item) => item.fileKey),
        runMode,
        reasoningEffort: effectiveReasoning,
        deviceConnectionId,
      });
      const responseRunId = Number(result?.runId);
      setPendingAcceptedRun({
        sessionId: targetSessionId,
        runId:
          Number.isFinite(responseRunId) && responseRunId > 0
            ? responseRunId
            : undefined,
      });
      setOptimisticMessages((previous) =>
        previous.map((item) => {
          if (item.id !== optimisticId) return item;
          const responseTimelineSeq = Number(result?.timelineSeq);
          return {
            ...item,
            sessionId: targetSessionId,
            status: OPTIMISTIC_MESSAGE_STATUS.ACCEPTED,
            runId:
              Number.isFinite(responseRunId) && responseRunId > 0
                ? responseRunId
                : item.runId,
            messageId:
              typeof result?.messageId === 'string' && result.messageId
                ? result.messageId
                : item.messageId,
            timelineSeq:
              Number.isFinite(responseTimelineSeq) && responseTimelineSeq > 0
                ? responseTimelineSeq
                : item.timelineSeq,
          };
        }),
      );
      pendingAttachments.forEach(releaseAttachmentPreview);
      historyRunIdRef.current = undefined;
      historyDraftRef.current = '';
      if (targetSessionId) refreshSessionQueries(targetSessionId);
    } catch (error) {
      restoreDraft();
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.messageSendFailed' }),
        ),
      );
    } finally {
      if (sendTokenRef.current === sendToken) {
        pendingSendSessionIdRef.current = undefined;
        setSending(false);
      }
    }
  };

  const stop = async () => {
    if (!activeSessionId || readOnly) return;
    try {
      await sessionApi.stop(activeSessionId);
      clearFinishTimer();
      setSending(false);
      setPendingAcceptedRun(null);
      setStreamingDeltas({});
      message.success(intl.formatMessage({ id: 'chat.stopped' }));
      void invalidateRuntime();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    }
  };

  const updateSessionField = async (
    field: 'runMode' | 'activeInputMode' | 'deviceConnectionId',
    value: string | number | undefined,
  ) => {
    if (readOnly) return;
    if (!activeSessionId) {
      if (field === 'runMode') setRunMode(value as RunMode);
      else if (field === 'activeInputMode')
        setActiveInputMode(String(value || ''));
      else setDeviceConnectionId(value as number | undefined);
      return;
    }
    try {
      if (field === 'runMode') {
        const next = value as RunMode;
        await sessionApi.updateRunMode(activeSessionId, next);
        setRunMode(next);
        message.success(intl.formatMessage({ id: 'chat.runModeUpdated' }));
      } else if (field === 'activeInputMode') {
        const next = String(value || '');
        await sessionApi.updateActiveInputMode(activeSessionId, next || null);
        setActiveInputMode(next);
        message.success(intl.formatMessage({ id: 'chat.inputModeUpdated' }));
      } else {
        const next = value as number | undefined;
        await sessionApi.updateDeviceConnection(activeSessionId, next ?? null);
        setDeviceConnectionId(next);
        message.success(intl.formatMessage({ id: 'chat.deviceUpdated' }));
      }
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-detail', activeSessionId),
      });
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    }
  };

  const loadHistory = async (direction: 'prev' | 'next') => {
    const sessionIdForHistory = activeSessionIdRef.current;
    if (
      !sessionIdForHistory ||
      historyLoadingRef.current ||
      sending ||
      readOnly
    )
      return;
    historyLoadingRef.current = true;
    const epoch = sessionEpochRef.current;
    const currentRunId = historyRunIdRef.current;
    try {
      const result: any = await sessionApi.messageHistory(
        sessionIdForHistory,
        direction,
        currentRunId,
      );
      if (
        epoch !== sessionEpochRef.current ||
        activeSessionIdRef.current !== sessionIdForHistory
      )
        return;
      if (direction === 'prev') {
        if (result?.userMessage != null) {
          if (currentRunId == null) historyDraftRef.current = inputRef.current;
          historyRunIdRef.current = result.runId ?? undefined;
          setInput(String(result.userMessage));
        }
      } else if (result?.userMessage != null) {
        historyRunIdRef.current = result.runId ?? undefined;
        setInput(String(result.userMessage));
      } else {
        historyRunIdRef.current = undefined;
        setInput(historyDraftRef.current);
        historyDraftRef.current = '';
      }
    } catch {
      // History navigation is best-effort.
    } finally {
      historyLoadingRef.current = false;
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (!readOnly && !sendBlocked) void send();
      return;
    }
    if (event.nativeEvent.isComposing || event.shiftKey) return;
    if (!activeSessionId) return;
    if (event.key === 'ArrowUp') {
      if (sending || readOnly) return;
      if (
        !isHistoryUpNavigationAllowed(
          input,
          event.currentTarget.selectionStart,
          event.currentTarget.selectionEnd,
        )
      ) {
        return;
      }
      event.preventDefault();
      void loadHistory('prev');
      return;
    }
    if (event.key === 'ArrowDown') {
      if (historyRunIdRef.current == null || sending || readOnly) return;
      event.preventDefault();
      void loadHistory('next');
    }
  };

  const modelOptions: SelectOption[] = routes.map((route: any) => {
    const modelName = route.modelName || `#${route.id}`;
    return {
      value: route.id,
      label: route.providerName
        ? `${route.providerName} / ${modelName}`
        : modelName,
      modelName,
      providerName: route.providerName || undefined,
    };
  });
  const reasoningOptions: SelectOption[] = reasoningLevels.map((level: any) => {
    const label = intl.formatMessage({
      id:
        REASONING_LEVEL_LABEL_KEYS[level.value] || REASONING_DEFAULT_LABEL_KEY,
    });
    return {
      value: level.value,
      label:
        level.feasible === false
          ? `${label} · ${intl.formatMessage({ id: 'chat.reasoningInfeasible' })}`
          : label,
      disabled: level.feasible === false,
    };
  });
  const deviceOptions: SelectOption[] = [
    {
      value: CHAT_DEVICE_AUTO_VALUE,
      label: intl.formatMessage({ id: 'chat.deviceAuto' }),
    },
    ...(devicesQuery.data || []).map((device: any) => ({
      value: device.id,
      label: `${device.name || `#${device.id}`} · ${intl.formatMessage({
        id: device.online ? 'chat.deviceOnline' : 'chat.deviceOffline',
      })}`,
    })),
  ];
  const contextPercentValue =
    contextPercent(
      usageForRingQuery.data?.latestPromptTokens,
      maxInputTokens,
    ) || 0;
  const showEmptyCanvas =
    !activeSessionId ||
    (!timelineLoading && !visibleRows.length && !streamingActive);
  const showHead =
    Boolean(activeSessionId) &&
    !trainingMode &&
    (variant === 'docked' ||
      Boolean(observability) ||
      backgroundableCount > 0 ||
      streamStatus === SSE_STATUS.RECONNECTING);
  const awaitingAcceptedRun =
    pendingAcceptedRun != null &&
    (pendingAcceptedRun.sessionId == null ||
      activeSessionId == null ||
      Number(pendingAcceptedRun.sessionId) === Number(activeSessionId));
  const working =
    !readOnly &&
    (sending || awaitingAcceptedRun || runtimeRunning || streamingActive);

  useEffect(() => {
    if (!pendingAcceptedRun) return;
    if (!awaitingAcceptedRun) {
      setPendingAcceptedRun(null);
      return;
    }
    if (runtimeRunning) {
      setPendingAcceptedRun(null);
      return;
    }
    if (
      pendingAcceptedRun.runId != null &&
      runtimeState &&
      Number(runtimeState.runId) === Number(pendingAcceptedRun.runId) &&
      !ACTIVE_RUN_STATUSES.has(String(runtimeState.runStatus || ''))
    ) {
      setPendingAcceptedRun(null);
    }
  }, [pendingAcceptedRun, awaitingAcceptedRun, runtimeRunning, runtimeState]);

  useEffect(() => {
    if (!pendingAcceptedRun) return;
    const timer = window.setTimeout(
      () => setPendingAcceptedRun(null),
      TIMING.CHAT_RUN_START_FALLBACK_MS,
    );
    return () => window.clearTimeout(timer);
  }, [pendingAcceptedRun]);

  useEffect(() => {
    if (activeSessionId == null) return;
    onWorkingChangeRef.current?.(activeSessionId, working);
  }, [activeSessionId, working]);

  useEffect(() => {
    if (activeSessionId == null) return;
    return () => {
      onWorkingChangeRef.current?.(activeSessionId, false);
    };
  }, [activeSessionId]);

  const composerElement = isTaskSession ? (
    <div className="task-session-readonly-banner" role="status">
      {intl.formatMessage({ id: 'chat.taskSessionReadOnly' })}
    </div>
  ) : (
    <ChatComposer
      input={input}
      onInputChange={setInput}
      onKeyDown={handleComposerKeyDown}
      attachments={attachments}
      uploading={uploading}
      onPickFile={handlePickFile}
      onPasteFiles={handlePasteFiles}
      onRemoveAttachment={removeAttachment}
      modelRouteId={effectiveModelRouteId}
      modelOptions={modelOptions}
      hideModelSelector={hideModelSelector}
      onModelChange={(value) => {
        setModelRouteId(value);
        setReasoningEffort(undefined);
      }}
      reasoningSupported={Boolean(reasoningQuery.data?.supported)}
      reasoningPending={Boolean(activeSessionId && reasoningQuery.isLoading)}
      reasoningRunning={Boolean(reasoningQuery.data?.running)}
      reasoningEffort={effectiveReasoning}
      reasoningOptions={reasoningOptions}
      onReasoningChange={(value) => setReasoningEffort(value || undefined)}
      runMode={runMode}
      onRunModeChange={(value) => void updateSessionField('runMode', value)}
      activeInputMode={activeInputMode}
      effectiveActiveInputMode={effectiveActiveInputMode}
      onActiveInputModeChange={(value) =>
        void updateSessionField('activeInputMode', value)
      }
      deviceConnectionId={deviceConnectionId}
      deviceOptions={deviceOptions}
      onDeviceConnectionChange={(value) =>
        void updateSessionField('deviceConnectionId', value)
      }
      readOnly={readOnly}
      sendBlocked={sendBlocked}
      working={working}
      onSend={() => void send()}
      onStop={() => void stop()}
    />
  );

  useEffect(() => {
    onSseStatusChange?.(streamStatus === SSE_STATUS.OPEN);
  }, [streamStatus, onSseStatusChange]);

  return (
    <section
      className={`chat-card${variant === 'floating' ? ' chat-card-floating' : ''}`}
      data-session-id={activeSessionId ?? ''}
    >
      {showHead ? (
        <div className="chat-card-head">
          {backgroundableCount > 0 ? (
            <button
              type="button"
              className="chat-background-all-btn"
              disabled={readOnly || backgroundingAll}
              onClick={() => void handleBackgroundAll()}
              title={intl.formatMessage({
                id: 'chat.backgroundJob.moveAllHint',
              })}
            >
              {backgroundingAll ? <LoadingOutlined spin /> : <ExportOutlined />}
              <span className="chat-background-all-btn__label">
                {intl.formatMessage(
                  { id: 'chat.backgroundJob.moveAll' },
                  { count: backgroundableCount },
                )}
              </span>
            </button>
          ) : null}
          {streamStatus === SSE_STATUS.RECONNECTING ? (
            <span className="sse-status">
              <Spin size="small" />
              {intl.formatMessage({ id: 'chat.sseReconnecting' })}
            </span>
          ) : null}
          {!minimal && observability ? (
            <ObservabilityToolbar
              tabs={observability.tabs}
              activeTab={observability.activeTab}
              contextPercent={contextPercentValue}
              tokenText={formatTokens(
                usageForRingQuery.data?.latestPromptTokens,
              )}
              onToggle={observability.onToggle}
              onConsoleClick={observability.onConsoleClick}
              consoleActive={observability.consoleActive}
              browserActive={observability.browserActive}
              localFilesActive={observability.localFilesActive}
              browserSessionId={observability.browserSessionId}
              onBrowserToggle={observability.onBrowserToggle}
              onLocalFilesToggle={observability.onLocalFilesToggle}
            />
          ) : null}
        </div>
      ) : null}
      {showEmptyCanvas ? (
        <div className="chat-canvas">
          <div className="chat-empty">
            <div className="chat-empty-inner">
              <ChatBrandEmblem />
              <h1>{intl.formatMessage({ id: 'chat.welcomeTitle' })}</h1>
              <p>
                {intl.formatMessage({
                  id: activeSessionId
                    ? 'chat.emptyThread'
                    : 'chat.welcomeSubtitle',
                })}
              </p>
              <div className="composer-wrap">{composerElement}</div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            className={`timeline-with-dock ${
              runningBackgroundJobs.length ? 'has-background-dock' : ''
            }`}
          >
            <Timeline
              sessionId={activeSessionId}
              rows={visibleRows}
              streaming={streamingDeltas}
              scrollToBottomSignal={timelineScrollSignal}
              instanceName={activeInstance?.name}
              modelName={selectedRoute?.modelName}
              loading={timelineLoading}
              hasEarlier={Boolean(timelineQuery.hasNextPage)}
              loadingEarlier={timelineQuery.isFetchingNextPage}
              onLoadEarlier={() => void timelineQuery.fetchNextPage()}
              onBackgroundTool={readOnly ? undefined : handleBackgroundTool}
              onStopBackgroundJob={
                readOnly ? undefined : handleStopBackgroundJob
              }
              onWithdrawPendingInput={
                readOnly ? undefined : handleWithdrawPendingInput
              }
              stoppingBackgroundJobIds={stoppingBackgroundJobIds}
            />
            <BackgroundJobDock
              jobs={runningBackgroundJobs}
              stoppingJobIds={stoppingBackgroundJobIds}
              onStop={readOnly ? undefined : handleStopBackgroundJob}
            />
          </div>
          {activeSessionId ? (
            <PendingActions
              sessionId={activeSessionId}
              disabled={readOnly}
              onResolved={invalidateRuntime}
            />
          ) : null}
          {composerElement}
        </>
      )}
    </section>
  );
}
