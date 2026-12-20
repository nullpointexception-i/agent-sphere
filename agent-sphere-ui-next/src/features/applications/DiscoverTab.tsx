import { useQuery } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { Input, Spin } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import { APPLICATION_TYPE } from '@/constants/status';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationsErrorState } from './ErrorState';
import { applicationTypeLabelKey, entryModeLabelKey } from './model';
import type { ApplicationVO } from './types';
import './apps.css';

export function DiscoverTab() {
  const intl = useIntl();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');

  const appsQuery = useQuery({
    queryKey: ['apps-discover', page, keyword],
    queryFn: () =>
      applicationApi.listApps({
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      }),
  });
  const apps = (appsQuery.data?.records ?? []) as ApplicationVO[];

  const search = (value: string) => {
    setSearchText(value);
    setKeyword(value.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  };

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
        <div className="app-grid">
          {apps.map((app) => (
            <button
              type="button"
              className="app-card"
              key={app.id}
              onClick={() => history.push(ROUTES.APP_DETAIL(app.appKey))}
            >
              <div className="app-card-icon">
                {app.icon || (app.name || app.appKey || 'A').slice(0, 1)}
              </div>
              <div className="app-card-main">
                <div className="app-card-head">
                  <strong>{app.name || app.nameKey || app.appKey}</strong>
                  <TagPill
                    tone={
                      app.appType === APPLICATION_TYPE.SYSTEM
                        ? 'purple'
                        : 'blue'
                    }
                  >
                    {intl.formatMessage({
                      id: applicationTypeLabelKey(app.appType),
                    })}
                  </TagPill>
                </div>
                <p>{app.description || app.descriptionKey || '-'}</p>
                <span className="faint cell-sub">
                  {app.appKey} /{' '}
                  {intl.formatMessage({ id: entryModeLabelKey(app.entryMode) })}
                </span>
              </div>
            </button>
          ))}
        </div>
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
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.available' })}</span>
        <Input.Search
          size="small"
          allowClear
          style={{ width: 220 }}
          value={searchText}
          placeholder={intl.formatMessage({ id: 'common.search' })}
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
