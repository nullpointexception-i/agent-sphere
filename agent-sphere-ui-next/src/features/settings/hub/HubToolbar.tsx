import { useIntl } from '@umijs/max';
import { Input, Select, Switch } from 'antd';
import { HUB_KIND_LABEL_KEYS, type HubKind } from '@/constants/status';
import {
  HUB_KIND_OPTIONS,
  HUB_SCOPE_FILTER_LABEL_KEYS,
  HUB_SCOPE_FILTER_OPTIONS,
  type HubScopeFilter,
} from './hub.constants';

interface HubToolbarProps {
  kind: HubKind;
  scopeFilter: HubScopeFilter;
  autoUpdate: boolean;
  onKindChange: (kind: HubKind) => void;
  onScopeFilterChange: (scopeFilter: HubScopeFilter) => void;
  onAutoUpdateChange: (autoUpdate: boolean) => void;
  onSearch: (keyword: string) => void;
}

export function HubToolbar({
  kind,
  scopeFilter,
  autoUpdate,
  onKindChange,
  onScopeFilterChange,
  onAutoUpdateChange,
  onSearch,
}: HubToolbarProps) {
  const intl = useIntl();
  return (
    <div className="section-title">
      <div className="pill-tabs">
        {HUB_KIND_OPTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className={kind === item ? 'active' : ''}
            onClick={() => onKindChange(item)}
          >
            {intl.formatMessage({ id: HUB_KIND_LABEL_KEYS[item] })}
          </button>
        ))}
      </div>
      <div className="inline-actions">
        <span className="faint inline-switch-label">
          {intl.formatMessage({ id: 'hub.installWithAutoUpdate' })}
          <Switch
            size="small"
            checked={autoUpdate}
            onChange={onAutoUpdateChange}
          />
        </span>
        <Select
          size="small"
          style={{ width: 150 }}
          value={scopeFilter}
          onChange={onScopeFilterChange}
          options={HUB_SCOPE_FILTER_OPTIONS.map((item) => ({
            value: item,
            label: intl.formatMessage({
              id: HUB_SCOPE_FILTER_LABEL_KEYS[item],
            }),
          }))}
        />
        <Input.Search
          size="small"
          allowClear
          style={{ width: 180 }}
          placeholder={intl.formatMessage({ id: 'common.search' })}
          onSearch={(value) => onSearch(value)}
        />
      </div>
    </div>
  );
}
