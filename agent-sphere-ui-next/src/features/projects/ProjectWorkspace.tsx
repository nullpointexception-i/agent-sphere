import {
  ArrowLeftOutlined,
  BarChartOutlined,
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  FileAddOutlined,
  PlusOutlined,
  RobotOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Input,
  Popconfirm,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
} from 'antd';
import dayjs from 'dayjs';
import { type UIEvent, useCallback, useEffect, useRef, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { TagPill } from '@/components/ui/TagPill';
import {
  PROJECT_MEMBER_ROLE_LABEL_KEYS,
  PROJECT_STATUS,
  PROJECT_STATUS_LABEL_KEYS,
  PROJECT_TAB,
  PROJECT_WORKSPACE_LIMITS,
  type ProjectTab,
  REQUIREMENT_STATUS_LABEL_KEYS,
  REQUIREMENT_STATUS_LIST,
} from '@/constants/project';
import { workspaceApi } from '@/services/agentSphere/im';
import {
  type ProjectMemberVO,
  type ProjectVO,
  projectApi,
  type RequirementVO,
} from '@/services/agentSphere/project';
import { requirementStatusLabel } from './labels';
import { formatProjectPeriod, isRequirementOverdue } from './model';
import { ProjectAssistantDrawer } from './ProjectAssistantDrawer';
import { ProjectFormModal } from './ProjectFormModal';
import { ProjectMembersModal } from './ProjectMembersModal';
import { RequirementDetailDrawer } from './RequirementDetailDrawer';
import {
  RequirementFormModal,
  type RequirementFormPayload,
} from './RequirementFormModal';
import { RequirementGantt } from './RequirementGantt';
import { RichTextContent } from './RichText';
import './projects.css';

interface RequirementLane {
  rows: RequirementVO[];
  total: number;
  page: number;
  loading: boolean;
}

interface ContactLite {
  id: number;
  username?: string;
  displayName?: string;
}

export function ProjectWorkspace({
  initialProjectId,
  initialRequirementId,
  onBack,
}: {
  initialProjectId?: number;
  initialRequirementId?: number;
  onBack?: () => void;
}) {
  const intl = useIntl();
  const t = useCallback((id: string) => intl.formatMessage({ id }), [intl]);
  const { message } = AntApp.useApp();

  const [activeTab, setActiveTab] = useState<ProjectTab>(PROJECT_TAB.PROJECTS);
  const [projects, setProjects] = useState<ProjectVO[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectVO[]>([]);
  const [projectPage, setProjectPage] = useState(1);
  const [projectKeyword, setProjectKeyword] = useState('');
  const [projectSearchText, setProjectSearchText] = useState('');
  const [projectTotal, setProjectTotal] = useState(0);
  const [loadingProjects, setLoadingProjects] = useState(true);

  const [requirementLanes, setRequirementLanes] = useState<
    Record<string, RequirementLane>
  >({});
  const [requirementLanesLoading, setRequirementLanesLoading] = useState(false);
  const [requirementProjectFilter, setRequirementProjectFilter] =
    useState<number>();
  const [requirementTotal, setRequirementTotal] = useState<number | null>(null);

  const [contacts, setContacts] = useState<ContactLite[]>([]);
  const [formMembers, setFormMembers] = useState<ProjectMemberVO[]>([]);

  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectVO | null>(null);
  const [projectSaving, setProjectSaving] = useState(false);

  const [requirementFormOpen, setRequirementFormOpen] = useState(false);
  const [editingRequirement, setEditingRequirement] =
    useState<RequirementVO | null>(null);
  const [requirementDefaultProjectId, setRequirementDefaultProjectId] =
    useState<number>();
  const [requirementSaving, setRequirementSaving] = useState(false);
  const [detailRequirement, setDetailRequirement] =
    useState<RequirementVO | null>(null);
  const [detailMembers, setDetailMembers] = useState<ProjectMemberVO[]>([]);

  const [detailProject, setDetailProject] = useState<ProjectVO | null>(null);
  const [projectDetailMembers, setProjectDetailMembers] = useState<
    ProjectMemberVO[]
  >([]);
  const [projectDetailRequirements, setProjectDetailRequirements] = useState<
    RequirementVO[]
  >([]);
  const [projectDetailLoading, setProjectDetailLoading] = useState(false);

  const [ganttOpen, setGanttOpen] = useState(false);
  const [ganttProject, setGanttProject] = useState<ProjectVO | null>(null);
  const [ganttRequirements, setGanttRequirements] = useState<RequirementVO[]>(
    [],
  );
  const [ganttLoading, setGanttLoading] = useState(false);

  const [membersProject, setMembersProject] = useState<ProjectVO | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantTab, setAssistantTab] = useState<string>('chat');
  const [assistantProject, setAssistantProject] = useState<ProjectVO | null>(
    null,
  );
  const [dragRequirementId, setDragRequirementId] = useState<number | null>(
    null,
  );

  const loadProjects = useCallback(
    async (page: number, keyword: string) => {
      setLoadingProjects(true);
      try {
        const result = await projectApi.page({
          page,
          pageSize: PROJECT_WORKSPACE_LIMITS.PROJECT_PAGE_SIZE,
          keyword: keyword || undefined,
        });
        setProjects(result.records || []);
        setProjectTotal(result.total || 0);
        setProjectPage(page);
      } catch {
        message.error(t('projects.loadFailed'));
      } finally {
        setLoadingProjects(false);
      }
    },
    [message, t],
  );

  const loadProjectOptions = useCallback(() => {
    projectApi
      .page({ page: 1, pageSize: PROJECT_WORKSPACE_LIMITS.OPTION_PAGE_SIZE })
      .then((result) => setProjectOptions(result.records || []))
      .catch(() => setProjectOptions([]));
  }, []);

  const loadRequirementLanes = useCallback(async (projectId?: number) => {
    setRequirementLanesLoading(true);
    try {
      const entries = await Promise.all(
        REQUIREMENT_STATUS_LIST.map((status) =>
          projectApi
            .requirementPage({
              projectId: projectId || undefined,
              status,
              page: 1,
              pageSize: PROJECT_WORKSPACE_LIMITS.LANE_PAGE_SIZE,
            })
            .then(
              (result) =>
                [
                  status,
                  {
                    rows: result.records || [],
                    total: result.total || 0,
                    page: 1,
                    loading: false,
                  },
                ] as const,
            ),
        ),
      );
      setRequirementLanes(Object.fromEntries(entries));
    } catch {
      setRequirementLanes({});
    } finally {
      setRequirementLanesLoading(false);
    }
  }, []);

  const loadMoreLane = useCallback(
    (status: string) => {
      const lane = requirementLanes[status];
      if (!lane || lane.loading || lane.rows.length >= lane.total) return;
      const nextPage = lane.page + 1;
      setRequirementLanes((previous) => ({
        ...previous,
        [status]: { ...previous[status], loading: true },
      }));
      projectApi
        .requirementPage({
          projectId: requirementProjectFilter || undefined,
          status,
          page: nextPage,
          pageSize: PROJECT_WORKSPACE_LIMITS.LANE_PAGE_SIZE,
        })
        .then((result) => {
          setRequirementLanes((previous) => {
            const current = previous[status] || {
              rows: [],
              total: 0,
              page: 0,
              loading: false,
            };
            return {
              ...previous,
              [status]: {
                rows: [...current.rows, ...(result.records || [])],
                total: result.total || current.total,
                page: nextPage,
                loading: false,
              },
            };
          });
        })
        .catch(() =>
          setRequirementLanes((previous) => ({
            ...previous,
            [status]: { ...previous[status], loading: false },
          })),
        );
    },
    [requirementLanes, requirementProjectFilter],
  );

  const loadRequirementTotal = useCallback(async () => {
    try {
      const result = await projectApi.requirementPage({
        page: 1,
        pageSize: 1,
      });
      setRequirementTotal(result.total || 0);
    } catch {
      setRequirementTotal((current) => current ?? 0);
    }
  }, []);

  useEffect(() => {
    void loadProjects(1, '');
    loadProjectOptions();
    void loadRequirementTotal();
    workspaceApi
      .contacts({
        page: 1,
        size: PROJECT_WORKSPACE_LIMITS.CONTACT_PAGE_SIZE,
      })
      .then((page) => setContacts(page?.records || []))
      .catch(() => setContacts([]));
  }, [loadProjects, loadProjectOptions, loadRequirementTotal]);

  const userLabel = useCallback(
    (userId?: number, displayName?: string) => {
      if (displayName) return displayName;
      if (!userId) return t('projects.unassigned');
      const contact = contacts.find((row) => row.id === userId);
      return contact?.displayName || contact?.username || `#${userId}`;
    },
    [contacts, t],
  );

  const refreshMembers = useCallback(async (projectId?: number) => {
    if (!projectId) {
      setFormMembers([]);
      return;
    }
    try {
      setFormMembers((await projectApi.members(projectId)) || []);
    } catch {
      setFormMembers([]);
    }
  }, []);

  const handleRequirementProjectChange = useCallback(
    (projectId?: number) => {
      void refreshMembers(projectId);
    },
    [refreshMembers],
  );

  const openCreateProject = () => {
    setEditingProject(null);
    setProjectFormOpen(true);
  };

  const openEditProject = (project: ProjectVO) => {
    setEditingProject(project);
    setProjectFormOpen(true);
  };

  const saveProject = async (payload: {
    name: string;
    description?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    setProjectSaving(true);
    try {
      if (editingProject) {
        await projectApi.update(editingProject.id, payload);
        message.success(t('projects.projectUpdated'));
      } else {
        await projectApi.create(payload);
        message.success(t('projects.created'));
      }
      setProjectFormOpen(false);
      setEditingProject(null);
      await loadProjects(editingProject ? projectPage : 1, projectKeyword);
      loadProjectOptions();
    } catch {
      message.error(
        t(editingProject ? 'projects.updateFailed' : 'projects.createFailed'),
      );
    } finally {
      setProjectSaving(false);
    }
  };

  const deleteProject = async (project: ProjectVO) => {
    try {
      await projectApi.remove(project.id);
      message.success(t('projects.projectDeleted'));
      if (requirementProjectFilter === project.id) {
        setRequirementProjectFilter(undefined);
        void loadRequirementLanes(undefined);
      }
      await loadProjects(projectPage, projectKeyword);
      loadProjectOptions();
      void loadRequirementTotal();
    } catch {
      message.error(t('projects.deleteFailed'));
    }
  };

  const archiveProject = async (project: ProjectVO) => {
    try {
      await projectApi.archive(project.id);
      message.success(t('projects.projectUpdated'));
      setDetailProject((current) =>
        current?.id === project.id
          ? { ...current, status: PROJECT_STATUS.ARCHIVED }
          : current,
      );
      await loadProjects(projectPage, projectKeyword);
    } catch {
      message.error(t('projects.updateFailed'));
    }
  };

  const openProjectDetail = (project: ProjectVO) => {
    setDetailProject(project);
    setProjectDetailLoading(true);
    Promise.all([
      projectApi.detail(project.id).catch(() => project),
      projectApi.members(project.id).catch(() => []),
      projectApi
        .requirements(project.id, {
          page: 1,
          pageSize: PROJECT_WORKSPACE_LIMITS.DETAIL_PAGE_SIZE,
        })
        .then((result) => result.records || [])
        .catch(() => []),
    ])
      .then(([freshProject, members, requirements]) => {
        setDetailProject(freshProject || project);
        setProjectDetailMembers(members);
        setProjectDetailRequirements(requirements);
      })
      .finally(() => setProjectDetailLoading(false));
  };

  const openProjectGantt = (project: ProjectVO) => {
    setGanttProject(project);
    setGanttOpen(true);
    setGanttLoading(true);
    projectApi
      .requirements(project.id, {
        page: 1,
        pageSize: PROJECT_WORKSPACE_LIMITS.GANTT_PAGE_SIZE,
      })
      .then((result) => setGanttRequirements(result.records || []))
      .catch(() => setGanttRequirements([]))
      .finally(() => setGanttLoading(false));
  };

  const openCreateRequirement = (project?: ProjectVO | null) => {
    const target =
      project ||
      projectOptions.find((item) => item.id === requirementProjectFilter) ||
      null;
    setEditingRequirement(null);
    setRequirementDefaultProjectId(target?.id);
    void refreshMembers(target?.id);
    setRequirementFormOpen(true);
  };

  const openEditRequirement = (requirement: RequirementVO) => {
    setEditingRequirement(requirement);
    setRequirementDefaultProjectId(requirement.projectId);
    void refreshMembers(requirement.projectId);
    setRequirementFormOpen(true);
  };

  const submitRequirement = async (
    payload: RequirementFormPayload,
    projectId?: number,
  ) => {
    setRequirementSaving(true);
    try {
      if (editingRequirement) {
        await projectApi.updateRequirement(editingRequirement.id, {
          title: payload.title,
          description: payload.description,
          priority: payload.priority,
          assigneeUserId: payload.assigneeUserId,
          startDate: payload.startDate,
          dueDate: payload.dueDate,
        });
        if (payload.status && payload.status !== editingRequirement.status) {
          await projectApi.changeRequirementStatus(
            editingRequirement.id,
            payload.status,
          );
        }
        setDetailRequirement((current) =>
          current?.id === editingRequirement.id
            ? {
                ...current,
                title: payload.title,
                description: payload.description,
                priority: payload.priority,
                assigneeUserId: payload.assigneeUserId,
                startDate: payload.startDate,
                dueDate: payload.dueDate,
              }
            : current,
        );
        message.success(t('projects.requirementUpdated'));
      } else {
        if (!projectId) {
          message.error(t('projects.selectProject'));
          return;
        }
        await projectApi.createRequirement(projectId, {
          title: payload.title,
          description: payload.description,
          priority: payload.priority,
          assigneeUserId: payload.assigneeUserId,
          startDate: payload.startDate,
          dueDate: payload.dueDate,
        });
        message.success(t('projects.created'));
        setActiveTab(PROJECT_TAB.REQUIREMENTS);
      }
      setRequirementFormOpen(false);
      setEditingRequirement(null);
      await loadRequirementLanes(requirementProjectFilter);
      void loadRequirementTotal();
      if (detailProject) openProjectDetail(detailProject);
    } catch {
      message.error(
        t(
          editingRequirement
            ? 'projects.updateFailed'
            : 'projects.createFailed',
        ),
      );
    } finally {
      setRequirementSaving(false);
    }
  };

  const openRequirementDetail = (requirement: RequirementVO) => {
    setDetailRequirement(requirement);
    projectApi
      .members(requirement.projectId)
      .then((rows) => setDetailMembers(rows || []))
      .catch(() => setDetailMembers([]));
  };

  const moveRequirementToStatus = async (status: string) => {
    const id = dragRequirementId;
    setDragRequirementId(null);
    if (!id) return;
    let requirement: RequirementVO | undefined;
    for (const key of REQUIREMENT_STATUS_LIST) {
      requirement = requirementLanes[key]?.rows.find((item) => item.id === id);
      if (requirement) break;
    }
    if (!requirement || requirement.status === status) return;
    try {
      await projectApi.changeRequirementStatus(requirement.id, status);
      await loadRequirementLanes(requirementProjectFilter);
    } catch {
      message.error(t('projects.updateFailed'));
    }
  };

  const moveGanttRequirement = async (
    requirement: RequirementVO,
    startDate: string,
    dueDate: string,
  ) => {
    setGanttRequirements((previous) =>
      previous.map((item) =>
        item.id === requirement.id ? { ...item, startDate, dueDate } : item,
      ),
    );
    try {
      await projectApi.updateRequirement(requirement.id, {
        startDate,
        dueDate,
      });
      message.success(t('projects.ganttMoved'));
      void loadRequirementLanes(requirementProjectFilter);
    } catch {
      message.error(t('projects.ganttMoveFailed'));
      if (ganttProject) openProjectGantt(ganttProject);
    }
  };

  const projectHandledRef = useRef(false);
  const requirementHandledRef = useRef(false);
  useEffect(() => {
    if (projectHandledRef.current || !initialProjectId) return;
    projectHandledRef.current = true;
    projectApi
      .detail(initialProjectId)
      .then((project) => {
        setActiveTab(PROJECT_TAB.REQUIREMENTS);
        setRequirementProjectFilter(project.id);
        void loadRequirementLanes(project.id);
      })
      .catch(() => undefined);
  }, [initialProjectId, loadRequirementLanes]);

  useEffect(() => {
    if (requirementHandledRef.current || !initialRequirementId) return;
    requirementHandledRef.current = true;
    projectApi
      .requirement(initialRequirementId)
      .then((requirement) => {
        setActiveTab(PROJECT_TAB.REQUIREMENTS);
        openRequirementDetail(requirement);
      })
      .catch(() => undefined);
  }, [initialRequirementId]);

  const openProjectAssistant = (project: ProjectVO, tab = 'chat') => {
    setAssistantProject(project);
    setAssistantTab(tab);
    setAssistantOpen(true);
  };

  const onLaneScroll = (event: UIEvent<HTMLDivElement>, status: string) => {
    const element = event.currentTarget;
    if (element.scrollTop + element.clientHeight >= element.scrollHeight - 24) {
      loadMoreLane(status);
    }
  };

  const changeTab = (key: string) => {
    const tab = key as ProjectTab;
    setActiveTab(tab);
    if (tab === PROJECT_TAB.REQUIREMENTS) {
      void loadRequirementLanes(requirementProjectFilter);
    }
  };

  const projectsPanel = (
    <div className="project-tab-panel project-projects-panel">
      <div className="project-toolbar">
        <Input.Search
          allowClear
          style={{ width: 280 }}
          value={projectSearchText}
          placeholder={t('projects.searchPlaceholder')}
          onChange={(event) => {
            const value = event.target.value;
            setProjectSearchText(value);
            if (!value) {
              setProjectKeyword('');
              void loadProjects(1, '');
            }
          }}
          onSearch={(value) => {
            const keyword = value.trim();
            setProjectKeyword(keyword);
            void loadProjects(1, keyword);
          }}
        />
        <Space>
          <span className="project-section-label">
            {intl.formatMessage(
              { id: 'projects.totalProjects' },
              { total: projectTotal },
            )}
          </span>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateProject}
          >
            {t('projects.create')}
          </Button>
        </Space>
      </div>
      <div className="project-projects-scroll">
        <Spin spinning={loadingProjects}>
          {projects.length === 0 ? (
            <Empty description={t('projects.noProjects')} />
          ) : (
            <div className="project-grid">
              {projects.map((project) => (
                <div
                  className="project-card"
                  key={project.id}
                  onClick={() => openProjectDetail(project)}
                >
                  <div className="project-card-top">
                    <div className="project-card-title-wrap">
                      <span className="project-card-avatar">
                        {(project.name || project.projectKey || 'P')
                          .trim()
                          .slice(0, 1)
                          .toUpperCase()}
                      </span>
                      <div className="project-card-heading">
                        <div className="project-card-title">{project.name}</div>
                        <div className="project-card-key">
                          {project.projectKey}
                        </div>
                      </div>
                    </div>
                    <TagPill
                      tone={
                        project.status === PROJECT_STATUS.ARCHIVED
                          ? 'default'
                          : 'green'
                      }
                    >
                      {intl.formatMessage({
                        id:
                          PROJECT_STATUS_LABEL_KEYS[project.status || ''] ||
                          'projects.status.active',
                      })}
                    </TagPill>
                  </div>
                  {project.description ? (
                    <RichTextContent value={project.description} />
                  ) : (
                    <div className="project-card-desc">
                      {t('projects.noDescription')}
                    </div>
                  )}
                  <div className="project-card-meta">
                    <span className="project-card-meta-item">
                      <UserOutlined />
                      {userLabel(project.ownerUserId, project.ownerName)}
                    </span>
                    <span className="project-card-meta-item">
                      <CalendarOutlined />
                      {formatProjectPeriod(project, t('projects.notSet'))}
                    </span>
                  </div>
                  <div
                    className="project-card-actions"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Space size={4}>
                      <Tooltip title={t('projects.newRequirement')}>
                        <Button
                          type="text"
                          size="small"
                          icon={<FileAddOutlined />}
                          onClick={() => openCreateRequirement(project)}
                        />
                      </Tooltip>
                      <Tooltip title={t('projects.gantt')}>
                        <Button
                          type="text"
                          size="small"
                          icon={<BarChartOutlined />}
                          onClick={() => openProjectGantt(project)}
                        />
                      </Tooltip>
                      <Tooltip title={t('projects.members')}>
                        <Button
                          type="text"
                          size="small"
                          icon={<TeamOutlined />}
                          onClick={() => setMembersProject(project)}
                        />
                      </Tooltip>
                      <Tooltip title={t('projects.assistant.open')}>
                        <Button
                          type="text"
                          size="small"
                          icon={<RobotOutlined />}
                          onClick={() => openProjectAssistant(project)}
                        />
                      </Tooltip>
                    </Space>
                    <Space size={4}>
                      <Tooltip title={t('projects.editProject')}>
                        <Button
                          type="text"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => openEditProject(project)}
                        />
                      </Tooltip>
                      <Popconfirm
                        title={intl.formatMessage(
                          { id: 'projects.deleteProjectConfirm' },
                          { name: project.name },
                        )}
                        onConfirm={() => void deleteProject(project)}
                      >
                        <Tooltip title={t('projects.deleteProject')}>
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                          />
                        </Tooltip>
                      </Popconfirm>
                    </Space>
                  </div>
                </div>
              ))}
            </div>
          )}
          <BackendPagination
            page={projectPage}
            pageSize={PROJECT_WORKSPACE_LIMITS.PROJECT_PAGE_SIZE}
            total={projectTotal}
            onChange={(next) => void loadProjects(next, projectKeyword)}
          />
        </Spin>
      </div>
    </div>
  );

  const requirementsPanel = (
    <div className="project-tab-panel project-requirements-panel">
      <div className="project-toolbar">
        <Space wrap>
          <Select
            allowClear
            style={{ minWidth: 220 }}
            placeholder={t('projects.filterByProject')}
            value={requirementProjectFilter}
            options={projectOptions.map((project) => ({
              value: project.id,
              label: project.name,
            }))}
            onChange={(value?: number) => {
              setRequirementProjectFilter(value);
              void loadRequirementLanes(value);
            }}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openCreateRequirement()}
          >
            {t('projects.newRequirement')}
          </Button>
        </Space>
        <span className="project-section-label">
          {intl.formatMessage(
            { id: 'projects.totalRequirements' },
            { total: requirementTotal ?? 0 },
          )}
        </span>
      </div>
      <div className="project-board-wrap">
        <div className="project-board">
          {REQUIREMENT_STATUS_LIST.map((status) => {
            const lane = requirementLanes[status];
            const rows = lane?.rows || [];
            const total = lane?.total || 0;
            return (
              <div
                className="project-board-column"
                key={status}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => void moveRequirementToStatus(status)}
              >
                <div className="project-board-column-title">
                  <span>{requirementStatusLabel(intl, status)}</span>
                  <span className="project-board-count">{total}</span>
                </div>
                <div
                  className="project-lane-body"
                  onScroll={(event) => onLaneScroll(event, status)}
                >
                  {rows.map((requirement) => {
                    const overdue = isRequirementOverdue(requirement);
                    return (
                      <div
                        className="project-board-card"
                        key={requirement.id}
                        draggable
                        onClick={() => openRequirementDetail(requirement)}
                        onDragStart={() => setDragRequirementId(requirement.id)}
                        onDragEnd={() => setDragRequirementId(null)}
                      >
                        <div className="project-board-card-top">
                          <span className="project-board-card-project">
                            {requirement.projectName ||
                              `#${requirement.projectId}`}
                          </span>
                          <Tooltip title={t('projects.editRequirement')}>
                            <Button
                              type="text"
                              size="small"
                              icon={<EditOutlined />}
                              onClick={(event) => {
                                event.stopPropagation();
                                openEditRequirement(requirement);
                              }}
                            />
                          </Tooltip>
                        </div>
                        <div className="project-board-card-title">
                          {requirement.title}
                        </div>
                        <div className="project-board-card-tags">
                          <Tag>{requirement.requirementKey}</Tag>
                          {requirement.priority != null ? (
                            <Tag>P{requirement.priority}</Tag>
                          ) : null}
                          {overdue ? (
                            <Tag color="red">{t('projects.overdue')}</Tag>
                          ) : null}
                        </div>
                        <div className="project-board-card-meta">
                          <span>
                            {userLabel(
                              requirement.assigneeUserId,
                              requirement.assigneeName,
                            )}
                          </span>
                          {requirement.startDate || requirement.dueDate ? (
                            <span
                              className={
                                overdue ? 'project-overdue' : undefined
                              }
                            >
                              {requirement.startDate || '-'} ~{' '}
                              {requirement.dueDate || '-'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                  {rows.length === 0 ? (
                    <div className="project-board-empty">
                      {t('projects.boardEmpty')}
                    </div>
                  ) : null}
                  {lane?.loading ? (
                    <div className="project-lane-loading">
                      <Spin size="small" />
                    </div>
                  ) : null}
                  {!lane?.loading && lane && rows.length < total ? (
                    <div className="project-lane-hint">
                      {t('projects.scrollForMore')}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        {requirementLanesLoading ? (
          <div className="project-board-loading">
            <Spin />
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="page-surface project-workspace">
      <PageHeader
        title={t('projects.title')}
        description={t('projects.subtitle')}
        extra={
          onBack ? (
            <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
              {t('projects.backToApps')}
            </Button>
          ) : null
        }
      />
      <div className="project-tabs-row">
        <div className="pill-tabs project-tabs-pills">
          <button
            type="button"
            className={activeTab === PROJECT_TAB.PROJECTS ? 'active' : ''}
            onClick={() => changeTab(PROJECT_TAB.PROJECTS)}
          >
            {t('projects.tabProjects')}
            <span className="project-tab-count">{projectTotal}</span>
          </button>
          <button
            type="button"
            className={activeTab === PROJECT_TAB.REQUIREMENTS ? 'active' : ''}
            onClick={() => changeTab(PROJECT_TAB.REQUIREMENTS)}
          >
            {t('projects.tabRequirements')}
            <span className="project-tab-count">{requirementTotal ?? '—'}</span>
          </button>
        </div>
      </div>
      {activeTab === PROJECT_TAB.PROJECTS ? projectsPanel : requirementsPanel}

      <ProjectFormModal
        open={projectFormOpen}
        editing={editingProject}
        saving={projectSaving}
        onCancel={() => {
          setProjectFormOpen(false);
          setEditingProject(null);
        }}
        onSubmit={(payload) => void saveProject(payload)}
      />

      <RequirementFormModal
        open={requirementFormOpen}
        editing={editingRequirement}
        projects={projectOptions}
        members={formMembers}
        defaultProjectId={requirementDefaultProjectId}
        saving={requirementSaving}
        onProjectChange={handleRequirementProjectChange}
        onCancel={() => {
          setRequirementFormOpen(false);
          setEditingRequirement(null);
        }}
        onSubmit={(payload, projectId) =>
          void submitRequirement(payload, projectId)
        }
      />

      <RequirementDetailDrawer
        requirement={detailRequirement}
        members={detailMembers}
        onClose={() => setDetailRequirement(null)}
        onEdit={(requirement) => {
          setDetailRequirement(null);
          openEditRequirement(requirement);
        }}
      />

      <ProjectMembersModal
        open={Boolean(membersProject)}
        project={membersProject}
        onClose={() => setMembersProject(null)}
      />

      <ProjectAssistantDrawer
        open={assistantOpen}
        projectId={assistantProject?.id}
        projectName={assistantProject?.name}
        ownerUserId={assistantProject?.ownerUserId}
        initialTab={assistantTab}
        onClose={() => setAssistantOpen(false)}
      />

      <Drawer
        open={Boolean(detailProject)}
        width={760}
        destroyOnHidden
        rootClassName="project-detail-drawer"
        onClose={() => setDetailProject(null)}
        title={detailProject?.name}
      >
        {detailProject ? (
          <Spin spinning={projectDetailLoading}>
            <Descriptions size="small" column={1} bordered>
              <Descriptions.Item label={t('projects.key')}>
                {detailProject.projectKey}
              </Descriptions.Item>
              <Descriptions.Item label={t('projects.status')}>
                {intl.formatMessage({
                  id:
                    PROJECT_STATUS_LABEL_KEYS[detailProject.status || ''] ||
                    'projects.status.active',
                })}
              </Descriptions.Item>
              <Descriptions.Item label={t('projects.owner')}>
                {userLabel(detailProject.ownerUserId, detailProject.ownerName)}
              </Descriptions.Item>
              <Descriptions.Item label={t('projects.dateRange')}>
                {formatProjectPeriod(detailProject, t('projects.notSet'))}
              </Descriptions.Item>
              <Descriptions.Item label={t('projects.description')}>
                {detailProject.description ? (
                  <RichTextContent value={detailProject.description} expanded />
                ) : (
                  t('projects.noDescription')
                )}
              </Descriptions.Item>
            </Descriptions>
            <div className="project-detail-actions">
              <Button onClick={() => setMembersProject(detailProject)}>
                {t('projects.manageMembers')}
              </Button>
              <Button onClick={() => openProjectAssistant(detailProject)}>
                {t('projects.assistant.open')}
              </Button>
              <Button onClick={() => openProjectGantt(detailProject)}>
                {t('projects.gantt')}
              </Button>
              {detailProject.status !== PROJECT_STATUS.ARCHIVED ? (
                <Button onClick={() => void archiveProject(detailProject)}>
                  {t('projects.archive')}
                </Button>
              ) : null}
            </div>
            <div className="project-detail-section-title">
              {t('projects.members')} ({projectDetailMembers.length})
            </div>
            {projectDetailMembers.length === 0 ? (
              <div className="faint">{t('projects.noMembers')}</div>
            ) : (
              <Space wrap>
                {projectDetailMembers.map((member) => (
                  <Tag key={member.id}>
                    {member.displayName || `#${member.userId}`} ·{' '}
                    {intl.formatMessage({
                      id:
                        PROJECT_MEMBER_ROLE_LABEL_KEYS[member.memberRole] ||
                        'projects.memberRole.member',
                    })}
                  </Tag>
                ))}
              </Space>
            )}
            <div className="project-detail-section-title">
              {t('projects.requirements')} ({projectDetailRequirements.length})
            </div>
            {projectDetailRequirements.length === 0 ? (
              <div className="faint">{t('projects.noRequirements')}</div>
            ) : (
              <div className="project-detail-requirements">
                {projectDetailRequirements.map((requirement) => (
                  <button
                    type="button"
                    key={requirement.id}
                    className="project-detail-requirement"
                    onClick={() => {
                      setDetailProject(null);
                      openRequirementDetail(requirement);
                    }}
                  >
                    <span>
                      {requirement.requirementKey} · {requirement.title}
                    </span>
                    <span>
                      {intl.formatMessage({
                        id:
                          REQUIREMENT_STATUS_LABEL_KEYS[requirement.status] ||
                          'projects.requirementStatus.draft',
                      })}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="project-detail-dates faint">
              {t('projects.createdAt')}:{' '}
              {detailProject.createdAt
                ? dayjs(detailProject.createdAt).format('YYYY-MM-DD HH:mm')
                : '-'}{' '}
              · {t('projects.updatedAt')}:{' '}
              {detailProject.updatedAt
                ? dayjs(detailProject.updatedAt).format('YYYY-MM-DD HH:mm')
                : '-'}
            </div>
          </Spin>
        ) : null}
      </Drawer>

      <Drawer
        open={ganttOpen}
        width={980}
        destroyOnHidden
        rootClassName="project-gantt-drawer"
        onClose={() => setGanttOpen(false)}
        title={`${t('projects.gantt')}${ganttProject ? ` · ${ganttProject.name}` : ''}`}
      >
        <Spin spinning={ganttLoading}>
          <RequirementGantt
            requirements={ganttRequirements}
            onMove={(requirement, startDate, dueDate) =>
              moveGanttRequirement(requirement, startDate, dueDate)
            }
          />
        </Spin>
      </Drawer>
    </div>
  );
}
