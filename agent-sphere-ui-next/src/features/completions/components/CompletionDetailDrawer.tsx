import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Drawer, Spin, Tabs } from 'antd';
import { useEffect, useState } from 'react';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/features/tenant-admin/tenantAdmin.models';
import {
  type CompletionsCallVO,
  type CompletionsPromptVO,
  type CompletionsVO,
  completionApi,
} from '@/services/agentSphere/completions';
import {
  prettyJson,
  promptVersionLabel,
  routeLabelFor,
} from '../completionsModel';
import {
  COMPLETIONS_CALLS_PAGE_SIZE,
  COMPLETIONS_QUERY_KEYS,
  COMPLETIONS_STATUS,
} from '../constants';
import { CompletionCallsTab } from './CompletionCallsTab';
import { PromptVersionsTab } from './PromptVersionsTab';

interface CompletionDetailDrawerProps {
  open: boolean;
  completionId: number | null;
  tenantId?: number;
  routes: any[];
  readOnly?: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function CompletionDetailDrawer({
  open,
  completionId,
  tenantId,
  routes,
  readOnly = false,
  onClose,
  onChanged,
}: CompletionDetailDrawerProps) {
  const intl = useIntl();
  const { permissions } = useAuth();
  const queryClient = useQueryClient();
  const [callsPage, setCallsPage] = useState(1);
  const canUpdate =
    !readOnly &&
    hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_UPDATE);

  useEffect(() => {
    setCallsPage(1);
  }, [completionId, open]);

  const detailQuery = useQuery({
    queryKey: COMPLETIONS_QUERY_KEYS.detail(tenantId, completionId),
    queryFn: () => completionApi.detail(completionId as number),
    enabled: open && completionId != null,
  });
  const promptsQuery = useQuery({
    queryKey: COMPLETIONS_QUERY_KEYS.prompts(tenantId, completionId),
    queryFn: () => completionApi.listPrompts(completionId as number),
    enabled: open && completionId != null,
  });
  const callsQuery = useQuery({
    queryKey: COMPLETIONS_QUERY_KEYS.calls(
      tenantId,
      completionId,
      callsPage,
      COMPLETIONS_CALLS_PAGE_SIZE,
    ),
    queryFn: () =>
      completionApi.listCalls(completionId as number, {
        page: callsPage,
        size: COMPLETIONS_CALLS_PAGE_SIZE,
      }),
    enabled: open && completionId != null,
  });

  const detail = detailQuery.data as CompletionsVO | undefined;
  const prompts = (promptsQuery.data || []) as CompletionsPromptVO[];
  const calls = (callsQuery.data?.records || []) as CompletionsCallVO[];

  const refreshDetail = () => {
    void queryClient.invalidateQueries({
      queryKey: COMPLETIONS_QUERY_KEYS.detail(tenantId, completionId),
    });
    void queryClient.invalidateQueries({
      queryKey: COMPLETIONS_QUERY_KEYS.prompts(tenantId, completionId),
    });
    onChanged();
  };

  const detailRows = [
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.id' }),
      value: detail?.id ?? '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.name' }),
      value: detail?.name || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.description' }),
      value: detail?.description || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.tenant' }),
      value: detail?.tenantName || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.createdBy' }),
      value: detail?.createdBy || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.modelRoute' }),
      value:
        routeLabelFor(detail?.modelRouteId, routes) ||
        intl.formatMessage({ id: 'tenantAdmin.completions.unboundRoute' }),
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.activePrompt' }),
      value: promptVersionLabel(
        detail?.activePromptVersion ??
          prompts.find((item) => item.id === detail?.activePromptId)?.version,
      ),
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.status' }),
      value:
        detail?.status === COMPLETIONS_STATUS.ACTIVE
          ? intl.formatMessage({ id: 'tenantAdmin.completions.activeStatus' })
          : detail?.status || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.businessType' }),
      value: detail?.businessType || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.remark' }),
      value: detail?.remark || '-',
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.createdAt' }),
      value: formatDateTime(detail?.createdAt),
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.updatedAt' }),
      value: formatDateTime(detail?.updatedAt),
    },
  ];

  const jsonRows = [
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.inputSchema' }),
      value: prettyJson(detail?.inputSchema),
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.outputSchema' }),
      value: prettyJson(detail?.outputSchema),
    },
    {
      label: intl.formatMessage({ id: 'tenantAdmin.completions.config' }),
      value: prettyJson(detail?.config),
    },
  ];

  return (
    <Drawer
      open={open}
      title={
        detail?.name ||
        intl.formatMessage({ id: 'tenantAdmin.completions.detailTitle' })
      }
      onClose={onClose}
      size={980}
      destroyOnHidden
    >
      {detailQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : (
        <Tabs
          items={[
            {
              key: 'info',
              label: intl.formatMessage({
                id: 'tenantAdmin.completions.tabInfo',
              }),
              children: (
                <>
                  <div className="completions-detail-grid">
                    {detailRows.map((row) => (
                      <div className="completions-detail-row" key={row.label}>
                        <span>{row.label}</span>
                        <strong>{row.value}</strong>
                      </div>
                    ))}
                  </div>
                  {jsonRows.map((row) => (
                    <div className="completions-detail-row" key={row.label}>
                      <span>{row.label}</span>
                      <pre>{row.value || '-'}</pre>
                    </div>
                  ))}
                </>
              ),
            },
            {
              key: 'prompts',
              label: intl.formatMessage({
                id: 'tenantAdmin.completions.prompts',
              }),
              children: (
                <PromptVersionsTab
                  completion={detail || null}
                  prompts={prompts}
                  loading={promptsQuery.isLoading}
                  canUpdate={canUpdate}
                  onRefresh={refreshDetail}
                />
              ),
            },
            {
              key: 'calls',
              label: intl.formatMessage({
                id: 'tenantAdmin.completions.calls',
              }),
              children: (
                <CompletionCallsTab
                  calls={calls}
                  total={callsQuery.data?.total || 0}
                  page={callsPage}
                  loading={callsQuery.isLoading}
                  onPageChange={setCallsPage}
                />
              ),
            },
          ]}
        />
      )}
    </Drawer>
  );
}
