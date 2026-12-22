import { DeleteOutlined, UploadOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Upload } from 'antd';
import { useState } from 'react';
import { filesApi } from '@/services/agentSphere/files';
import { APP_ICON_ACCEPT, APP_ICON_LIMITS, FILE_ICON_PREFIX } from '../model';
import { AppIcon } from './AppIcon';

interface AppIconUploadProps {
  value?: string;
  onChange?: (value?: string) => void;
}

export function AppIconUpload({ value, onChange }: AppIconUploadProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    if (
      !APP_ICON_LIMITS.TYPES.includes(
        file.type as (typeof APP_ICON_LIMITS.TYPES)[number],
      )
    ) {
      message.error(intl.formatMessage({ id: 'apps.iconTypeInvalid' }));
      return false;
    }
    if (file.size > APP_ICON_LIMITS.MAX_BYTES) {
      message.error(intl.formatMessage({ id: 'apps.iconTooLarge' }));
      return false;
    }
    setUploading(true);
    try {
      const uploaded = await filesApi.upload(file);
      onChange?.(
        uploaded?.fileKey
          ? `${FILE_ICON_PREFIX}${uploaded.fileKey}`
          : undefined,
      );
    } catch {
      message.error(intl.formatMessage({ id: 'apps.iconUploadFailed' }));
    } finally {
      setUploading(false);
    }
    return false;
  };

  return (
    <div className="app-icon-upload">
      <span className="app-card-icon app-icon-upload-preview">
        <AppIcon icon={value} className="app-icon-upload-glyph" />
      </span>
      <div className="app-icon-upload-actions">
        <Upload
          accept={APP_ICON_ACCEPT}
          showUploadList={false}
          beforeUpload={(file) => upload(file)}
        >
          <Button icon={<UploadOutlined />} loading={uploading}>
            {intl.formatMessage({
              id: value ? 'apps.iconReplace' : 'apps.iconUpload',
            })}
          </Button>
        </Upload>
        {value ? (
          <Button
            type="text"
            icon={<DeleteOutlined />}
            onClick={() => onChange?.(undefined)}
          >
            {intl.formatMessage({ id: 'apps.iconRemove' })}
          </Button>
        ) : null}
      </div>
      <div className="app-icon-upload-hint">
        {intl.formatMessage({ id: 'apps.iconUploadHint' })}
      </div>
    </div>
  );
}
