import { DeleteOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import {
  PROJECT_MEMBER_ROLE,
  PROJECT_MEMBER_ROLE_LABEL_KEYS,
  PROJECT_MEMBER_ROLE_LIST,
} from '@/constants/project';
import { workspaceApi } from '@/services/agentSphere/im';
import {
  type ProjectMemberVO,
  type ProjectVO,
  projectApi,
} from '@/services/agentSphere/project';

interface ContactOption {
  id: number;
  username?: string;
  displayName?: string;
}

export function ProjectMembersModal({
  open,
  project,
  onClose,
}: {
  open: boolean;
  project: ProjectVO | null;
  onClose: () => void;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [members, setMembers] = useState<ProjectMemberVO[]>([]);
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<number>();
  const [selectedRole, setSelectedRole] = useState<string>(
    PROJECT_MEMBER_ROLE.MEMBER,
  );

  const loadMembers = useCallback(async () => {
    if (!project?.id) return;
    setLoading(true);
    try {
      setMembers((await projectApi.members(project.id)) || []);
    } catch {
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, [project?.id]);

  useEffect(() => {
    if (!open || !project) return;
    setSelectedUserId(undefined);
    setSelectedRole(PROJECT_MEMBER_ROLE.MEMBER);
    void loadMembers();
    workspaceApi
      .contacts({ page: 1, size: 100 })
      .then((page) => setContacts(page?.records || []))
      .catch(() => setContacts([]));
  }, [open, project, loadMembers]);

  const addMember = async () => {
    if (!project || !selectedUserId) return;
    setAdding(true);
    try {
      await projectApi.addMember(project.id, selectedUserId, selectedRole);
      setSelectedUserId(undefined);
      await loadMembers();
    } catch {
      message.error(intl.formatMessage({ id: 'projects.addMemberFailed' }));
    } finally {
      setAdding(false);
    }
  };

  const removeMember = async (userId: number) => {
    if (!project) return;
    try {
      await projectApi.removeMember(project.id, userId);
      await loadMembers();
    } catch {
      message.error(intl.formatMessage({ id: 'projects.removeMemberFailed' }));
    }
  };

  const existingIds = new Set(members.map((member) => member.userId));
  const candidates = contacts.filter((contact) => !existingIds.has(contact.id));

  return (
    <Modal
      className="project-modal c-end-form-modal"
      open={open}
      title={`${intl.formatMessage({ id: 'projects.manageMembers' })}${
        project ? ` · ${project.name}` : ''
      }`}
      footer={null}
      width={680}
      destroyOnHidden
      onCancel={onClose}
    >
      <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
        <Select
          style={{ flex: 1 }}
          value={selectedUserId}
          placeholder={intl.formatMessage({ id: 'projects.selectMember' })}
          options={candidates.map((contact) => ({
            value: contact.id,
            label: contact.displayName || contact.username || `#${contact.id}`,
          }))}
          onChange={setSelectedUserId}
        />
        <Select
          style={{ width: 130 }}
          value={selectedRole}
          options={PROJECT_MEMBER_ROLE_LIST.map((role) => ({
            value: role,
            label: intl.formatMessage({
              id: PROJECT_MEMBER_ROLE_LABEL_KEYS[role],
            }),
          }))}
          onChange={setSelectedRole}
        />
        <Button
          type="primary"
          loading={adding}
          disabled={!selectedUserId}
          onClick={() => void addMember()}
        >
          {intl.formatMessage({ id: 'projects.addMember' })}
        </Button>
      </Space.Compact>
      <Spin spinning={loading}>
        {members.length === 0 ? (
          <div className="empty-block">
            {intl.formatMessage({ id: 'projects.noMembers' })}
          </div>
        ) : (
          <div className="project-member-list">
            {members.map((member) => (
              <div className="project-member-row" key={member.id}>
                <div>
                  <strong>{member.displayName || `#${member.userId}`}</strong>
                  <span className="project-member-role">
                    {intl.formatMessage({
                      id:
                        PROJECT_MEMBER_ROLE_LABEL_KEYS[member.memberRole] ||
                        'projects.memberRole.member',
                    })}
                  </span>
                </div>
                <Popconfirm
                  title={intl.formatMessage({ id: 'projects.removeMember' })}
                  onConfirm={() => void removeMember(member.userId)}
                >
                  <Button
                    danger
                    type="text"
                    size="small"
                    icon={<DeleteOutlined />}
                  />
                </Popconfirm>
              </div>
            ))}
          </div>
        )}
      </Spin>
    </Modal>
  );
}
