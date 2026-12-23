import { SendOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useMemo, useState } from 'react';
import { useTenantId } from '@/hooks/useTenantId';
import {
  type DocumentCommentVO,
  documentsApi,
} from '@/services/agentSphere/documents';
import { toErrorMessage } from '@/services/http';
import {
  DOCUMENT_COMMENT_MAX_LENGTH,
  DOCUMENT_QUOTE_PREVIEW_LENGTH,
} from '../constants';
import {
  commentQuotePreview,
  documentUpdatedAt,
  groupCommentThreads,
  isResolvedComment,
} from '../documentModel';
import { documentQueryKeys } from '../queryKeys';

interface DocumentCommentListProps {
  documentId: number;
  readOnly?: boolean;
  onChanged?: () => void;
}

export function DocumentCommentList({
  documentId,
  readOnly = false,
  onChanged,
}: DocumentCommentListProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState('');
  const [quotedText, setQuotedText] = useState('');
  const [replyTo, setReplyTo] = useState<number | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [pendingResolveId, setPendingResolveId] = useState<number | null>(null);

  const commentsQuery = useQuery({
    queryKey: documentQueryKeys.comments(tenantId, documentId),
    queryFn: ({ signal }) => documentsApi.comments(documentId, { signal }),
    enabled: Boolean(documentId),
  });
  const comments = useMemo(
    () => commentsQuery.data ?? [],
    [commentsQuery.data],
  );
  const threads = useMemo(() => groupCommentThreads(comments), [comments]);

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: documentQueryKeys.comments(tenantId, documentId),
    });
    onChanged?.();
  };

  const submitComment = async () => {
    const text = commentText.trim();
    if (!text) {
      message.warning(
        intl.formatMessage({ id: 'documents.comments.contentRequired' }),
      );
      return;
    }
    setSubmitting(true);
    try {
      await documentsApi.createComment(documentId, {
        content: text,
        quotedText: quotedText.trim() || undefined,
        parentId: replyTo,
      });
      setCommentText('');
      setQuotedText('');
      setReplyTo(undefined);
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.comments.failed' }),
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const saveEdit = async (comment: DocumentCommentVO) => {
    const text = editText.trim();
    if (!text) {
      message.warning(
        intl.formatMessage({ id: 'documents.comments.contentRequired' }),
      );
      return;
    }
    try {
      await documentsApi.updateComment(comment.id, text);
      setEditingId(null);
      setEditText('');
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.comments.failed' }),
        ),
      );
    }
  };

  const removeComment = (comment: DocumentCommentVO) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'documents.comments.deleteConfirm' }),
      content: comment.content,
      okText: intl.formatMessage({ id: 'common.delete' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await documentsApi.deleteComment(comment.id);
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'documents.comments.failed' }),
            ),
          );
        }
      },
    });
  };

  const toggleResolved = async (comment: DocumentCommentVO) => {
    setPendingResolveId(comment.id);
    try {
      if (isResolvedComment(comment)) {
        await documentsApi.reopenComment(comment.id);
      } else {
        await documentsApi.resolveComment(comment.id);
      }
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.comments.failed' }),
        ),
      );
    } finally {
      setPendingResolveId(null);
    }
  };

  const startReply = (comment: DocumentCommentVO) => {
    setReplyTo(comment.id);
    setQuotedText(
      commentQuotePreview(comment.content).slice(
        0,
        DOCUMENT_QUOTE_PREVIEW_LENGTH,
      ),
    );
  };

  const startQuote = (comment: DocumentCommentVO) => {
    setReplyTo(undefined);
    setQuotedText(
      commentQuotePreview(comment.content).slice(
        0,
        DOCUMENT_QUOTE_PREVIEW_LENGTH,
      ),
    );
  };

  const clearComposerTarget = () => {
    setReplyTo(undefined);
    setQuotedText('');
  };

  const renderComment = (comment: DocumentCommentVO, isReply = false) => (
    <div
      key={comment.id}
      className={`doc-comment ${isReply ? 'is-reply' : ''} ${
        isResolvedComment(comment) ? 'is-resolved' : ''
      }`}
    >
      <div className="doc-comment-head">
        <strong className="doc-comment-author">
          {comment.authorName ||
            intl.formatMessage({ id: 'documents.comments.unknownAuthor' })}
        </strong>
        <span className="doc-comment-time">
          {documentUpdatedAt(comment.createdAt)}
        </span>
        {isResolvedComment(comment) ? (
          <span className="doc-comment-status">
            {intl.formatMessage({ id: 'documents.comments.resolved' })}
          </span>
        ) : null}
      </div>
      {editingId === comment.id ? (
        <div className="doc-comment-edit">
          <Input.TextArea
            rows={3}
            maxLength={DOCUMENT_COMMENT_MAX_LENGTH}
            value={editText}
            aria-label={intl.formatMessage({
              id: 'documents.comments.editPlaceholder',
            })}
            onChange={(event) => setEditText(event.target.value)}
          />
          <div className="doc-comment-actions">
            <Button
              size="small"
              type="primary"
              onClick={() => void saveEdit(comment)}
            >
              {intl.formatMessage({ id: 'common.save' })}
            </Button>
            <Button
              size="small"
              onClick={() => {
                setEditingId(null);
                setEditText('');
              }}
            >
              {intl.formatMessage({ id: 'common.cancel' })}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {comment.quotedText ? (
            <blockquote className="doc-comment-quote">
              {comment.quotedText}
            </blockquote>
          ) : null}
          <div className="doc-comment-content">{comment.content}</div>
        </>
      )}
      {editingId !== comment.id ? (
        <div className="doc-comment-actions">
          {!readOnly && !isReply ? (
            <button
              type="button"
              className="doc-link-btn"
              onClick={() => startReply(comment)}
            >
              {intl.formatMessage({ id: 'documents.comments.reply' })}
            </button>
          ) : null}
          {!readOnly ? (
            <button
              type="button"
              className="doc-link-btn"
              onClick={() => startQuote(comment)}
            >
              {intl.formatMessage({ id: 'documents.comments.quote' })}
            </button>
          ) : null}
          {!readOnly && comment.mine ? (
            <>
              <button
                type="button"
                className="doc-link-btn"
                onClick={() => {
                  setEditingId(comment.id);
                  setEditText(comment.content);
                }}
              >
                {intl.formatMessage({ id: 'common.edit' })}
              </button>
              <button
                type="button"
                className="doc-link-btn danger"
                onClick={() => removeComment(comment)}
              >
                {intl.formatMessage({ id: 'common.delete' })}
              </button>
            </>
          ) : null}
          {!readOnly && comment.canModerate ? (
            <>
              <button
                type="button"
                className="doc-link-btn"
                disabled={pendingResolveId === comment.id}
                onClick={() => void toggleResolved(comment)}
              >
                {intl.formatMessage({
                  id: isResolvedComment(comment)
                    ? 'documents.comments.reopen'
                    : 'documents.comments.resolve',
                })}
              </button>
              {!comment.mine ? (
                <button
                  type="button"
                  className="doc-link-btn danger"
                  onClick={() => removeComment(comment)}
                >
                  {intl.formatMessage({ id: 'common.delete' })}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <section
      className="doc-comments"
      aria-label={intl.formatMessage({ id: 'documents.comments.title' })}
    >
      <div className="doc-comments-head">
        <strong>
          {intl.formatMessage(
            { id: 'documents.comments.titleWithCount' },
            { count: comments.length },
          )}
        </strong>
      </div>
      {commentsQuery.isLoading && !commentsQuery.data ? (
        <div className="doc-state compact">
          <span className="doc-spinner" aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'common.loading' })}</span>
        </div>
      ) : commentsQuery.isError ? (
        <div className="doc-state compact">
          <span>
            {intl.formatMessage({ id: 'documents.comments.loadFailed' })}
          </span>
          <Button size="small" onClick={() => void commentsQuery.refetch()}>
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      ) : threads.length ? (
        <div className="doc-comment-list">
          {threads.map((thread) => (
            <div className="doc-comment-thread" key={thread.comment.id}>
              {renderComment(thread.comment)}
              {thread.replies.map((reply) => renderComment(reply, true))}
            </div>
          ))}
        </div>
      ) : (
        <div className="doc-comments-empty">
          {intl.formatMessage({ id: 'documents.comments.empty' })}
        </div>
      )}
      {!readOnly ? (
        <div className="doc-comment-composer">
          {replyTo != null || quotedText ? (
            <div className="doc-comment-composer-hint">
              <span>
                {intl.formatMessage({
                  id:
                    replyTo != null
                      ? 'documents.comments.replying'
                      : 'documents.comments.quoting',
                })}
              </span>
              <button
                type="button"
                className="doc-link-btn"
                onClick={clearComposerTarget}
              >
                {intl.formatMessage({ id: 'common.cancel' })}
              </button>
            </div>
          ) : null}
          {quotedText ? (
            <blockquote className="doc-comment-quote">{quotedText}</blockquote>
          ) : null}
          <Input.TextArea
            rows={3}
            maxLength={DOCUMENT_COMMENT_MAX_LENGTH}
            value={commentText}
            placeholder={intl.formatMessage({
              id: 'documents.comments.placeholder',
            })}
            aria-label={intl.formatMessage({
              id: 'documents.comments.placeholder',
            })}
            onChange={(event) => setCommentText(event.target.value)}
          />
          <div className="doc-comment-composer-actions">
            <Button
              type="primary"
              size="small"
              icon={<SendOutlined />}
              loading={submitting}
              disabled={!commentText.trim() || submitting}
              onClick={() => void submitComment()}
            >
              {intl.formatMessage({ id: 'documents.comments.submit' })}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
