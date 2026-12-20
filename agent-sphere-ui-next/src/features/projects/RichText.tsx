import {
  BoldOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  StrikethroughOutlined,
  UnorderedListOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal, Space, Tooltip, Upload } from 'antd';
import {
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { PROJECT_WORKSPACE_LIMITS } from '@/constants/project';
import { filesApi } from '@/services/agentSphere/files';
import { sanitizeRichText } from './model';

export function RichTextContent({
  value,
  expanded = false,
}: {
  value?: string | null;
  expanded?: boolean;
}) {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  if (!value) return null;
  const openPreview = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.tagName !== 'IMG') return;
    const src = target.getAttribute('src');
    if (!src) return;
    event.preventDefault();
    event.stopPropagation();
    setPreviewSrc(src);
  };
  return (
    <>
      <div
        className={`project-rich-content ${expanded ? 'expanded' : ''}`}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized rich text output
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(value) }}
        onClick={openPreview}
      />
      <Modal
        open={Boolean(previewSrc)}
        footer={null}
        onCancel={() => setPreviewSrc(null)}
        centered
        width={900}
        destroyOnHidden
      >
        {previewSrc ? (
          <img
            src={previewSrc}
            alt=""
            style={{
              display: 'block',
              maxWidth: '86vw',
              maxHeight: '80vh',
              margin: '0 auto',
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}

export function RichTextEditor({
  value,
  onChange,
  minHeight = 120,
}: {
  value?: string;
  onChange?: (value: string) => void;
  minHeight?: number;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const editorRef = useRef<HTMLDivElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;
    const next = value || '';
    if (element.innerHTML !== next) {
      element.innerHTML = next;
    }
  }, [value]);

  const emitChange = () => {
    onChange?.(editorRef.current?.innerHTML || '');
  };

  const runCommand = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command);
    emitChange();
  };

  const uploadImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      message.error(
        intl.formatMessage({ id: 'projects.richText.imageTypeInvalid' }),
      );
      return false;
    }
    if (file.size > PROJECT_WORKSPACE_LIMITS.MAX_IMAGE_BYTES) {
      message.error(
        intl.formatMessage({ id: 'projects.richText.imageTooLarge' }),
      );
      return false;
    }
    setUploadingImage(true);
    try {
      const uploaded = await filesApi.upload(file);
      const blob = await filesApi.get(uploaded.fileKey);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      editorRef.current?.focus();
      document.execCommand('insertImage', false, dataUrl);
      emitChange();
    } catch {
      message.error(
        intl.formatMessage({ id: 'projects.richText.imageUploadFailed' }),
      );
    } finally {
      setUploadingImage(false);
    }
    return false;
  };

  return (
    <div className="project-rich-editor">
      <Space size={2} className="project-rich-editor-toolbar">
        <Tooltip title={intl.formatMessage({ id: 'projects.richText.bold' })}>
          <Button
            type="text"
            size="small"
            icon={<BoldOutlined />}
            onClick={() => runCommand('bold')}
          />
        </Tooltip>
        <Tooltip title={intl.formatMessage({ id: 'projects.richText.italic' })}>
          <Button
            type="text"
            size="small"
            icon={<ItalicOutlined />}
            onClick={() => runCommand('italic')}
          />
        </Tooltip>
        <Tooltip title={intl.formatMessage({ id: 'projects.richText.strike' })}>
          <Button
            type="text"
            size="small"
            icon={<StrikethroughOutlined />}
            onClick={() => runCommand('strikeThrough')}
          />
        </Tooltip>
        <Tooltip
          title={intl.formatMessage({ id: 'projects.richText.bulletList' })}
        >
          <Button
            type="text"
            size="small"
            icon={<UnorderedListOutlined />}
            onClick={() => runCommand('insertUnorderedList')}
          />
        </Tooltip>
        <Tooltip
          title={intl.formatMessage({ id: 'projects.richText.orderedList' })}
        >
          <Button
            type="text"
            size="small"
            icon={<OrderedListOutlined />}
            onClick={() => runCommand('insertOrderedList')}
          />
        </Tooltip>
        <Upload
          accept="image/*"
          showUploadList={false}
          beforeUpload={(file) => {
            void uploadImage(file);
            return false;
          }}
        >
          <Tooltip
            title={intl.formatMessage({ id: 'projects.richText.image' })}
          >
            <Button
              type="text"
              size="small"
              loading={uploadingImage}
              icon={<UploadOutlined />}
            />
          </Tooltip>
        </Upload>
      </Space>
      <div
        ref={editorRef}
        className="project-rich-editor-content"
        style={{ minHeight }}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onBlur={emitChange}
      />
    </div>
  );
}
