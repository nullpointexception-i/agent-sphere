import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  extra?: ReactNode;
  back?: {
    label: string;
    onClick: () => void;
  };
}

export function PageHeader({
  title,
  description,
  extra,
  back,
}: PageHeaderProps) {
  return (
    <div className="page-heading">
      <div className="page-heading-main">
        {back ? (
          <Button
            className="page-heading-back"
            type="text"
            size="small"
            icon={<ArrowLeftOutlined />}
            onClick={back.onClick}
          >
            {back.label}
          </Button>
        ) : null}
        <div>
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>
      </div>
      {extra ? <div className="page-heading-extra">{extra}</div> : null}
    </div>
  );
}
