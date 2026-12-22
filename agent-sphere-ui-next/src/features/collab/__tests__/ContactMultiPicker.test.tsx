import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

const mockContacts = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  return {
    Input: (props: any) => React.createElement('input', props),
  };
});

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 2,
}));

jest.mock('@/services/agentSphere/im', () => ({
  workspaceApi: {
    contacts: (...args: unknown[]) => mockContacts(...args),
  },
}));

jest.mock('@/features/collab/components/CollabState', () => ({
  CollabState: () => null,
}));

const { ContactMultiPicker } =
  require('@/features/collab/components/ContactMultiPicker') as typeof import('@/features/collab/components/ContactMultiPicker');

function Harness({
  onSelectedRecordsChange,
}: {
  onSelectedRecordsChange: (records: any[]) => void;
}) {
  const [value, setValue] = useState<number[]>([]);
  return (
    <ContactMultiPicker
      value={value}
      onChange={setValue}
      onSelectedRecordsChange={onSelectedRecordsChange}
      excludeUserId={9}
    />
  );
}

describe('ContactMultiPicker selected records callback', () => {
  beforeEach(() => {
    mockContacts.mockReset();
    mockContacts.mockResolvedValue({
      records: [
        { id: 101, displayName: 'Alice', username: 'alice' },
        { id: 102, displayName: 'Bob', username: 'bob' },
      ],
      total: 2,
      current: 1,
      size: 20,
    });
  });

  it('reports selected records when a contact is selected and removed', async () => {
    const onSelectedRecordsChange = jest.fn();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <Harness onSelectedRecordsChange={onSelectedRecordsChange} />
      </QueryClientProvider>,
    );

    const aliceRow = (await screen.findByText('Alice')).closest('button');
    if (!aliceRow) {
      throw new Error('contact row was not rendered');
    }
    fireEvent.click(aliceRow);

    await waitFor(() => {
      expect(onSelectedRecordsChange).toHaveBeenLastCalledWith([
        expect.objectContaining({ id: 101, displayName: 'Alice' }),
      ]);
    });

    fireEvent.click(screen.getByLabelText('collab.removeMember'));
    await waitFor(() => {
      expect(onSelectedRecordsChange).toHaveBeenLastCalledWith([]);
    });
  });
});
