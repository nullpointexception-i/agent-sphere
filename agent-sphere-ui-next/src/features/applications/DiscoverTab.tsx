import { ArrowRightOutlined, ExportOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { Input, Spin } from 'antd';
import { useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import { APPLICATION_TYPE, SYSTEM_PROJECTS_APP_KEY } from '@/constants/status';
import { openWorkspacePopout } from '@/features/workspace/workspacePopout';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { AppIcon } from './components/AppIcon';
import { ApplicationsErrorState } from './ErrorState';
import { applicationCardMetaLabelKeys, applicationTypeLabelKey } from './model';
import { applicationQueryKeys } from './queryKeys';
import type { ApplicationVO } from './types';
import './apps.css';

function DiscoverAppCard({
  app,
  onOpen,
  onPopOut,
}: {
  app: ApplicationVO;
  onOpen: () => void;
  onPopOut: () => void;
}) {
  const intl = useIntl();
  const name = app.name || app.nameKey || app.appKey;
  const isSystem = app.appType === APPLICATION_TYPE.SYSTEM;
  const isExternal = app.appType === APPLICATION_TYPE.EXTERNAL;
  const meta = applicationCardMetaLabelKeys(app)
    .map((key) => intl.formatMessage({ id: key }))
    .join(' · ');
  const cta = isExternal
    ? intl.formatMessage({ id: 'apps.external.open' })
    : app.appKey === SYSTEM_PROJECTS_APP_KEY
      ? intl.formatMessage({ id: 'apps.openProjectWorkspace' })
      : intl.formatMessage({ id: 'apps.openApp' });
  return (
    <div className="app-card app-card-vertical" key={app.id} onClick={onOpen}>
      <div className="app-card-top">
        <div className="app-card-title-row">
          <AppIcon icon={app.icon} name={name} className="app-card-icon" />
          <strong className="app-card-title">{name}</strong>
        </div>
        <div className="inline-actions">
          <TagPill tone={isSystem ? 'purple' : isExternal ? 'blue' : 'teal'}>
            {intl.formatMessage({ id: applicationTypeLabelKey(app.appType) })}
          </TagPill>
          <ResourceScopeBadge scope={app.ownerScope} />
        </div>
      </div>
      <p className="app-card-desc">
        {app.description || app.descriptionKey || '-'}
      </p>
      <div className="app-card-foot">
        <span className="app-card-meta">{meta}</span>
        <span className="app-card-foot-actions">
          <button
            type="button"
            className="app-card-popout"
            title={intl.formatMessage({ id: 'apps.workspace.openInNewWindow' })}
            aria-label={intl.formatMessage({
              id: 'apps.workspace.openInNewWindow',
            })}
            onClick={(event) => {
              event.stopPropagation();
              onPopOut();
            }}
          >
            <ExportOutlined />
          </button>
          <span className="app-card-cta">
            {cta}
            <ArrowRightOutlined />
          </span>
        </span>
      </div>
    </div>
  );
}

export function DiscoverTab() {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');

  const appsQuery = useQuery({
    queryKey: applicationQueryKeys.discover(tenantId, page, keyword),
    queryFn: () =>
      applicationApi.listApps({
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      }),
  });
  const apps = (appsQuery.data?.records ?? []) as ApplicationVO[];
  const builtInApps = apps.filter(
    (app) => app.appType !== APPLICATION_TYPE.EXTERNAL,
  );
  const externalApps = apps.filter(
    (app) => app.appType === APPLICATION_TYPE.EXTERNAL,
  );

  const search = (value: string) => {
    setSearchText(value);
    setKeyword(value.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  const openApp = (app: ApplicationVO) => {
    history.push(ROUTES.APP_DETAIL(app.appKey));
  };

  const popOutApp = (app: ApplicationVO) => {
    const title = app.name || app.nameKey || app.appKey;
    const opened = openWorkspacePopout({
      kind: 'application',
      title,
      payload: {
        appKey: app.appKey,
        appId: app.id,
      },
    });
    if (!opened) openApp(app);
  };

  const renderSection = (
    labelId: string,
    emptyId: string,
    rows: ApplicationVO[],
  ) => (
    <section className="apps-section">
      <div className="apps-section-head">
        <span className="apps-section-title">
          {intl.formatMessage({ id: labelId })}
        </span>
        <span className="apps-section-count">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <div className="apps-section-empty">
          {intl.formatMessage({ id: emptyId })}
        </div>
      ) : (
        <div className="app-grid">
          {rows.map((app) => (
            <DiscoverAppCard
              key={app.id}
              app={app}
              onOpen={() => openApp(app)}
              onPopOut={() => popOutApp(app)}
            />
          ))}
        </div>
      )}
    </section>
  );

  const renderApps = () => {
    if (appsQuery.isLoading) {
      return (
        <div className="loading-block">
          <Spin />
        </div>
      );
    }
    if (appsQuery.isError) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            appsQuery.error,
            intl.formatMessage({ id: 'apps.loadFailed' }),
          )}
          onRetry={() => void appsQuery.refetch()}
        />
      );
    }
    if (!apps.length) {
      return (
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.empty' })}
        </div>
      );
    }
    return (
      <>
        {renderSection('apps.builtIn', 'apps.builtInEmpty', builtInApps)}
        {renderSection('apps.externalApps', 'apps.externalEmpty', externalApps)}
        <BackendPagination
          page={page}
          pageSize={PAGINATION.COMPACT_PAGE_SIZE}
          total={appsQuery.data?.total ?? 0}
          onChange={(next) => setPage(next)}
        />
      </>
    );
  };

  return (
    <>
      <div className="apps-discover-toolbar">
        <Input.Search
          allowClear
          style={{ width: 280 }}
          value={searchText}
          placeholder={intl.formatMessage({ id: 'apps.searchPlaceholder' })}
          onChange={(event) => {
            const value = event.target.value;
            setSearchText(value);
            if (!value) search('');
          }}
          onSearch={search}
        />
      </div>
      {renderApps()}
    </>
  );
}
