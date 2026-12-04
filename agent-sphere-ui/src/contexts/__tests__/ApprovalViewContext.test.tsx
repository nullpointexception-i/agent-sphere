import { render, screen, waitFor } from '@testing-library/react';
import {
  ApprovalViewProvider,
  useApprovalView,
  useApprovalViewSync,
} from '@/contexts/ApprovalViewContext';

function Viewer() {
  const value = useApprovalView();
  return (
    <div data-testid="view">
      {value?.view ? `${value.view.type}:${value.view.id}` : 'none'}
    </div>
  );
}

function Target({ id }: { id: number }) {
  // A fresh object literal on every render must not re-trigger the sync effect.
  useApprovalViewSync({ type: 'SESSION', id });
  return null;
}

describe('ApprovalViewContext', () => {
  it('syncs the open target without looping', async () => {
    render(
      <ApprovalViewProvider>
        <Target id={7} />
        <Viewer />
      </ApprovalViewProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('view').textContent).toBe('SESSION:7'),
    );
  });

  it('clears the target when the view unmounts', async () => {
    const { rerender } = render(
      <ApprovalViewProvider>
        <Target id={7} />
        <Viewer />
      </ApprovalViewProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('view').textContent).toBe('SESSION:7'),
    );

    rerender(
      <ApprovalViewProvider>
        <Viewer />
      </ApprovalViewProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('view').textContent).toBe('none'),
    );
  });
});
