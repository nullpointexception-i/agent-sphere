import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { type ChangeEvent, useState } from 'react';

const SAVED_CREDENTIAL_MASK = '••••••••';

interface Props {
  id?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  maxLength: number;
  stored: boolean;
  canReveal: boolean;
  showLabel: string;
  hideLabel: string;
  onReveal: () => Promise<string>;
  onError: () => void;
}

export function SigningCredentialInput({
  id,
  value,
  onChange,
  maxLength,
  stored,
  canReveal,
  showLabel,
  hideLabel,
  onReveal,
  onError,
}: Props) {
  const [visible, setVisible] = useState(false);
  const [revealedValue, setRevealedValue] = useState('');
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    if (visible) {
      setVisible(false);
      setRevealedValue('');
      return;
    }
    if (!value && stored) {
      setLoading(true);
      try {
        setRevealedValue(await onReveal());
      } catch {
        onError();
        return;
      } finally {
        setLoading(false);
      }
    }
    setVisible(true);
  };

  return (
    <Input
      id={id}
      type={visible ? 'text' : 'password'}
      autoComplete="new-password"
      maxLength={maxLength}
      placeholder={stored ? SAVED_CREDENTIAL_MASK : undefined}
      value={value || revealedValue}
      readOnly={loading || Boolean(revealedValue && !value)}
      onChange={onChange}
      suffix={
        <Button
          htmlType="button"
          type="text"
          size="small"
          aria-label={visible ? hideLabel : showLabel}
          icon={visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          loading={loading}
          disabled={stored && !canReveal && !value}
          onClick={() => void toggle()}
        />
      }
    />
  );
}
