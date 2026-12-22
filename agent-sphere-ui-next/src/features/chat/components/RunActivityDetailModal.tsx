import {
  ApartmentOutlined,
  CheckOutlined,
  CodeOutlined,
  CopyOutlined,
  FileTextOutlined,
  ThunderboltOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Modal } from 'antd';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { JsonTreeView } from '@/components/ui/JsonTreeView';
import { TagPill } from '@/components/ui/TagPill';
import { TIMING } from '@/constants/timing';
import { TOOL_STATUS_LABEL_KEYS } from '@/features/chat/constants';
import { localizedToolName } from '@/features/chat/model';
import {
  formatActivityDuration,
  isLlmActivity,
  prettyActivityBody,
  toolStatusTone,
} from '@/features/chat/runModel';
import { copyPlainText } from '@/utils/clipboard';
import { formatDateTime, formatTokens } from '@/utils/format';

const JSON_TOKEN_PATTERN =
  /("(?:\\.|[^"\\])*")([ \t]*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

function isJsonText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

function renderJsonLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = new RegExp(JSON_TOKEN_PATTERN.source, 'g');
  let lastIndex = 0;
  for (;;) {
    const match = pattern.exec(line);
    if (!match) break;
    if (match.index > lastIndex) {
      nodes.push(
        <span key={`plain-${nodes.length}`}>
          {line.slice(lastIndex, match.index)}
        </span>,
      );
    }
    if (match[1]) {
      const colon = match[2] ?? '';
      nodes.push(
        <span
          key={`string-${nodes.length}`}
          className={colon ? 'run-detail-token-key' : 'run-detail-token-string'}
        >
          {match[1]}
          {colon}
        </span>,
      );
    } else if (match[3]) {
      nodes.push(
        <span
          key={`literal-${nodes.length}`}
          className="run-detail-token-literal"
        >
          {match[3]}
        </span>,
      );
    } else {
      nodes.push(
        <span
          key={`number-${nodes.length}`}
          className="run-detail-token-number"
        >
          {match[0]}
        </span>,
      );
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < line.length) {
    nodes.push(
      <span key={`tail-${nodes.length}`}>{line.slice(lastIndex)}</span>,
    );
  }
  return nodes;
}

function renderJsonLines(text: string): ReactNode[] {
  const lines: ReactNode[] = [];
  for (const line of text.split('\n')) {
    lines.push(
      <span key={`line-${lines.length}`} className="run-detail-code-line">
        {line.length ? renderJsonLine(line) : ' '}
      </span>,
    );
  }
  return lines;
}

interface RunDetailSectionProps {
  id: string;
  label: string;
  rawValue: unknown;
  copied: boolean;
  error?: boolean;
  onCopy: (id: string, text: string) => void;
}

function RunDetailSection(props: RunDetailSectionProps) {
  const intl = useIntl();
  const [viewMode, setViewMode] = useState<'tree' | 'raw'>('tree');
  const text = prettyActivityBody(props.rawValue);
  const copyable = text !== '-';
  const parsedJson = useMemo(() => {
    if (!isJsonText(text)) return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }, [text]);
  const isJson = parsedJson !== undefined;
  const showTree = isJson && viewMode === 'tree';
  const copyLabel = intl.formatMessage({
    id: props.copied ? 'chat.copied' : 'chat.copy',
  });

  useEffect(() => {
    setViewMode('tree');
  }, [text]);

  return (
    <section
      className={`run-detail-section ${props.error ? 'run-detail-error' : ''}`}
    >
      <div className="run-detail-section-head">
        <div className="run-detail-label">{props.label}</div>
        <div className="run-detail-section-actions">
          {isJson ? (
            <div className="run-detail-view-switch">
              <button
                type="button"
                className={`run-detail-view-btn ${
                  viewMode === 'tree' ? 'active' : ''
                }`}
                aria-pressed={viewMode === 'tree'}
                onClick={() => setViewMode('tree')}
              >
                <ApartmentOutlined />
                <span>
                  {intl.formatMessage({ id: 'chat.runDetailJsonTree' })}
                </span>
              </button>
              <button
                type="button"
                className={`run-detail-view-btn ${
                  viewMode === 'raw' ? 'active' : ''
                }`}
                aria-pressed={viewMode === 'raw'}
                onClick={() => setViewMode('raw')}
              >
                <CodeOutlined />
                <span>
                  {intl.formatMessage({ id: 'chat.runDetailJsonRaw' })}
                </span>
              </button>
            </div>
          ) : null}
          {copyable ? (
            <button
              type="button"
              className={`run-detail-copy ${props.copied ? 'copied' : ''}`}
              title={copyLabel}
              aria-label={copyLabel}
              onClick={() => props.onCopy(props.id, text)}
            >
              {props.copied ? <CheckOutlined /> : <CopyOutlined />}
              <span>{copyLabel}</span>
            </button>
          ) : null}
        </div>
      </div>
      {showTree ? (
        <div className="run-detail-pre run-detail-json-tree">
          <JsonTreeView value={parsedJson} />
        </div>
      ) : (
        <pre className={`run-detail-pre ${isJson ? 'run-detail-json' : ''}`}>
          {isJson ? renderJsonLines(text) : text}
        </pre>
      )}
    </section>
  );
}

interface RunActivityDetailModalProps {
  record: any;
  onClose: () => void;
}

export function RunActivityDetailModal(props: RunActivityDetailModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [copiedId, setCopiedId] = useState<string | undefined>(undefined);
  const copyTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const record = props.record;
  if (!record) return null;

  const isLlm = isLlmActivity(record);
  const toolLabel = isLlm
    ? record.interactionType || '-'
    : localizedToolName(intl.locale, {
        displayNameCn: record.displayNameCn,
        displayNameEn: record.displayNameEn,
        toolName: record.toolName,
      }) ||
      record.toolName ||
      '-';
  const statusLabel = isLlm
    ? intl.formatMessage({
        id: record.success ? 'chat.runActivityOk' : 'chat.runActivityFail',
      })
    : (() => {
        const key =
          TOOL_STATUS_LABEL_KEYS[String(record.toolStatus || '').toUpperCase()];
        return key ? intl.formatMessage({ id: key }) : record.toolStatus || '-';
      })();
  const statusTone = isLlm
    ? record.success
      ? 'green'
      : 'red'
    : toolStatusTone(record.toolStatus);
  const errorMessage = isLlm ? record.llmErrorMessage : record.toolErrorMessage;
  const durationText = formatActivityDuration(record.durationMs);
  const hasDuration = durationText !== '-';
  const hasUsage =
    isLlm &&
    (record.totalTokens != null ||
      record.promptTokens != null ||
      record.completionTokens != null ||
      record.cacheHitTokens != null ||
      record.cacheMissTokens != null);

  const usageStats: Array<{
    key: string;
    labelId: string;
    tokens: number;
    accent?: boolean;
  }> = [];
  if (hasUsage) {
    if (record.promptTokens != null) {
      usageStats.push({
        key: 'prompt',
        labelId: 'chat.prompt',
        tokens: Number(record.promptTokens),
      });
    }
    if (record.completionTokens != null) {
      usageStats.push({
        key: 'completion',
        labelId: 'chat.completion',
        tokens: Number(record.completionTokens),
      });
    }
    if (record.totalTokens != null) {
      usageStats.push({
        key: 'total',
        labelId: 'chat.total',
        tokens: Number(record.totalTokens),
        accent: true,
      });
    }
    if (record.cacheHitTokens != null) {
      usageStats.push({
        key: 'cacheHit',
        labelId: 'chat.runDetailCacheHit',
        tokens: Number(record.cacheHitTokens),
      });
    }
    if (record.cacheMissTokens != null) {
      usageStats.push({
        key: 'cacheMiss',
        labelId: 'chat.runDetailCacheMiss',
        tokens: Number(record.cacheMissTokens),
      });
    }
  }

  const handleCopy = async (id: string, text: string) => {
    try {
      await copyPlainText(text);
      setCopiedId(id);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId(undefined);
      }, TIMING.COPY_RESET_MS);
    } catch {
      message.error(intl.formatMessage({ id: 'chat.copyFailed' }));
    }
  };

  return (
    <Modal
      open
      centered
      onCancel={props.onClose}
      footer={null}
      width={780}
      className="run-detail-modal"
      title={
        <div className="run-detail-modal-title">
          <span className="run-detail-modal-title-icon">
            <FileTextOutlined />
          </span>
          <span>{intl.formatMessage({ id: 'chat.runDetailTitle' })}</span>
        </div>
      }
    >
      <div className="run-detail">
        <div className="run-detail-summary">
          <div className="run-detail-identity">
            <span className={`run-detail-kind-icon ${isLlm ? 'llm' : 'tool'}`}>
              {isLlm ? <ThunderboltOutlined /> : <ToolOutlined />}
            </span>
            <div className="run-detail-identity-copy">
              <span className="run-detail-eyebrow">
                {intl.formatMessage({ id: 'chat.runDetailType' })}
              </span>
              <strong>{toolLabel}</strong>
            </div>
          </div>
          <div className="run-detail-facts">
            <div className="run-detail-fact">
              <span>{intl.formatMessage({ id: 'chat.runDetailStatus' })}</span>
              <TagPill tone={statusTone}>{statusLabel}</TagPill>
            </div>
            {record.createdAt ? (
              <div className="run-detail-fact">
                <span>{intl.formatMessage({ id: 'chat.runCreatedAt' })}</span>
                <strong>{formatDateTime(record.createdAt)}</strong>
              </div>
            ) : null}
            {hasDuration ? (
              <div className="run-detail-fact">
                <span>
                  {intl.formatMessage({ id: 'chat.runActivityDuration' })}
                </span>
                <strong>{durationText}</strong>
              </div>
            ) : null}
            {isLlm && record.modelName ? (
              <div className="run-detail-fact">
                <span>
                  {intl.formatMessage({ id: 'chat.runActivityModel' })}
                </span>
                <strong>{record.modelName}</strong>
              </div>
            ) : null}
          </div>
        </div>
        {usageStats.length ? (
          <div className="run-detail-stats">
            {usageStats.map((stat) => (
              <div
                key={stat.key}
                className={`run-detail-stat ${stat.accent ? 'accent' : ''}`}
              >
                <span>{intl.formatMessage({ id: stat.labelId })}</span>
                <strong>{formatTokens(stat.tokens)}</strong>
              </div>
            ))}
          </div>
        ) : null}
        {isLlm ? (
          <>
            <RunDetailSection
              id="request"
              label={intl.formatMessage({ id: 'chat.runDetailRequestBody' })}
              rawValue={record.requestBody}
              copied={copiedId === 'request'}
              onCopy={(id, text) => void handleCopy(id, text)}
            />
            <RunDetailSection
              id="response"
              label={intl.formatMessage({ id: 'chat.runDetailResponseBody' })}
              rawValue={record.responseBody}
              copied={copiedId === 'response'}
              onCopy={(id, text) => void handleCopy(id, text)}
            />
          </>
        ) : (
          <>
            <RunDetailSection
              id="arguments"
              label={intl.formatMessage({ id: 'chat.toolArguments' })}
              rawValue={record.argumentsJson}
              copied={copiedId === 'arguments'}
              onCopy={(id, text) => void handleCopy(id, text)}
            />
            {record.artifact ? (
              <RunDetailSection
                id="artifact"
                label={intl.formatMessage({ id: 'chat.toolResult' })}
                rawValue={record.artifact}
                copied={copiedId === 'artifact'}
                onCopy={(id, text) => void handleCopy(id, text)}
              />
            ) : null}
          </>
        )}
        {errorMessage ? (
          <RunDetailSection
            id="error"
            label={intl.formatMessage({ id: 'chat.runDetailError' })}
            rawValue={errorMessage}
            copied={copiedId === 'error'}
            error
            onCopy={(id, text) => void handleCopy(id, text)}
          />
        ) : null}
      </div>
    </Modal>
  );
}
