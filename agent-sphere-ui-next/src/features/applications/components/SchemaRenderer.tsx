import { useIntl } from '@umijs/max';
import { Empty, Table, Tag, Typography } from 'antd';
import { type ReactNode, useEffect, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { SCHEMA_DATA_SOURCE } from '@/constants/status';
import { applicationApi } from '@/services/agentSphere/applications';

interface SchemaNode {
  component?: string;
  props?: Record<string, any>;
  children?: SchemaNode[];
}

interface SchemaDataSource {
  type?: string;
  applicationId?: number;
  sceneId?: number;
  pageSize?: number;
}

const ALLOWED_COMPONENTS = new Set([
  'PageHeader',
  'Section',
  'StatCard',
  'DataTable',
  'EmptyState',
  'Markdown',
  'Tag',
  'Divider',
]);

export function SchemaRenderer({ schema }: { schema?: SchemaNode | null }) {
  const intl = useIntl();
  if (!schema?.component) {
    return (
      <Empty description={intl.formatMessage({ id: 'apps.schemaEmpty' })} />
    );
  }
  return <Node node={schema} />;
}

function Node({ node }: { node: SchemaNode }): ReactNode {
  const intl = useIntl();
  const dataSource: SchemaDataSource | undefined = node.props?.dataSource;
  const [rows, setRows] = useState<any[]>(node.props?.rows || []);
  useEffect(() => {
    if (
      dataSource?.type !== SCHEMA_DATA_SOURCE.APPLICATION_RUNS ||
      !dataSource.applicationId
    ) {
      return;
    }
    applicationApi
      .runs({
        applicationId: dataSource.applicationId,
        sceneId: dataSource.sceneId,
        page: 1,
        pageSize: dataSource.pageSize || 20,
      })
      .then((page) => setRows(page.records || []))
      .catch(() => setRows([]));
  }, [
    dataSource?.type,
    dataSource?.applicationId,
    dataSource?.sceneId,
    dataSource?.pageSize,
  ]);
  const component = node.component || '';
  if (!ALLOWED_COMPONENTS.has(component)) {
    return (
      <div className="app-schema-unsupported">
        {intl.formatMessage({ id: 'apps.unsupportedComponent' }, { component })}
      </div>
    );
  }
  const props = node.props || {};
  const children = node.children?.map((child) => (
    <Node
      key={String(
        child.props?.key ?? child.props?.id ?? child.component ?? 'node',
      )}
      node={child}
    />
  ));
  switch (component) {
    case 'PageHeader':
      return (
        <div className="app-schema-page-head">
          <Typography.Title level={4} style={{ margin: 0 }}>
            {props.title}
          </Typography.Title>
          {props.description ? (
            <Typography.Text type="secondary">
              {props.description}
            </Typography.Text>
          ) : null}
        </div>
      );
    case 'Section':
      return (
        <section className="app-schema-section">
          {props.title ? (
            <Typography.Title level={5}>{props.title}</Typography.Title>
          ) : null}
          {children}
        </section>
      );
    case 'StatCard':
      return (
        <div className="app-schema-stat">
          <div className="app-schema-stat-label">{props.label}</div>
          <div className="app-schema-stat-value">{props.value}</div>
        </div>
      );
    case 'DataTable':
      return (
        <Table
          size="small"
          pagination={false}
          rowKey={props.rowKey || 'id'}
          columns={(props.columns || []).map((column: any) => ({
            title: column.title,
            dataIndex: column.dataIndex,
            key: column.key || column.dataIndex,
          }))}
          dataSource={rows}
        />
      );
    case 'EmptyState':
      return <Empty description={props.description} />;
    case 'Markdown':
      return <Markdown text={String(props.text || '')} />;
    case 'Tag':
      return <Tag>{props.text}</Tag>;
    case 'Divider':
      return <hr className="app-schema-divider" />;
    default:
      return children;
  }
}
