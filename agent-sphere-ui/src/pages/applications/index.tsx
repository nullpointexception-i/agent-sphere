import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  LinkOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Card,
  Descriptions,
  Drawer,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { APPLICATION_STATUS } from '@/constants/application';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import {
  type ApplicationVO,
  applicationManageApi,
} from '@/services/agentSphere/application';
import { ApplicationFormModal } from './ApplicationFormModal';
import { MembersDrawer } from './MembersDrawer';
import {
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_TYPE_OPTIONS,
  APPLICATION_VISIBILITY_OPTIONS,
} from './model';
import { RunsDrawer } from './RunsDrawer';
import { SceneDrawer } from './SceneDrawer';

export default function ApplicationManagePage() {
  const intl = useIntl();
  const { message } = App.useApp();
  const [rows, setRows] = useState<ApplicationVO[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [appType, setAppType] = useState<string | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [visibility, setVisibility] = useState<string | undefined>();
  const [includeSystem, setIncludeSystem] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationVO | null>(null);
  const [detail, setDetail] = useState<ApplicationVO | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [sceneApp, setSceneApp] = useState<ApplicationVO | null>(null);
  const [memberApp, setMemberApp] = useState<ApplicationVO | null>(null);
  const [runApp, setRunApp] = useState<ApplicationVO | null>(null);
  const canCreate = useCan(PERM.applicationCreate);
  const canUpdate = useCan(PERM.applicationUpdate);
  const canDelete = useCan(PERM.applicationDelete);
  const canScene = useCan(PERM.applicationSceneRead);
  const canMember = useCan(PERM.applicationMemberManage);
  const t = (id: string) => intl.formatMessage({ id });
  const displayName = (app: ApplicationVO) =>
    app.name ?? (app.nameKey ? t(app.nameKey) : app.appKey);

  const load = () => {
    setLoading(true);
    applicationManageApi
      .page({
        keyword: keyword || undefined,
        appType,
        status,
        visibility,
        includeSystem,
        page,
        pageSize,
      })
      .then((result) => {
        setRows(result.records ?? []);
        setTotal(result.total ?? 0);
      })
      .catch(() => message.error(t('applications.loadFailed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [keyword, appType, status, visibility, includeSystem, page, pageSize]);

  const openDetail = async (app: ApplicationVO) => {
    try {
      setDetail(await applicationManageApi.detail(app.id));
      setDetailOpen(true);
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  const changeStatus = async (app: ApplicationVO) => {
    const next =
      app.status === APPLICATION_STATUS.ACTIVE
        ? APPLICATION_STATUS.DISABLED
        : APPLICATION_STATUS.ACTIVE;
    try {
      await applicationManageApi.changeStatus(app.id, next);
      message.success(t('applications.saved'));
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  const remove = async (app: ApplicationVO) => {
    try {
      await applicationManageApi.remove(app.id);
      message.success(t('applications.saved'));
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  const openApp = (app: ApplicationVO) => {
    window.open(`/workspace?tab=apps&appId=${app.id}`, '_blank');
  };

  return (
    <PageContainer
      title={t('applications.title')}
      subTitle={t('applications.subtitle')}
    >
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap>
          <Input.Search
            allowClear
            value={keyword}
            onChange={(event) => {
              setKeyword(event.target.value);
              setPage(1);
            }}
            placeholder={t('applications.searchPlaceholder')}
            style={{ width: 300 }}
          />
          <Select
            allowClear
            value={appType}
            placeholder={t('applications.filter.type')}
            options={APPLICATION_TYPE_OPTIONS.map((item) => ({
              value: item.value,
              label: t(item.labelKey),
            }))}
            onChange={(value?: string) => {
              setAppType(value);
              setPage(1);
            }}
            style={{ width: 150 }}
          />
          <Select
            allowClear
            value={status}
            placeholder={t('applications.filter.status')}
            options={APPLICATION_STATUS_OPTIONS.map((item) => ({
              value: item.value,
              label: t(item.labelKey),
            }))}
            onChange={(value?: string) => {
              setStatus(value);
              setPage(1);
            }}
            style={{ width: 130 }}
          />
          <Select
            allowClear
            value={visibility}
            placeholder={t('applications.filter.visibility')}
            options={APPLICATION_VISIBILITY_OPTIONS.map((item) => ({
              value: item.value,
              label: t(item.labelKey),
            }))}
            onChange={(value?: string) => {
              setVisibility(value);
              setPage(1);
            }}
            style={{ width: 150 }}
          />
          <Space size={4}>
            <Switch
              checked={includeSystem}
              onChange={(checked) => {
                setIncludeSystem(checked);
                setPage(1);
              }}
            />
            <span>{t('applications.filter.includeSystem')}</span>
          </Space>
          <Button icon={<ReloadOutlined />} onClick={load}>
            {t('applications.refresh')}
          </Button>
          {canCreate ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              {t('applications.create')}
            </Button>
          ) : null}
        </Space>
      </Card>

      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={rows}
        locale={{ emptyText: t('applications.empty') }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
          },
        }}
        columns={[
          {
            title: t('applications.field.name'),
            dataIndex: 'name',
            render: (_value: string | undefined, row) => (
              <Space orientation="vertical" size={0}>
                <Space size={6}>
                  <span>{displayName(row)}</span>
                  {row.appType === 'SYSTEM' ? (
                    <Tag color="blue">{t('applications.type.system')}</Tag>
                  ) : null}
                </Space>
                <span style={{ color: '#8c8c8c', fontSize: 12 }}>
                  {row.appKey}
                </span>
              </Space>
            ),
          },
          {
            title: t('applications.field.type'),
            dataIndex: 'appType',
            width: 110,
            render: (value: string) => (
              <Tag>{t(`applications.type.${String(value).toLowerCase()}`)}</Tag>
            ),
          },
          {
            title: t('applications.field.visibility'),
            dataIndex: 'visibility',
            width: 130,
            render: (value: string) => (
              <Tag>
                {t(`applications.visibility.${String(value).toLowerCase()}`)}
              </Tag>
            ),
          },
          {
            title: t('applications.field.owner'),
            dataIndex: 'ownerName',
            width: 130,
            render: (value: string | undefined, row) =>
              value ?? (row.ownerUserId ? `#${row.ownerUserId}` : '-'),
          },
          {
            title: t('applications.field.sceneCount'),
            dataIndex: 'sceneCount',
            width: 90,
          },
          {
            title: t('applications.field.memberCount'),
            dataIndex: 'memberCount',
            width: 90,
          },
          {
            title: t('applications.field.status'),
            dataIndex: 'status',
            width: 100,
            render: (value: string) => (
              <Tag
                color={
                  value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'
                }
              >
                {value === APPLICATION_STATUS.ACTIVE
                  ? t('applications.status.active')
                  : t('applications.status.disabled')}
              </Tag>
            ),
          },
          {
            title: '',
            width: 340,
            render: (_, app) => (
              <Space size={0} wrap>
                <Button
                  type="link"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => void openDetail(app)}
                >
                  {t('applications.detail')}
                </Button>
                <Button
                  type="link"
                  size="small"
                  icon={<LinkOutlined />}
                  onClick={() => openApp(app)}
                >
                  {t('applications.open')}
                </Button>
                {canScene ? (
                  <Button
                    type="link"
                    size="small"
                    icon={<ThunderboltOutlined />}
                    onClick={() => setSceneApp(app)}
                  >
                    {t('applications.scenes')}
                  </Button>
                ) : null}
                {canMember && app.appType !== 'SYSTEM' ? (
                  <Button
                    type="link"
                    size="small"
                    icon={<TeamOutlined />}
                    onClick={() => setMemberApp(app)}
                  >
                    {t('applications.members')}
                  </Button>
                ) : null}
                <Button
                  type="link"
                  size="small"
                  icon={<PlayCircleOutlined />}
                  onClick={() => setRunApp(app)}
                >
                  {t('applications.runs')}
                </Button>
                {canUpdate && app.appType !== 'SYSTEM' ? (
                  <>
                    <Button
                      type="link"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditing(app);
                        setFormOpen(true);
                      }}
                    >
                      {t('applications.edit')}
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => void changeStatus(app)}
                    >
                      {app.status === APPLICATION_STATUS.ACTIVE
                        ? t('applications.disable')
                        : t('applications.enable')}
                    </Button>
                  </>
                ) : null}
                {canDelete && app.appType !== 'SYSTEM' ? (
                  <Popconfirm
                    title={t('applications.deleteConfirm')}
                    onConfirm={() => void remove(app)}
                  >
                    <Button
                      type="link"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                    >
                      {t('applications.delete')}
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]}
      />

      <ApplicationFormModal
        open={formOpen}
        app={editing}
        onClose={() => setFormOpen(false)}
        onSaved={load}
      />
      <SceneDrawer
        open={Boolean(sceneApp)}
        app={sceneApp}
        onClose={() => setSceneApp(null)}
      />
      <MembersDrawer
        open={Boolean(memberApp)}
        app={memberApp}
        onClose={() => setMemberApp(null)}
      />
      <RunsDrawer
        open={Boolean(runApp)}
        app={runApp}
        onClose={() => setRunApp(null)}
      />

      <Drawer
        open={detailOpen}
        title={t('applications.detail')}
        size={640}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail ? (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('applications.field.appKey')}>
              {detail.appKey}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.name')}>
              {displayName(detail)}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.type')}>
              {t(`applications.type.${String(detail.appType).toLowerCase()}`)}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.entryUrl')}>
              {detail.entryUrl ?? '-'}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.activeRule')}>
              {detail.activeRule ?? '-'}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.visibility')}>
              {t(
                `applications.visibility.${String(detail.visibility).toLowerCase()}`,
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.owner')}>
              {detail.ownerName ?? detail.ownerUserId ?? '-'}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.sceneCount')}>
              {detail.sceneCount ?? 0}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.memberCount')}>
              {detail.memberCount ?? 0}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.remark')}>
              {detail.remark ?? '-'}
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.config')}>
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {detail.config ?? '-'}
              </pre>
            </Descriptions.Item>
            <Descriptions.Item label={t('applications.field.updatedAt')}>
              {detail.updatedAt ?? detail.createdAt ?? '-'}
            </Descriptions.Item>
          </Descriptions>
        ) : null}
      </Drawer>
    </PageContainer>
  );
}
