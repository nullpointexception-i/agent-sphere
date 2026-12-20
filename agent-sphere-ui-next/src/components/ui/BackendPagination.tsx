import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { PAGINATION } from '@/constants/pagination';

interface BackendPaginationProps {
  page: number;
  pageSize?: number;
  total: number;
  onChange: (page: number) => void;
}

export function BackendPagination({
  page,
  pageSize = PAGINATION.DEFAULT_PAGE_SIZE,
  total,
  onChange,
}: BackendPaginationProps) {
  const intl = useIntl();
  const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <div className="pagination-row demo-pager">
      <span className="faint">
        {intl.formatMessage({ id: 'common.total' }, { total })}
      </span>
      <div className="demo-pager-controls">
        <button
          type="button"
          className="demo-pager-arrow"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(1, page - 1))}
          aria-label={intl.formatMessage({ id: 'common.previousPage' })}
        >
          <LeftOutlined />
        </button>
        <span className="demo-pager-current">{page}</span>
        <span className="faint">/ {pageCount}</span>
        <button
          type="button"
          className="demo-pager-arrow"
          disabled={page >= pageCount}
          onClick={() => onChange(Math.min(pageCount, page + 1))}
          aria-label={intl.formatMessage({ id: 'common.nextPage' })}
        >
          <RightOutlined />
        </button>
      </div>
    </div>
  );
}
