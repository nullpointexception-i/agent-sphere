import { history, useIntl } from '@umijs/max';
import { Button } from 'antd';
import { ROUTES } from '@/constants/routes';

export default function NotFoundPage() {
  const intl = useIntl();
  return (
    <div
      className="page-surface"
      style={{ display: 'grid', placeItems: 'center' }}
    >
      <div
        className="color-card"
        style={{ textAlign: 'center', padding: 32, minWidth: 280 }}
      >
        <h1 style={{ margin: 0, fontSize: 42 }}>404</h1>
        <p className="muted">{intl.formatMessage({ id: 'notFound.title' })}</p>
        <Button type="primary" onClick={() => history.push(ROUTES.CHAT)}>
          {intl.formatMessage({ id: 'notFound.back' })}
        </Button>
      </div>
    </div>
  );
}
