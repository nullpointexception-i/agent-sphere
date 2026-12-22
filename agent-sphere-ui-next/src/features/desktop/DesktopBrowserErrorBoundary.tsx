import { getIntl } from '@umijs/max';
import { Button } from 'antd';
import { Component, type ReactNode } from 'react';

interface DesktopBrowserErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface DesktopBrowserErrorBoundaryState {
  hasError: boolean;
}

export class DesktopBrowserErrorBoundary extends Component<
  DesktopBrowserErrorBoundaryProps,
  DesktopBrowserErrorBoundaryState
> {
  state: DesktopBrowserErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): DesktopBrowserErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(previous: DesktopBrowserErrorBoundaryProps): void {
    if (previous.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: unknown): void {
    console.error('Desktop browser view render failed:', error);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    const intl = getIntl();
    return (
      <div className="desktop-browser-error" role="alert">
        <strong>
          {intl.formatMessage({ id: 'desktop.common.actionFailed' })}
        </strong>
        <span>{intl.formatMessage({ id: 'desktop.common.unknownError' })}</span>
        <Button
          size="small"
          type="primary"
          onClick={() => this.setState({ hasError: false })}
        >
          {intl.formatMessage({ id: 'desktop.browser.reload' })}
        </Button>
      </div>
    );
  }
}
