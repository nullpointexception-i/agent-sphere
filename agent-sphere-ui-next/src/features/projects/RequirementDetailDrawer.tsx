import {
  EditOutlined,
  PaperClipOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Divider,
  Drawer,
  Empty,
  Mentions,
  Space,
  Spin,
  Tag,
  Tooltip,
  Upload,
} from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { PROJECT_WORKSPACE_LIMITS } from '@/constants/project';
import { filesApi } from '@/services/agentSphere/files';
import {
  type CommentMentionInput,
  type ProjectAssistantAvatarVO,
  type ProjectMemberVO,
  projectApi,
  projectAssistantApi,
  type RequirementAttachmentVO,
  type RequirementCommentVO,
  type RequirementVO,
} from '@/services/agentSphere/project';
import { requirementStatusLabel } from './labels';
import { collectCommentMentions, isRequirementOverdue } from './model';
import { RichTextContent } from './RichText';

export function RequirementDetailDrawer({
  requirement,
  members,
  onClose,
  onEdit,
}: {
  requirement: RequirementVO | null;
  members: ProjectMemberVO[];
  onClose: () => void;
  onEdit: (requirement: RequirementVO) => void;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [comments, setComments] = useState<RequirementCommentVO[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [avatars, setAvatars] = useState<ProjectAssistantAvatarVO[]>([]);
  const [attachments, setAttachments] = useState<RequirementAttachmentVO[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadComments = useCallback(async () => {
    if (!requirement?.id) return;
    setCommentsLoading(true);
    try {
      setComments((await projectApi.requirementComments(requirement.id)) || []);
    } catch {
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  }, [requirement?.id]);

  useEffect(() => {
    if (!requirement) return;
    setCommentDraft('');
    setAttachments([]);
    void loadComments();
    projectAssistantApi
      .avatars(requirement.projectId)
      .then((rows) => setAvatars(rows || []))
      .catch(() => setAvatars([]));
  }, [requirement?.id, requirement?.projectId, loadComments]);

  const mentionOptions = useMemo(
    () => [
      ...members.map((member) => {
        const name = member.displayName || `#${member.userId}`;
        return {
          key: `mention-user-${member.userId}`,
          value: name,
          label: `@${name} · ${intl.formatMessage({ id: 'projects.mentionMembers' })}`,
        };
      }),
      ...avatars.map((avatar) => ({
        key: `mention-avatar-${avatar.agentId}`,
        value: avatar.name,
        label: `@${avatar.name} · ${
          avatar.agentType === 'LOCAL'
            ? intl.formatMessage({ id: 'projects.mentionLocal' })
            : intl.formatMessage({ id: 'projects.mentionAvatars' })
        }`,
      })),
    ],
    [members, avatars, intl],
  );

  const uploadAttachment = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await filesApi.uploadCommentAttachment(file);
      setAttachments((previous) => [...previous, uploaded]);
    } catch {
      message.error(
        intl.formatMessage({ id: 'projects.attachmentUploadFailed' }),
      );
    } finally {
      setUploading(false);
    }
    return false;
  };

  const downloadAttachment = async (attachment: RequirementAttachmentVO) => {
    try {
      const blob = await filesApi.get(attachment.fileKey);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.fileName || attachment.fileKey;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      message.error(
        intl.formatMessage({ id: 'projects.attachmentDownloadFailed' }),
      );
    }
  };

  const submitComment = async () => {
    if (!requirement || (!commentDraft.trim() && attachments.length === 0)) {
      return;
    }
    setSubmitting(true);
    try {
      const mentions: CommentMentionInput[] = collectCommentMentions(
        commentDraft,
        members,
        avatars,
      );
      const comment = await projectApi.addRequirementComment(
        requirement.id,
        commentDraft.trim(),
        attachments,
        mentions,
      );
      setComments((previous) => [...previous, comment]);
      setCommentDraft('');
      setAttachments([]);
      message.success(intl.formatMessage({ id: 'projects.commentAdded' }));
      if (mentions.some((mention) => mention.mentionType === 'AVATAR')) {
        window.setTimeout(() => {
          void loadComments();
        }, PROJECT_WORKSPACE_LIMITS.MENTION_REFRESH_DELAY_MS);
      }
    } catch {
      message.error(intl.formatMessage({ id: 'projects.commentFailed' }));
    } finally {
      setSubmitting(false);
    }
  };

  const userLabel = (userId?: number, displayName?: string) => {
    if (displayName) return displayName;
    if (!userId) return intl.formatMessage({ id: 'projects.unassigned' });
    return `#${userId}`;
  };

  return (
    <Drawer
      open={Boolean(requirement)}
      width="min(860px, 100vw)"
      destroyOnHidden
      rootClassName="project-requirement-drawer"
      styles={{
        body: {
          padding: 0,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
      onClose={onClose}
      title={intl.formatMessage({ id: 'projects.requirementDetail' })}
    >
      {requirement ? (
        <div className="project-requirement-detail">
          <div className="project-requirement-detail-fixed">
            <div className="project-requirement-detail-head">
              <div>
                <h3>{requirement.title}</h3>
                <div className="project-detail-meta">
                  <Tag>{requirement.requirementKey}</Tag>
                  <Tag>{requirementStatusLabel(intl, requirement.status)}</Tag>
                  <Tag>
                    {requirement.projectName || `#${requirement.projectId}`}
                  </Tag>
                  {isRequirementOverdue(requirement) ? (
                    <Tag color="red">
                      {intl.formatMessage({ id: 'projects.overdue' })}
                    </Tag>
                  ) : null}
                </div>
              </div>
              <Button
                icon={<EditOutlined />}
                onClick={() => onEdit(requirement)}
              >
                {intl.formatMessage({ id: 'projects.editRequirement' })}
              </Button>
            </div>

            <div className="project-requirement-fields">
              <span>
                {intl.formatMessage({ id: 'projects.assignee' })}:{' '}
                {userLabel(
                  requirement.assigneeUserId,
                  requirement.assigneeName,
                )}
              </span>
              {requirement.priority != null ? (
                <span>P{requirement.priority}</span>
              ) : null}
              <span>
                {intl.formatMessage({ id: 'projects.dateRange' })}:{' '}
                {requirement.startDate || '-'} ~ {requirement.dueDate || '-'}
              </span>
              {requirement.ownerUserId || requirement.ownerName ? (
                <span>
                  {intl.formatMessage({ id: 'projects.creator' })}:{' '}
                  {requirement.ownerName || userLabel(requirement.ownerUserId)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="project-requirement-detail-scroll">
            <Divider>
              {intl.formatMessage({ id: 'projects.description' })}
            </Divider>
            {requirement.description ? (
              <RichTextContent value={requirement.description} expanded />
            ) : (
              <div className="faint">
                {intl.formatMessage({ id: 'projects.noDescription' })}
              </div>
            )}

            <div className="project-comment-heading">
              <span className="project-comment-heading-label">
                {intl.formatMessage({ id: 'projects.comments' })}
              </span>
              <Button
                type="text"
                size="small"
                className="project-comment-refresh"
                icon={<ReloadOutlined />}
                onClick={() => void loadComments()}
              >
                {intl.formatMessage({ id: 'projects.refresh' })}
              </Button>
              <span
                className="project-comment-heading-line"
                aria-hidden="true"
              />
            </div>

            <div className="project-comment-list">
              <Spin spinning={commentsLoading}>
                {comments.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={intl.formatMessage({
                      id: 'projects.noComments',
                    })}
                  />
                ) : (
                  comments.map((comment) => (
                    <div
                      className="project-comment-item"
                      key={comment.id}
                      style={
                        comment.parentCommentId
                          ? {
                              marginLeft: 20,
                              paddingLeft: 12,
                              borderLeft: '2px solid #e9edfb',
                            }
                          : undefined
                      }
                    >
                      <div className="project-comment-meta">
                        <Space size={6} wrap>
                          <strong>
                            {comment.authorType === 'ASSISTANT'
                              ? intl.formatMessage({
                                  id: 'projects.assistantBadge',
                                })
                              : comment.authorName ||
                                comment.userName ||
                                (comment.userId ? `#${comment.userId}` : '-')}
                          </strong>
                          {comment.authorType === 'ASSISTANT' ? (
                            <Tag color="blue">
                              {intl.formatMessage({
                                id: 'projects.assistantBadge',
                              })}
                            </Tag>
                          ) : null}
                          {comment.authorType === 'AVATAR' ? (
                            <Tag color="purple">
                              {intl.formatMessage({
                                id: 'projects.avatarBadge',
                              })}
                            </Tag>
                          ) : null}
                        </Space>
                        <span>
                          {comment.createdAt
                            ? dayjs(comment.createdAt).format(
                                'YYYY-MM-DD HH:mm',
                              )
                            : ''}
                        </span>
                      </div>
                      <div className="project-comment-content">
                        <Markdown
                          text={comment.content}
                          className="project-comment-markdown"
                        />
                      </div>
                      {comment.mentions?.length ? (
                        <div className="project-comment-attachments">
                          {comment.mentions.map((mention) => (
                            <Tooltip
                              key={mention.id}
                              title={mention.errorMessage || undefined}
                            >
                              <Tag
                                color={
                                  mention.status === 'FAILED'
                                    ? 'red'
                                    : 'geekblue'
                                }
                              >
                                @
                                {mention.targetAgentName ||
                                  mention.targetUserName ||
                                  mention.targetAgentId ||
                                  mention.targetUserId}
                                {mention.status === 'FAILED'
                                  ? ` · ${intl.formatMessage({ id: 'projects.mentionFailed' })}`
                                  : ''}
                              </Tag>
                            </Tooltip>
                          ))}
                        </div>
                      ) : null}
                      {comment.attachments?.length ? (
                        <div className="project-comment-attachments">
                          {comment.attachments.map((attachment) => (
                            <Button
                              key={attachment.fileKey}
                              type="link"
                              size="small"
                              icon={<PaperClipOutlined />}
                              onClick={() =>
                                void downloadAttachment(attachment)
                              }
                            >
                              {attachment.fileName || attachment.fileKey}
                            </Button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </Spin>
            </div>

            <div className="project-comment-composer">
              <Mentions
                rows={3}
                value={commentDraft}
                placeholder={intl.formatMessage({
                  id: 'projects.commentPlaceholder',
                })}
                options={mentionOptions}
                onChange={(value) => setCommentDraft(value)}
              />
              {attachments.length ? (
                <div className="project-comment-attachments">
                  {attachments.map((attachment) => (
                    <Tag
                      key={attachment.fileKey}
                      closable
                      onClose={() =>
                        setAttachments((previous) =>
                          previous.filter(
                            (item) => item.fileKey !== attachment.fileKey,
                          ),
                        )
                      }
                    >
                      <PaperClipOutlined />{' '}
                      {attachment.fileName || attachment.fileKey}
                    </Tag>
                  ))}
                </div>
              ) : null}
              <div className="project-comment-actions">
                <Upload
                  showUploadList={false}
                  beforeUpload={(file) => {
                    void uploadAttachment(file);
                    return false;
                  }}
                >
                  <Button icon={<PaperClipOutlined />} loading={uploading}>
                    {intl.formatMessage({ id: 'projects.addAttachment' })}
                  </Button>
                </Upload>
                <Button
                  type="primary"
                  loading={submitting}
                  disabled={!commentDraft.trim() && attachments.length === 0}
                  onClick={() => void submitComment()}
                >
                  {intl.formatMessage({ id: 'projects.addComment' })}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
