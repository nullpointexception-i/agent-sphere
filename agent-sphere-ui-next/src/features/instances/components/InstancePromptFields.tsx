import { ExpandOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Form, type FormInstance, Input, Modal } from 'antd';
import { useState } from 'react';
import { INSTANCE_PROMPT_MAX_LENGTH } from '../constants';

interface InstancePromptFieldsProps {
  form: FormInstance;
}

export function InstancePromptFields({ form }: InstancePromptFieldsProps) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');

  const openExpandedEditor = () => {
    const current =
      typeof form.getFieldValue === 'function'
        ? form.getFieldValue('systemPrompt')
        : '';
    setDraft(typeof current === 'string' ? current : '');
    setExpanded(true);
  };

  const applyExpandedEditor = () => {
    form.setFieldsValue({ systemPrompt: draft });
    setExpanded(false);
  };

  return (
    <>
      <section className="instance-editor-section instance-editor-prompts">
        <div className="instance-editor-section-title">
          <span className="instance-editor-section-mark" />
          <span>{intl.formatMessage({ id: 'instances.sectionPrompts' })}</span>
        </div>
        <Form.Item
          name="systemPrompt"
          label={
            <span className="instance-editor-prompt-label">
              <span>
                {intl.formatMessage({ id: 'instances.systemPrompt' })}
              </span>
              <button
                type="button"
                className="instance-editor-prompt-expand"
                title={intl.formatMessage({
                  id: 'instances.systemPromptExpand',
                })}
                aria-label={intl.formatMessage({
                  id: 'instances.systemPromptExpand',
                })}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  openExpandedEditor();
                }}
              >
                <ExpandOutlined />
              </button>
            </span>
          }
        >
          <Input.TextArea rows={6} maxLength={INSTANCE_PROMPT_MAX_LENGTH} />
        </Form.Item>
        <Form.Item
          name="customInstructions"
          label={intl.formatMessage({ id: 'instances.customInstructions' })}
        >
          <Input.TextArea rows={5} maxLength={INSTANCE_PROMPT_MAX_LENGTH} />
        </Form.Item>
      </section>
      <Modal
        open={expanded}
        centered
        className="prompt-fullscreen-modal"
        width="min(1200px, calc(100vw - 48px))"
        title={intl.formatMessage({ id: 'instances.editSystemPromptTitle' })}
        okText={intl.formatMessage({ id: 'common.save' })}
        cancelText={intl.formatMessage({ id: 'common.cancel' })}
        onOk={applyExpandedEditor}
        onCancel={() => setExpanded(false)}
        destroyOnHidden
      >
        <Input.TextArea
          className="prompt-fullscreen-textarea"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={INSTANCE_PROMPT_MAX_LENGTH}
          showCount
        />
      </Modal>
    </>
  );
}
