import {
  CheckOutlined,
  CheckSquareOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  EditOutlined,
  LeftOutlined,
  MessageOutlined,
  RightOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Input, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { SESSION_TYPE } from '@/constants/status';
import { SESSION_TITLE_MAX_LENGTH } from '@/features/chat/constants';
import { sessionListTitle } from '@/features/chat/sessionDisplay';
import {
  buildSessionPageNav,
  formatSessionListTime,
  loadSessionPage,
  sessionListQueryKey,
} from '@/features/chat/sessionListModel';
import { useTenantId } from '@/hooks/useTenantId';
import { sessionApi } from '@/services/agentSphere/sessions';

export interface SessionListPanelProps {
  open: boolean;
  instances: any[];
  activeInstanceId?: number;
  activeSessionId?: number;
  onSelectSession: (id: number) => void;
  onRenameSession?: (sessionId: number, title: string) => Promise<boolean>;
  onCloseSessionPermanent?: (session: any) => Promise<boolean>;
  onBatchCloseSessions?: (ids: number[]) => Promise<boolean>;
  onModalOpenChange?: (open: boolean) => void;
}

export function SessionListPanel(props: SessionListPanelProps) {
  const intl = useIntl();
  const { modal } = AntApp.useApp();
  const tenantId = useTenantId();
  const pageSize = PAGINATION.SESSION_LIST_PAGE_SIZE;
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [pageInput, setPageInput] = useState(String(PAGINATION.DEFAULT_PAGE));
  const wasOpenRef = useRef(props.open);
  const trimmedKeyword = keyword.trim();

  const sessionInstanceLabel = (session: any, instance?: any) => {
    const name = instance?.name || session.agentInstanceName || '-';
    if (session?.sessionType === SESSION_TYPE.TASK) {
      return `${name} · ${intl.formatMessage({ id: 'chat.taskSessionTag' })}`;
    }
    return name;
  };

  useEffect(() => {
    if (!props.open) {
      setPage(PAGINATION.DEFAULT_PAGE);
      setKeyword('');
      setEditingId(null);
      setEditingTitle('');
      setSaving(false);
      setSelectMode(false);
      setSelectedIds(new Set());
    }
  }, [props.open]);

  useEffect(() => {
    setPage(PAGINATION.DEFAULT_PAGE);
    setKeyword('');
    setPageInput(String(PAGINATION.DEFAULT_PAGE));
    setEditingId(null);
    setEditingTitle('');
    setSaving(false);
    setSelectMode(false);
    setSelectedIds(new Set());
  }, [props.activeInstanceId, tenantId]);

  const searchQuery = useQuery({
    queryKey: sessionListQueryKey(
      tenantId,
      props.activeInstanceId,
      trimmedKeyword,
      page,
    ),
    queryFn: () =>
      loadSessionPage({
        fetchPage: (params) => sessionApi.list(params),
        instanceId: props.activeInstanceId as number,
        keyword: trimmedKeyword,
        page,
        pageSize,
      }),
    enabled: Boolean(props.open && props.activeInstanceId != null && tenantId),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  useEffect(() => {
    if (props.open && !wasOpenRef.current) {
      void searchQuery.refetch();
    }
    wasOpenRef.current = props.open;
  }, [props.open]);

  const items = searchQuery.data?.items || [];
  const total = Number(searchQuery.data?.total || 0);
  const totalPages = Math.max(1, Number(searchQuery.data?.totalPages || 1));
  const hasNext = page < totalPages;
  const pageNav = buildSessionPageNav(page, totalPages);
  const goToPage = (nextPage: number) => {
    const clamped = Math.min(
      totalPages,
      Math.max(PAGINATION.DEFAULT_PAGE, nextPage),
    );
    if (clamped === page) return;
    setPage(clamped);
    setEditingId(null);
  };

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  useEffect(() => {
    if (
      props.open &&
      searchQuery.isSuccess &&
      !searchQuery.isFetching &&
      page > totalPages
    ) {
      setPage(totalPages);
    }
  }, [
    page,
    props.open,
    searchQuery.isFetching,
    searchQuery.isSuccess,
    totalPages,
  ]);

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isFinite(parsed)) {
      setPageInput(String(page));
      return;
    }
    const next = Math.min(
      totalPages,
      Math.max(PAGINATION.DEFAULT_PAGE, parsed),
    );
    if (next !== page) goToPage(next);
    setPageInput(String(next));
  };

  useEffect(() => {
    if (
      props.open &&
      searchQuery.isSuccess &&
      !searchQuery.isFetching &&
      page > PAGINATION.DEFAULT_PAGE &&
      !items.length
    ) {
      setPage((previous) => Math.max(PAGINATION.DEFAULT_PAGE, previous - 1));
    }
  }, [
    items.length,
    page,
    props.open,
    searchQuery.isFetching,
    searchQuery.isSuccess,
  ]);

  const startRename = (session: any) => {
    setEditingId(Number(session.id));
    setEditingTitle(String(session?.title || ''));
  };

  const commitRename = async (session: any) => {
    if (saving) return;
    const nextTitle = editingTitle.trim();
    if (!nextTitle) return;
    if (nextTitle === String(session?.title || '').trim()) {
      setEditingId(null);
      return;
    }
    if (!props.onRenameSession) {
      setEditingId(null);
      return;
    }
    setSaving(true);
    try {
      const ok = await props.onRenameSession(Number(session.id), nextTitle);
      if (ok) setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  const openConfirmModal = (config: Parameters<typeof modal.confirm>[0]) => {
    props.onModalOpenChange?.(true);
    modal.confirm({
      ...config,
      afterClose: () => {
        props.onModalOpenChange?.(false);
        config.afterClose?.();
      },
    });
  };

  const confirmCloseSession = (session: any) => {
    const title = sessionListTitle(intl, session?.title);
    openConfirmModal({
      title: intl.formatMessage({ id: 'chat.closeSessionTitle' }),
      content: intl.formatMessage({ id: 'chat.closeSessionDesc' }, { title }),
      okText: intl.formatMessage({ id: 'chat.closeSessionTitle' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        if (!props.onCloseSessionPermanent) return;
        const ok = await props.onCloseSessionPermanent(session);
        if (ok && items.length <= 1 && page > PAGINATION.DEFAULT_PAGE) {
          setPage((previous) =>
            Math.max(PAGINATION.DEFAULT_PAGE, previous - 1),
          );
        }
      },
    });
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmBatchClose = () => {
    const ids = Array.from(selectedIds);
    if (!ids.length || !props.onBatchCloseSessions) return;
    openConfirmModal({
      title: intl.formatMessage({ id: 'chat.batchCloseTitle' }),
      content: intl.formatMessage(
        { id: 'chat.batchCloseDesc' },
        { count: ids.length },
      ),
      okText: intl.formatMessage({ id: 'chat.batchCloseConfirm' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        const ok = await props.onBatchCloseSessions?.(ids);
        if (!ok) return;
        const closedOnCurrentPage = items.filter((item: any) =>
          selectedIds.has(Number(item.id)),
        ).length;
        setSelectedIds(new Set());
        setSelectMode(false);
        if (
          items.length > 0 &&
          closedOnCurrentPage >= items.length &&
          page > PAGINATION.DEFAULT_PAGE
        ) {
          setPage((previous) =>
            Math.max(PAGINATION.DEFAULT_PAGE, previous - 1),
          );
        }
      },
    });
  };

  return (
    <div className="session-list-pop">
      <div className="session-list-search">
        <SearchOutlined />
        <Input
          variant="borderless"
          size="small"
          allowClear
          value={keyword}
          placeholder={intl.formatMessage({ id: 'chat.searchSessions' })}
          aria-label={intl.formatMessage({ id: 'chat.searchSessions' })}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(PAGINATION.DEFAULT_PAGE);
            setEditingId(null);
            setSelectedIds(new Set());
          }}
        />
      </div>
      <div className="session-list-head">
        <span className="session-list-label">
          {intl.formatMessage({ id: 'chat.recentSessions' })}
        </span>
        {selectMode ? (
          <div className="session-list-batch-actions">
            <button
              type="button"
              className="session-list-batch-btn danger"
              disabled={!selectedIds.size}
              onClick={confirmBatchClose}
            >
              {intl.formatMessage(
                { id: 'chat.batchClose' },
                { count: selectedIds.size },
              )}
            </button>
            <button
              type="button"
              className="session-list-batch-btn"
              onClick={() => {
                setSelectMode(false);
                setSelectedIds(new Set());
              }}
            >
              {intl.formatMessage({ id: 'common.cancel' })}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="session-list-batch-toggle"
            onClick={() => {
              setSelectMode(true);
              setSelectedIds(new Set());
              setEditingId(null);
            }}
          >
            <CheckSquareOutlined />
            {intl.formatMessage({ id: 'chat.batchOperation' })}
          </button>
        )}
      </div>
      <Spin
        spinning={Boolean(
          searchQuery.isFetching && searchQuery.data && props.open,
        )}
      >
        <div className="session-list-items">
          {searchQuery.isLoading && !searchQuery.data ? (
            <div className="loading-block">
              <Spin size="small" />
            </div>
          ) : searchQuery.isError ? (
            <div className="empty-block">
              {intl.formatMessage({ id: 'chat.sessionListLoadFailed' })}
            </div>
          ) : items.length ? (
            items.map((session: any) => {
              const instance = props.instances.find(
                (item) => item.id === session.agentInstanceId,
              );
              const active = session.id === props.activeSessionId;
              const editing = editingId === session.id;
              const selected = selectedIds.has(Number(session.id));
              if (editing) {
                return (
                  <div className="session-list-item editing" key={session.id}>
                    <span className="session-list-icon">
                      <MessageOutlined />
                    </span>
                    <Input
                      size="small"
                      autoFocus
                      maxLength={SESSION_TITLE_MAX_LENGTH}
                      value={editingTitle}
                      placeholder={intl.formatMessage({
                        id: 'chat.renameSessionPlaceholder',
                      })}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      onPressEnter={() => void commitRename(session)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.stopPropagation();
                          setEditingId(null);
                        }
                      }}
                    />
                    <span className="session-list-edit-actions">
                      <button
                        type="button"
                        className="session-list-action"
                        disabled={saving || !editingTitle.trim()}
                        title={intl.formatMessage({ id: 'common.save' })}
                        aria-label={intl.formatMessage({ id: 'common.save' })}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => void commitRename(session)}
                      >
                        <CheckOutlined />
                      </button>
                      <button
                        type="button"
                        className="session-list-action"
                        title={intl.formatMessage({ id: 'common.cancel' })}
                        aria-label={intl.formatMessage({ id: 'common.cancel' })}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => setEditingId(null)}
                      >
                        <CloseOutlined />
                      </button>
                    </span>
                  </div>
                );
              }
              if (selectMode) {
                return (
                  <div
                    key={session.id}
                    className={`session-list-item ${selected ? 'selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="session-list-item-main"
                      aria-pressed={selected}
                      onClick={() => toggleSelect(Number(session.id))}
                    >
                      <span
                        className={`session-list-check ${selected ? 'selected' : ''}`}
                      >
                        {selected ? <CheckOutlined /> : null}
                      </span>
                      <span className="session-list-icon">
                        <MessageOutlined />
                      </span>
                      <span className="session-list-copy">
                        <strong>
                          {sessionListTitle(intl, session?.title)}
                        </strong>
                        <small>{sessionInstanceLabel(session, instance)}</small>
                      </span>
                      <span className="session-list-time">
                        {formatSessionListTime(
                          session.updatedAt || session.createdAt,
                          intl.locale,
                        )}
                      </span>
                    </button>
                  </div>
                );
              }
              return (
                <div
                  key={session.id}
                  className={`session-list-item ${active ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className="session-list-item-main"
                    onClick={() => props.onSelectSession(session.id)}
                  >
                    <span className="session-list-icon">
                      <MessageOutlined />
                    </span>
                    <span className="session-list-copy">
                      <strong>{sessionListTitle(intl, session?.title)}</strong>
                      <small>{sessionInstanceLabel(session, instance)}</small>
                    </span>
                  </button>
                  <span className="session-list-item-side">
                    <span className="session-list-time">
                      {formatSessionListTime(
                        session.updatedAt || session.createdAt,
                        intl.locale,
                      )}
                    </span>
                    <span className="session-list-actions">
                      <button
                        type="button"
                        className="session-list-action"
                        title={intl.formatMessage({ id: 'chat.renameSession' })}
                        aria-label={intl.formatMessage({
                          id: 'chat.renameSession',
                        })}
                        onClick={() => startRename(session)}
                      >
                        <EditOutlined />
                      </button>
                      <button
                        type="button"
                        className="session-list-action danger"
                        title={intl.formatMessage({
                          id: 'chat.closeSessionTitle',
                        })}
                        aria-label={intl.formatMessage({
                          id: 'chat.closeSessionTitle',
                        })}
                        onClick={() => confirmCloseSession(session)}
                      >
                        <CloseCircleOutlined />
                      </button>
                    </span>
                  </span>
                </div>
              );
            })
          ) : (
            <div className="empty-block">
              {intl.formatMessage({
                id: trimmedKeyword
                  ? 'chat.noMatchedSessions'
                  : 'chat.noSessions',
              })}
            </div>
          )}
        </div>
      </Spin>
      {items.length || total > 0 ? (
        <div className="session-list-pager">
          <div className="session-list-page-nav">
            <button
              type="button"
              className="session-list-page-btn"
              disabled={
                page <= PAGINATION.DEFAULT_PAGE || searchQuery.isFetching
              }
              title={intl.formatMessage({ id: 'common.previousPage' })}
              aria-label={intl.formatMessage({ id: 'common.previousPage' })}
              onClick={() => goToPage(page - 1)}
            >
              <LeftOutlined />
            </button>
            {pageNav.map((item) =>
              item === 'ellipsis' ? (
                <span
                  className="session-list-page-ellipsis"
                  key="ellipsis"
                  aria-hidden="true"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`session-list-page-number ${item === page ? 'active' : ''}`}
                  disabled={searchQuery.isFetching && item !== page}
                  aria-current={item === page ? 'page' : undefined}
                  title={intl.formatMessage(
                    { id: 'chat.sessionPageNumber' },
                    { page: item },
                  )}
                  aria-label={intl.formatMessage(
                    { id: 'chat.sessionPageNumber' },
                    { page: item },
                  )}
                  onClick={() => goToPage(item)}
                >
                  {item}
                </button>
              ),
            )}
            <button
              type="button"
              className="session-list-page-btn"
              disabled={!hasNext || searchQuery.isFetching}
              title={intl.formatMessage({ id: 'common.nextPage' })}
              aria-label={intl.formatMessage({ id: 'common.nextPage' })}
              onClick={() => goToPage(page + 1)}
            >
              <RightOutlined />
            </button>
          </div>
          <div className="session-list-page-jump">
            <span>
              {intl.formatMessage({ id: 'chat.sessionPageJumpPrefix' })}
            </span>
            <input
              className="session-list-page-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={pageInput}
              disabled={searchQuery.isFetching}
              aria-label={intl.formatMessage({
                id: 'chat.sessionPageInputLabel',
              })}
              title={intl.formatMessage({ id: 'chat.sessionPageInputLabel' })}
              onChange={(event) =>
                setPageInput(event.target.value.replace(/[^\d]/g, ''))
              }
              onBlur={commitPageInput}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  setPageInput(String(page));
                  event.currentTarget.blur();
                }
              }}
            />
            <span>
              {intl.formatMessage(
                { id: 'chat.sessionPageJumpSuffix' },
                { total: totalPages },
              )}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
