import {
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  FileTextOutlined,
  FolderAddOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  RightOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useMemo, useState } from 'react';
import type { DocumentFolderVO } from '@/services/agentSphere/documents';
import {
  ALL_DOCUMENTS_SELECTION,
  type DocumentSelection,
  folderDisplayLabel,
  folderSelection,
  UNFILED_SELECTION,
} from '../documentModel';
import { buildFolderTree, type FolderNode } from '../wikiModel';

interface DocumentFolderTreeProps {
  folders: DocumentFolderVO[];
  loading?: boolean;
  error?: boolean;
  selected: DocumentSelection;
  allCount?: number;
  unfiledCount?: number;
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  onRetry?: () => void;
  onSelect: (selection: DocumentSelection) => void;
  onCreateFolder: (parentId: number | null) => void;
  onRenameFolder: (folder: DocumentFolderVO) => void;
  onMoveFolder: (folder: DocumentFolderVO) => void;
  onDeleteFolder: (folder: DocumentFolderVO) => void;
}

export function DocumentFolderTree(props: DocumentFolderTreeProps) {
  const intl = useIntl();
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(
    () => new Set<number>(),
  );
  const tree = useMemo(() => buildFolderTree(props.folders), [props.folders]);
  const systemRoots = useMemo(
    () => tree.filter((node) => Boolean(node.systemKey)),
    [tree],
  );
  const userRoots = useMemo(
    () => tree.filter((node) => !node.systemKey),
    [tree],
  );
  const systemRootLabel = intl.formatMessage({
    id: 'documents.folder.instanceRoot',
  });

  const toggleCollapsed = (folderId: number) => {
    setCollapsedIds((previous) => {
      const next = new Set(previous);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const renderNode = (
    node: FolderNode,
    depth: number,
    systemBranch: boolean,
  ) => {
    const hasChildren = node.children.length > 0;
    const collapsed = collapsedIds.has(node.id);
    const system = systemBranch || Boolean(node.systemKey);
    const active =
      props.selected.type === 'folder' && props.selected.folderId === node.id;
    const label = folderDisplayLabel(node, systemRootLabel);
    const expandLabel = intl.formatMessage({
      id: collapsed ? 'documents.folder.expand' : 'documents.folder.collapse',
    });
    return (
      <div className="doc-tree-branch" key={node.id}>
        <div
          className={`doc-tree-row ${active ? 'active' : ''} ${
            system ? 'is-system' : ''
          }`}
          style={{ paddingLeft: 8 + depth * 14 }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="doc-tree-toggle"
              aria-label={expandLabel}
              title={expandLabel}
              aria-expanded={!collapsed}
              onClick={() => toggleCollapsed(node.id)}
            >
              {collapsed ? <RightOutlined /> : <DownOutlined />}
            </button>
          ) : (
            <span className="doc-tree-toggle-spacer" />
          )}
          <button
            type="button"
            className="doc-tree-label"
            title={label}
            onClick={() => props.onSelect(folderSelection(node.id))}
          >
            <FolderOutlined />
            <span className="doc-tree-name">{label}</span>
          </button>
          <span className="doc-tree-count">{node.documentCount ?? 0}</span>
          {!system ? (
            <span className="doc-tree-actions">
              {props.canCreate ? (
                <button
                  type="button"
                  className="doc-tree-action"
                  aria-label={intl.formatMessage(
                    { id: 'documents.folder.createSubfolderNamed' },
                    { name: label },
                  )}
                  title={intl.formatMessage(
                    { id: 'documents.folder.createSubfolderNamed' },
                    { name: label },
                  )}
                  onClick={() => props.onCreateFolder(node.id)}
                >
                  <FolderAddOutlined />
                </button>
              ) : null}
              {props.canUpdate ? (
                <>
                  <button
                    type="button"
                    className="doc-tree-action"
                    aria-label={intl.formatMessage(
                      { id: 'documents.folder.renameNamed' },
                      { name: label },
                    )}
                    title={intl.formatMessage(
                      { id: 'documents.folder.renameNamed' },
                      { name: label },
                    )}
                    onClick={() => props.onRenameFolder(node)}
                  >
                    <EditOutlined />
                  </button>
                  <button
                    type="button"
                    className="doc-tree-action"
                    aria-label={intl.formatMessage(
                      { id: 'documents.folder.moveNamed' },
                      { name: label },
                    )}
                    title={intl.formatMessage(
                      { id: 'documents.folder.moveNamed' },
                      { name: label },
                    )}
                    onClick={() => props.onMoveFolder(node)}
                  >
                    <SwapOutlined />
                  </button>
                </>
              ) : null}
              {props.canDelete ? (
                <button
                  type="button"
                  className="doc-tree-action danger"
                  aria-label={intl.formatMessage(
                    { id: 'documents.folder.deleteNamed' },
                    { name: label },
                  )}
                  title={intl.formatMessage(
                    { id: 'documents.folder.deleteNamed' },
                    { name: label },
                  )}
                  onClick={() => props.onDeleteFolder(node)}
                >
                  <DeleteOutlined />
                </button>
              ) : null}
            </span>
          ) : null}
        </div>
        {hasChildren && !collapsed ? (
          <div className="doc-tree-children">
            {node.children.map((child) => renderNode(child, depth + 1, system))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <aside className="doc-folder-tree">
      <div className="doc-tree-section">
        <button
          type="button"
          className={`doc-tree-row doc-tree-root ${
            props.selected.type === 'all' ? 'active' : ''
          }`}
          onClick={() => props.onSelect(ALL_DOCUMENTS_SELECTION)}
        >
          <span className="doc-tree-root-icon">
            <FileTextOutlined />
          </span>
          <span className="doc-tree-name">
            {intl.formatMessage({ id: 'documents.folder.all' })}
          </span>
          {typeof props.allCount === 'number' ? (
            <span className="doc-tree-count">{props.allCount}</span>
          ) : null}
        </button>
        <button
          type="button"
          className={`doc-tree-row doc-tree-root ${
            props.selected.type === 'unfiled' ? 'active' : ''
          }`}
          onClick={() => props.onSelect(UNFILED_SELECTION)}
        >
          <span className="doc-tree-root-icon">
            <FolderOpenOutlined />
          </span>
          <span className="doc-tree-name">
            {intl.formatMessage({ id: 'documents.folder.unfiled' })}
          </span>
          {typeof props.unfiledCount === 'number' ? (
            <span className="doc-tree-count">{props.unfiledCount}</span>
          ) : null}
        </button>
      </div>
      {props.error ? (
        <div className="doc-tree-state">
          <span>
            {intl.formatMessage({ id: 'documents.folder.loadFailed' })}
          </span>
          {props.onRetry ? (
            <Button size="small" onClick={props.onRetry}>
              {intl.formatMessage({ id: 'common.retry' })}
            </Button>
          ) : null}
        </div>
      ) : props.loading ? (
        <div className="doc-tree-state">
          <span className="doc-spinner" aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'common.loading' })}</span>
        </div>
      ) : (
        <>
          {systemRoots.length ? (
            <div className="doc-tree-section">
              {systemRoots.map((root) => renderNode(root, 0, true))}
            </div>
          ) : null}
          {userRoots.length ? (
            <div className="doc-tree-section">
              {userRoots.map((root) => renderNode(root, 0, false))}
            </div>
          ) : null}
        </>
      )}
    </aside>
  );
}
