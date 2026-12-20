import { useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { RunActivityPanel } from '@/features/chat/components/RunActivityPanel';
import { RunListPanel } from '@/features/chat/components/RunListPanel';

interface RunsPanelProps {
  sessionId: number;
}

export function RunsPanel(props: RunsPanelProps) {
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [searchText, setSearchText] = useState('');

  if (selectedRun) {
    return (
      <RunActivityPanel
        key={selectedRun.id}
        sessionId={props.sessionId}
        run={selectedRun}
        onBack={() => setSelectedRun(null)}
      />
    );
  }

  return (
    <RunListPanel
      sessionId={props.sessionId}
      page={page}
      keyword={keyword}
      searchText={searchText}
      onPageChange={setPage}
      onSearchTextChange={setSearchText}
      onSearchSubmit={(value) => {
        setKeyword(value);
        setPage(PAGINATION.DEFAULT_PAGE);
      }}
      onSelectRun={setSelectedRun}
    />
  );
}
