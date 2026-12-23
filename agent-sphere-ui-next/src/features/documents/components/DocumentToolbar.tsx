import {
  FolderAddOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Input } from 'antd';

interface DocumentToolbarProps {
  keyword: string;
  onKeywordChange: (value: string) => void;
  refreshing?: boolean;
  onRefresh: () => void;
  canCreateFolder: boolean;
  onCreateFolder: () => void;
}

export function DocumentToolbar({
  keyword,
  onKeywordChange,
  refreshing = false,
  onRefresh,
  canCreateFolder,
  onCreateFolder,
}: DocumentToolbarProps) {
  const intl = useIntl();
  const searchLabel = intl.formatMessage({
    id: 'documents.searchPlaceholder',
  });
  return (
    <div className="doc-toolbar">
      <Input
        allowClear
        className="doc-search-input"
        value={keyword}
        prefix={<SearchOutlined />}
        placeholder={searchLabel}
        aria-label={searchLabel}
        onChange={(event) => onKeywordChange(event.target.value)}
      />
      <Button
        icon={<ReloadOutlined />}
        loading={refreshing}
        onClick={onRefresh}
      >
        {intl.formatMessage({ id: 'common.refresh' })}
      </Button>
      <Button
        type="primary"
        icon={<FolderAddOutlined />}
        disabled={!canCreateFolder}
        onClick={onCreateFolder}
      >
        {intl.formatMessage({ id: 'documents.folder.new' })}
      </Button>
    </div>
  );
}
