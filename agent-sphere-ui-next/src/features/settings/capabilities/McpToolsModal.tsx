import {
  ApiOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Alert, App as AntApp, Button, Empty, Input, Modal, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';
import { DEFAULT_TOOL_ARGS } from './capabilities.constants';
import {
  type CapabilityRecord,
  formatToolSchema,
  parseToolArgs,
} from './model';

interface McpToolInfo {
  name?: string;
  description?: string;
  inputSchema?: string;
}

export interface McpToolsModalProps {
  target: CapabilityRecord | null;
  onClose: () => void;
}

export function McpToolsModal({ target, onClose }: McpToolsModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const [callTool, setCallTool] = useState<McpToolInfo | null>(null);
  const [toolArgs, setToolArgs] = useState(DEFAULT_TOOL_ARGS);
  const [toolResult, setToolResult] = useState('');
  const [toolCallError, setToolCallError] = useState('');
  const [callingTool, setCallingTool] = useState(false);
  const targetId = target?.id != null ? Number(target.id) : undefined;

  useEffect(() => {
    setCallTool(null);
    setToolArgs(DEFAULT_TOOL_ARGS);
    setToolResult('');
    setToolCallError('');
  }, [targetId]);

  const toolsQuery = useQuery({
    queryKey: settingsQueryKeys.mcpTools(tenantId, targetId),
    queryFn: () => capabilityApi.mcpTools(targetId as number),
    enabled: Boolean(targetId),
  });
  const mcpTools = (toolsQuery.data || []) as McpToolInfo[];

  const closeTools = () => {
    setCallTool(null);
    setToolArgs(DEFAULT_TOOL_ARGS);
    setToolResult('');
    setToolCallError('');
    onClose();
  };

  const closeToolCall = () => {
    setCallTool(null);
    setToolArgs(DEFAULT_TOOL_ARGS);
    setToolResult('');
    setToolCallError('');
  };

  const openToolCall = (tool: McpToolInfo) => {
    setCallTool(tool);
    setToolArgs(DEFAULT_TOOL_ARGS);
    setToolResult('');
    setToolCallError('');
  };

  const callSelectedTool = async () => {
    if (!targetId || !callTool?.name || callingTool) return;
    const parsedArgs = parseToolArgs(toolArgs);
    if (!parsedArgs) {
      const invalid = intl.formatMessage({ id: 'capabilities.argsInvalid' });
      setToolCallError(invalid);
      message.error(invalid);
      return;
    }
    setCallingTool(true);
    setToolCallError('');
    setToolResult('');
    try {
      const result = await capabilityApi.mcpCallTool(
        targetId,
        callTool.name,
        parsedArgs,
      );
      setToolResult(
        typeof result === 'string' ? result : JSON.stringify(result, null, 2),
      );
    } catch (error) {
      setToolCallError(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'capabilities.callFailed' }),
        ),
      );
    } finally {
      setCallingTool(false);
    }
  };

  const callSchema = formatToolSchema(callTool?.inputSchema);

  return (
    <>
      <Modal
        open={Boolean(target)}
        title={`${target?.name || ''} · ${intl.formatMessage({ id: 'capabilities.tools' })}`}
        onCancel={closeTools}
        footer={null}
        width={720}
        destroyOnHidden
        className="mcp-tools-modal"
      >
        <div className="mcp-tools-bar">
          <div className="mcp-tools-heading">
            <span className="mcp-tools-heading-icon">
              <ToolOutlined />
            </span>
            <div className="mcp-tools-heading-copy">
              <strong>{intl.formatMessage({ id: 'capabilities.mcpTools' })}</strong>
              <span>
                {intl.formatMessage(
                  { id: 'capabilities.toolsCount' },
                  { count: mcpTools.length },
                )}
              </span>
            </div>
          </div>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={toolsQuery.isFetching}
            onClick={() => void toolsQuery.refetch()}
          >
            {intl.formatMessage({ id: 'capabilities.toolsRefresh' })}
          </Button>
        </div>
        {toolsQuery.isLoading ? (
          <div className="mcp-tools-state">
            <Spin />
            <span>{intl.formatMessage({ id: 'capabilities.toolsLoading' })}</span>
          </div>
        ) : toolsQuery.isError ? (
          <Alert
            type="error"
            showIcon
            message={intl.formatMessage({ id: 'capabilities.toolsError' })}
            description={toErrorMessage(toolsQuery.error, '')}
            action={
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => void toolsQuery.refetch()}
              >
                {intl.formatMessage({ id: 'common.retry' })}
              </Button>
            }
          />
        ) : mcpTools.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={intl.formatMessage({ id: 'common.empty' })}
          />
        ) : (
          <div className="mcp-tool-list">
            {mcpTools.map((tool) => {
              const schema = formatToolSchema(tool?.inputSchema);
              const hasSchema = Boolean(schema && schema.trim() !== '{}');
              return (
                <article className="mcp-tool-card" key={tool?.name}>
                  <div className="mcp-tool-head">
                    <div className="mcp-tool-name">
                      <span className="mcp-tool-icon">
                        <ApiOutlined />
                      </span>
                      <strong>{tool?.name}</strong>
                    </div>
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<ThunderboltOutlined />}
                      onClick={() => openToolCall(tool)}
                    >
                      {intl.formatMessage({ id: 'capabilities.tryCall' })}
                    </Button>
                  </div>
                  {tool?.description ? (
                    <p className="mcp-tool-desc">{tool.description}</p>
                  ) : null}
                  {hasSchema ? (
                    <details className="mcp-tool-schema">
                      <summary>
                        {intl.formatMessage({ id: 'capabilities.toolSchema' })}
                      </summary>
                      <pre>{schema}</pre>
                    </details>
                  ) : (
                    <div className="mcp-tool-no-schema">
                      {intl.formatMessage({
                        id: 'capabilities.toolNoSchema',
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(callTool)}
        title={intl.formatMessage(
          { id: 'capabilities.tryCallTitle' },
          { tool: callTool?.name || '' },
        )}
        onCancel={closeToolCall}
        onOk={() => void callSelectedTool()}
        okText={intl.formatMessage({ id: 'capabilities.call' })}
        cancelText={intl.formatMessage({ id: 'common.close' })}
        confirmLoading={callingTool}
        width={620}
        destroyOnHidden
        className="mcp-tool-call-modal"
      >
        <div className="mcp-call-tool">
          <span className="mcp-tool-icon">
            <ThunderboltOutlined />
          </span>
          <div className="mcp-call-tool-copy">
            <strong>{callTool?.name}</strong>
            {callTool?.description ? <p>{callTool.description}</p> : null}
          </div>
        </div>
        {callSchema && callSchema.trim() !== '{}' ? (
          <details className="mcp-tool-schema mcp-call-schema">
            <summary>
              {intl.formatMessage({ id: 'capabilities.toolSchema' })}
            </summary>
            <pre>{callSchema}</pre>
          </details>
        ) : null}
        <div className="mcp-call-label">
          {intl.formatMessage({ id: 'capabilities.args' })}
        </div>
        <Input.TextArea
          rows={6}
          className="mono-input mcp-call-args"
          spellCheck={false}
          value={toolArgs}
          onChange={(event) => setToolArgs(event.target.value)}
        />
        {toolCallError ? (
          <Alert
            className="mcp-call-alert"
            type="error"
            showIcon
            message={toolCallError}
          />
        ) : null}
        {toolResult ? (
          <>
            <div className="mcp-call-label">
              {intl.formatMessage({ id: 'capabilities.result' })}
            </div>
            <pre className="code-output mcp-call-result">{toolResult}</pre>
          </>
        ) : null}
      </Modal>
    </>
  );
}
