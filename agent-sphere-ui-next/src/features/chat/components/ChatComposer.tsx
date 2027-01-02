import {
  ArrowUpOutlined,
  CheckOutlined,
  CloseOutlined,
  DownOutlined,
  PlusOutlined,
  SlidersOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Popover, Select, Spin } from 'antd';
import {
  type ClipboardEvent,
  type KeyboardEvent,
  useRef,
  useState,
} from 'react';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { WorkingIndicator } from '@/components/ui/WorkingIndicator';
import {
  ACTIVE_INPUT_MODE,
  type ActiveInputMode,
  RUN_MODE,
  type RunMode,
} from '@/constants/status';
import {
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_MESSAGE_MAX_LENGTH,
} from '@/features/chat/constants';
import {
  type ComposerAttachment,
  deviceSelectValue,
  isEnglishLocale,
  parseDeviceSelectValue,
  type SelectOption,
} from '@/features/chat/model';
import { groupOptionsByProvider } from '@/utils/optionGroups';

export type { ComposerAttachment };

interface ChatComposerProps {
  input: string;
  onInputChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  attachments: ComposerAttachment[];
  uploading: boolean;
  onPickFile: (file: File) => void;
  onPasteFiles?: (files: File[]) => void;
  onRemoveAttachment: (fileKey: string) => void;
  modelRouteId?: number;
  modelOptions: SelectOption[];
  hideModelSelector?: boolean;
  onModelChange: (value: number) => void;
  reasoningSupported: boolean;
  reasoningPending?: boolean;
  reasoningRunning: boolean;
  reasoningEffort?: string;
  reasoningOptions: SelectOption[];
  onReasoningChange: (value: string) => void;
  runMode: RunMode;
  onRunModeChange: (value: RunMode) => void;
  activeInputMode: string;
  effectiveActiveInputMode: ActiveInputMode;
  onActiveInputModeChange: (value: string) => void;
  deviceConnectionId?: number;
  deviceOptions: SelectOption[];
  onDeviceConnectionChange: (value?: number) => void;
  readOnly: boolean;
  sendBlocked: boolean;
  working?: boolean;
  onSend: () => void;
  onStop?: () => void;
}

const RUN_MODE_OPTIONS = [
  { value: RUN_MODE.WRITE, labelId: 'chat.runModeWrite' },
  { value: RUN_MODE.READ_ONLY, labelId: 'chat.runModeReadOnly' },
] as const;

const ACTIVE_INPUT_OPTIONS = [
  { value: '', labelId: 'chat.activeInputModeInherit' },
  { value: ACTIVE_INPUT_MODE.APPEND, labelId: 'chat.activeInputModeAppend' },
  {
    value: ACTIVE_INPUT_MODE.INTERRUPT,
    labelId: 'chat.activeInputModeInterrupt',
  },
] as const;

export function ChatComposer(props: ChatComposerProps) {
  const intl = useIntl();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [modelOpen, setModelOpen] = useState(false);
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [previewFileKey, setPreviewFileKey] = useState<string>();
  const controlsDisabled = props.readOnly || props.sendBlocked;
  const previewAttachment = previewFileKey
    ? props.attachments.find((file) => file.fileKey === previewFileKey)
    : undefined;
  const canSend =
    (props.input.trim().length > 0 || props.attachments.length > 0) &&
    !props.uploading &&
    !controlsDisabled;
  const compactRunControls = isEnglishLocale(intl.locale);
  const composerClassName = `composer ${compactRunControls ? 'composer-compact' : ''}`;
  const placeholderId = props.readOnly
    ? 'chat.placeholderReadOnly'
    : props.sendBlocked
      ? 'chat.placeholderBlockedPending'
      : 'chat.placeholder';

  const activeModeLabel = (value: string): string => {
    const option = ACTIVE_INPUT_OPTIONS.find((item) => item.value === value);
    if (!option) return '';
    if (option.value === '') {
      return intl.formatMessage(
        { id: option.labelId },
        {
          mode: intl.formatMessage({
            id:
              props.effectiveActiveInputMode === ACTIVE_INPUT_MODE.INTERRUPT
                ? 'chat.activeInputModeInterrupt'
                : 'chat.activeInputModeAppend',
          }),
        },
      );
    }
    return intl.formatMessage({ id: option.labelId });
  };

  const activeInputOptions = ACTIVE_INPUT_OPTIONS.map((option) => ({
    value: option.value,
    label: activeModeLabel(option.value),
  }));
  const selectedModel = props.modelOptions.find(
    (option) => String(option.value) === String(props.modelRouteId),
  );
  const selectedReasoning = props.reasoningOptions.find(
    (option) => String(option.value) === String(props.reasoningEffort),
  );
  const reasoningDisabled =
    controlsDisabled ||
    !props.reasoningSupported ||
    Boolean(props.reasoningPending) ||
    props.reasoningRunning;

  const handleComposerPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (controlsDisabled) return;
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const files: File[] = [];
    if (clipboard.files?.length) {
      for (const file of Array.from(clipboard.files)) files.push(file);
    }
    if (!files.length && clipboard.items?.length) {
      for (const item of Array.from(clipboard.items)) {
        if (item.kind !== 'file') continue;
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (!files.length) return;
    event.preventDefault();
    if (props.onPasteFiles) {
      props.onPasteFiles(files);
    } else {
      for (const file of files) props.onPickFile(file);
    }
  };
  const modelGroups = props.modelOptions.some((option) => option.providerName)
    ? groupOptionsByProvider(
        props.modelOptions,
        intl.formatMessage({ id: 'models.unknownProvider' }),
      )
    : [{ label: '', options: props.modelOptions }];
  const modelPopover = (
    <div className="composer-pop">
      <div className="composer-pop-head">
        {intl.formatMessage({ id: 'chat.modelMenuTitle' })}
      </div>
      {props.modelOptions.length ? (
        modelGroups.map((group) => (
          <div className="composer-pop-group" key={group.label || 'models'}>
            {group.label ? (
              <div className="composer-pop-group-label">{group.label}</div>
            ) : null}
            {group.options.map((option) => {
              const active =
                String(option.value) === String(props.modelRouteId);
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  disabled={option.disabled}
                  className={`composer-pop-item ${active ? 'active' : ''}`}
                  onClick={() => {
                    const next = Number(option.value);
                    if (Number.isFinite(next)) props.onModelChange(next);
                    setModelOpen(false);
                  }}
                >
                  <span className="composer-pop-dot" />
                  <span className="composer-pop-copy">
                    <strong>{option.modelName || option.label}</strong>
                  </span>
                  {active ? (
                    <span className="composer-pop-check">
                      <CheckOutlined />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'chat.noModelConfigured' })}
        </div>
      )}
    </div>
  );
  const reasoningPopover = (
    <div className="composer-pop">
      <div className="composer-pop-head">
        {intl.formatMessage({ id: 'chat.reasoning' })}
      </div>
      {props.reasoningOptions.map((option) => {
        const active = String(option.value) === String(props.reasoningEffort);
        return (
          <button
            key={String(option.value)}
            type="button"
            disabled={option.disabled}
            className={`composer-pop-item ${active ? 'active' : ''}`}
            onClick={() => {
              props.onReasoningChange(String(option.value));
              setReasoningOpen(false);
            }}
          >
            <span className="composer-pop-dot" />
            <span className="composer-pop-copy">
              <strong>{option.label}</strong>
            </span>
            {active ? (
              <span className="composer-pop-check">
                <CheckOutlined />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  const runInline = (
    <div className="composer-run-inline">
      <div className="run-seg">
        {RUN_MODE_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={controlsDisabled}
            className={props.runMode === option.value ? 'active' : ''}
            onClick={() => props.onRunModeChange(option.value)}
          >
            {intl.formatMessage({ id: option.labelId })}
          </button>
        ))}
      </div>
      <Select
        size="small"
        variant="borderless"
        className="run-policy"
        popupMatchSelectWidth={false}
        disabled={controlsDisabled}
        value={props.activeInputMode}
        onChange={(value) => props.onActiveInputModeChange(String(value ?? ''))}
        options={activeInputOptions}
      />
      <Select
        size="small"
        variant="borderless"
        className="run-device"
        popupMatchSelectWidth={false}
        disabled={controlsDisabled}
        value={deviceSelectValue(props.deviceConnectionId)}
        onChange={(value) =>
          props.onDeviceConnectionChange(parseDeviceSelectValue(value))
        }
        options={props.deviceOptions}
        placeholder={intl.formatMessage({ id: 'chat.deviceConnection' })}
      />
    </div>
  );

  const runMore = (
    <div className="run-more-panel">
      <div>
        <div className="field-label">
          {intl.formatMessage({ id: 'chat.runMode' })}
        </div>
        <div className="run-seg" style={{ width: '100%' }}>
          {RUN_MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={controlsDisabled}
              className={props.runMode === option.value ? 'active' : ''}
              onClick={() => props.onRunModeChange(option.value)}
            >
              {intl.formatMessage({ id: option.labelId })}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="field-label">
          {intl.formatMessage({ id: 'chat.activeInputMode' })}
        </div>
        <Select
          size="small"
          style={{ width: '100%' }}
          disabled={controlsDisabled}
          value={props.activeInputMode}
          onChange={(value) =>
            props.onActiveInputModeChange(String(value ?? ''))
          }
          options={activeInputOptions}
        />
      </div>
      <div>
        <div className="field-label">
          {intl.formatMessage({ id: 'chat.deviceConnection' })}
        </div>
        <Select
          size="small"
          style={{ width: '100%' }}
          disabled={controlsDisabled}
          value={deviceSelectValue(props.deviceConnectionId)}
          onChange={(value) =>
            props.onDeviceConnectionChange(parseDeviceSelectValue(value))
          }
          options={props.deviceOptions}
        />
      </div>
    </div>
  );

  return (
    <div className="composer-dock">
      <ImageLightbox
        open={Boolean(previewAttachment?.previewUrl)}
        src={previewAttachment?.previewUrl}
        alt={
          previewAttachment?.name ||
          intl.formatMessage({ id: 'chat.attachment' })
        }
        onClose={() => setPreviewFileKey(undefined)}
      />
      {props.working ? (
        <div className="composer-working-status" role="status">
          <WorkingIndicator />
          <span>{intl.formatMessage({ id: 'chat.working' })}</span>
          {props.onStop ? (
            <button
              type="button"
              className="composer-working-stop"
              onClick={props.onStop}
              title={intl.formatMessage({ id: 'chat.stop' })}
              aria-label={intl.formatMessage({ id: 'chat.stop' })}
            >
              <StopOutlined />
            </button>
          ) : null}
        </div>
      ) : null}
      <div className={composerClassName}>
        {props.attachments.length || props.uploading ? (
          <div className="composer-attachments">
            {props.attachments.map((file) => (
              <span className="attachment-chip" key={file.fileKey}>
                {file.previewUrl ? (
                  <button
                    type="button"
                    className="attachment-chip-preview-btn"
                    title={intl.formatMessage({ id: 'chat.viewImage' })}
                    aria-label={intl.formatMessage({ id: 'chat.viewImage' })}
                    onClick={() => setPreviewFileKey(file.fileKey)}
                  >
                    <img
                      className="attachment-chip-preview"
                      src={file.previewUrl}
                      alt={intl.formatMessage({ id: 'chat.attachment' })}
                    />
                  </button>
                ) : null}
                <span className="attachment-chip-name">{file.name}</span>
                <button
                  type="button"
                  disabled={controlsDisabled}
                  className="attachment-chip-remove"
                  onClick={() => props.onRemoveAttachment(file.fileKey)}
                  aria-label={intl.formatMessage({
                    id: 'chat.removeAttachment',
                  })}
                >
                  <CloseOutlined />
                </button>
              </span>
            ))}
            {props.uploading ? (
              <span className="attachment-chip">
                <Spin size="small" />
                <span>{intl.formatMessage({ id: 'chat.uploading' })}</span>
              </span>
            ) : null}
          </div>
        ) : null}
        <textarea
          id="chatInput"
          placeholder={intl.formatMessage({ id: placeholderId })}
          spellCheck={false}
          maxLength={CHAT_MESSAGE_MAX_LENGTH}
          disabled={controlsDisabled}
          value={props.input}
          onChange={(event) => props.onInputChange(event.target.value)}
          onKeyDown={props.onKeyDown}
          onPaste={handleComposerPaste}
        />
        <div className="composer-bottom">
          <input
            ref={fileInputRef}
            type="file"
            accept={CHAT_ATTACHMENT_ACCEPT}
            disabled={controlsDisabled}
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && !controlsDisabled) props.onPickFile(file);
              event.target.value = '';
            }}
          />
          <button
            type="button"
            className="composer-icon-btn"
            disabled={controlsDisabled}
            onClick={() => {
              if (!controlsDisabled) fileInputRef.current?.click();
            }}
            title={intl.formatMessage({ id: 'chat.addAttachment' })}
            aria-label={intl.formatMessage({ id: 'chat.addAttachment' })}
          >
            <PlusOutlined />
          </button>
          <span className="composer-spacer" />
          {runInline}
          {props.hideModelSelector ? null : (
            <div className="composer-switch-wrap composer-model-switch">
              <Popover
                open={modelOpen}
                onOpenChange={setModelOpen}
                trigger="click"
                placement="topRight"
                arrow={false}
                content={modelPopover}
              >
                <button
                  type="button"
                  className={`composer-switch-btn ${modelOpen ? 'open' : ''}`}
                  disabled={controlsDisabled}
                  title={
                    selectedModel?.label ||
                    intl.formatMessage({ id: 'chat.model' })
                  }
                >
                  <strong>
                    {selectedModel?.label ||
                      intl.formatMessage({ id: 'chat.model' })}
                  </strong>
                  <DownOutlined />
                </button>
              </Popover>
            </div>
          )}
          <div className="composer-switch-wrap composer-reasoning-switch">
            <Popover
              open={reasoningOpen}
              onOpenChange={setReasoningOpen}
              trigger="click"
              placement="topRight"
              arrow={false}
              content={reasoningPopover}
            >
              <button
                type="button"
                className={`composer-switch-btn ${reasoningOpen ? 'open' : ''}`}
                disabled={reasoningDisabled}
                title={intl.formatMessage({
                  id: props.reasoningSupported
                    ? 'chat.reasoning'
                    : 'chat.reasoningUnsupported',
                })}
              >
                <span className="switch-prefix">
                  {intl.formatMessage({ id: 'chat.reasoning' })}
                </span>
                <span className="switch-value">
                  {selectedReasoning?.label ||
                    intl.formatMessage({
                      id: props.reasoningSupported
                        ? 'chat.reasoningDefault'
                        : 'chat.reasoningUnsupportedShort',
                    })}
                </span>
                <DownOutlined />
              </button>
            </Popover>
          </div>
          <div className="composer-run-more">
            <Popover content={runMore} trigger="click" placement="topRight">
              <Button
                size="small"
                type="text"
                disabled={controlsDisabled}
                icon={<SlidersOutlined />}
                title={intl.formatMessage({ id: 'chat.runSettings' })}
                aria-label={intl.formatMessage({ id: 'chat.runSettings' })}
              />
            </Popover>
          </div>
          <button
            type="button"
            className="composer-send-btn"
            disabled={!canSend}
            onClick={props.onSend}
            title={intl.formatMessage({ id: 'chat.send' })}
            aria-label={intl.formatMessage({ id: 'chat.send' })}
          >
            <ArrowUpOutlined />
          </button>
        </div>
      </div>
    </div>
  );
}
