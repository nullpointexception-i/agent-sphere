import {
  DownOutlined,
  FileOutlined,
  FolderOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { getIntl } from '@umijs/max';
import { Empty, Input } from 'antd';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import type {
  DesktopBridge,
  DesktopBridgeDirectoryEntry,
  DesktopBridgeTab,
} from '@/utils/desktopBridge';
import { DESKTOP_SHELL } from './desktopConstants';
import { LocalFileViewer } from './LocalFileViewer';

function translate(id: string): string {
  return getIntl().formatMessage({ id });
}

export function LocalDirectoryExplorer({
  tab,
  filesApi,
  onError,
}: {
  tab: DesktopBridgeTab;
  filesApi?: DesktopBridge['files'];
  onError: (error: unknown) => void;
}) {
  const directoryId = tab.directoryId;
  const [rootEntries, setRootEntries] = useState<DesktopBridgeDirectoryEntry[]>(
    [],
  );
  const [loadingRoot, setLoadingRoot] = useState(true);
  const [children, setChildren] = useState<
    Record<string, DesktopBridgeDirectoryEntry[]>
  >({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loadingPaths, setLoadingPaths] = useState<Record<string, boolean>>({});
  const [keyword, setKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<
    DesktopBridgeDirectoryEntry[]
  >([]);
  const [searching, setSearching] = useState(false);
  const searchSeqRef = useRef(0);
  const [selected, setSelected] = useState<DesktopBridgeDirectoryEntry | null>(
    null,
  );

  useEffect(() => {
    let alive = true;
    setRootEntries([]);
    setChildren({});
    setExpanded({});
    setSelected(null);
    if (!filesApi?.listDirectory || !directoryId) {
      setLoadingRoot(false);
      return;
    }
    setLoadingRoot(true);
    void filesApi
      .listDirectory(directoryId)
      .then((rows) => {
        if (alive) setRootEntries(rows || []);
      })
      .catch((error) => {
        if (alive) onError(error);
      })
      .finally(() => {
        if (alive) setLoadingRoot(false);
      });
    return () => {
      alive = false;
    };
  }, [directoryId, filesApi, onError]);

  useEffect(() => {
    const query = keyword.trim();
    const seq = ++searchSeqRef.current;
    if (!query || !filesApi?.searchDirectory || !directoryId) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      void filesApi
        .searchDirectory(directoryId, query)
        .then((rows) => {
          if (seq === searchSeqRef.current) setSearchResults(rows || []);
        })
        .catch((error) => {
          if (seq === searchSeqRef.current) onError(error);
        })
        .finally(() => {
          if (seq === searchSeqRef.current) setSearching(false);
        });
    }, DESKTOP_SHELL.DIRECTORY_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword, directoryId, filesApi, onError]);

  const loadChildren = async (path: string) => {
    if (!filesApi?.listDirectory || !directoryId || children[path]) return;
    setLoadingPaths((previous) => ({ ...previous, [path]: true }));
    try {
      const rows = await filesApi.listDirectory(directoryId, path);
      setChildren((previous) => ({ ...previous, [path]: rows || [] }));
    } catch (error) {
      onError(error);
    } finally {
      setLoadingPaths((previous) => ({ ...previous, [path]: false }));
    }
  };

  const toggleDirectory = (entry: DesktopBridgeDirectoryEntry) => {
    const next = !expanded[entry.path];
    setExpanded((previous) => ({ ...previous, [entry.path]: next }));
    if (next) void loadChildren(entry.path);
  };

  const renderEntries = (
    entries: DesktopBridgeDirectoryEntry[],
    depth: number,
  ): ReactNode =>
    entries.map((entry) => {
      const isExpanded = Boolean(expanded[entry.path]);
      const isSelected = !entry.isDirectory && selected?.path === entry.path;
      const childEntries = children[entry.path];
      return (
        <div key={entry.path}>
          <button
            type="button"
            title={entry.path}
            className={`desktop-directory-entry ${isSelected ? 'selected' : ''}`}
            style={{ '--desktop-depth': depth } as CSSProperties}
            onClick={() =>
              entry.isDirectory ? toggleDirectory(entry) : setSelected(entry)
            }
          >
            {entry.isDirectory ? (
              isExpanded ? (
                <DownOutlined className="desktop-directory-chevron" />
              ) : (
                <RightOutlined className="desktop-directory-chevron" />
              )
            ) : (
              <span className="desktop-directory-spacer" />
            )}
            {entry.isDirectory ? (
              <FolderOutlined className="desktop-directory-folder" />
            ) : (
              <FileOutlined className="desktop-directory-file" />
            )}
            <span className="desktop-directory-name">{entry.name}</span>
          </button>
          {entry.isDirectory && isExpanded ? (
            loadingPaths[entry.path] ? (
              <div
                className="desktop-directory-hint"
                style={{ '--desktop-depth': depth } as CSSProperties}
              >
                {translate('desktop.browser.localFile.loading')}
              </div>
            ) : childEntries && childEntries.length > 0 ? (
              renderEntries(childEntries, depth + 1)
            ) : (
              <div
                className="desktop-directory-hint"
                style={{ '--desktop-depth': depth } as CSSProperties}
              >
                {translate('desktop.browser.directory.empty')}
              </div>
            )
          ) : null}
        </div>
      );
    });

  const selectedTab: DesktopBridgeTab | null = selected?.fileId
    ? {
        ...tab,
        title: selected.name,
        fileId: selected.fileId,
        fileName: selected.fileName || selected.name,
        mime: selected.mime,
        size: selected.size,
        lastModified: selected.lastModified,
        fileKind: selected.fileKind,
      }
    : null;

  const directoryUnavailable = !filesApi?.listDirectory || !directoryId;
  const query = keyword.trim();

  return (
    <div className="desktop-directory">
      <div className="desktop-directory-side">
        <div className="desktop-directory-head">
          <FolderOutlined />
          <span title={tab.directoryName}>
            {tab.directoryName || translate('desktop.browser.localDirectory')}
          </span>
        </div>
        <div className="desktop-directory-filter">
          <Input
            size="small"
            allowClear
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={translate('desktop.browser.directory.filter')}
          />
        </div>
        <div className="desktop-directory-list">
          {directoryUnavailable ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={translate('desktop.browser.directory.unavailable')}
            />
          ) : query ? (
            searching ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={translate('desktop.browser.localFile.loading')}
              />
            ) : searchResults.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={translate('desktop.browser.directory.noMatches')}
              />
            ) : (
              searchResults.map((entry) => {
                const isSelected = selected?.path === entry.path;
                return (
                  <button
                    key={entry.path}
                    type="button"
                    title={entry.path}
                    className={`desktop-directory-search-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelected(entry)}
                  >
                    <FileOutlined />
                    <span className="desktop-directory-search-copy">
                      <strong>{entry.name}</strong>
                      <small>{entry.path}</small>
                    </span>
                  </button>
                );
              })
            )
          ) : loadingRoot ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={translate('desktop.browser.localFile.loading')}
            />
          ) : rootEntries.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={translate('desktop.browser.directory.empty')}
            />
          ) : (
            renderEntries(rootEntries, 0)
          )}
        </div>
      </div>

      <div className="desktop-directory-main">
        {selectedTab ? (
          <LocalFileViewer
            key={selectedTab.fileId}
            tab={selectedTab}
            filesApi={filesApi}
            onError={onError}
          />
        ) : (
          <div className="desktop-directory-empty">
            <Empty
              image={
                <FolderOutlined className="desktop-directory-empty-icon" />
              }
              description={
                <div>
                  <div className="desktop-directory-empty-title">
                    {translate('desktop.browser.directory.openFileTitle')}
                  </div>
                  <div className="desktop-directory-empty-desc">
                    {translate('desktop.browser.directory.selectFile')}
                  </div>
                </div>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
