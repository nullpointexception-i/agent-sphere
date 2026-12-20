import { Table, type TableProps } from 'antd';

type DataTableProps<T extends object> = Omit<TableProps<T>, 'pagination'>;

export function DataTable<T extends object>({
  className,
  ...props
}: DataTableProps<T>) {
  return (
    <div className={`ui-table-wrap ${className || ''}`}>
      <Table<T> size="small" pagination={false} {...props} />
    </div>
  );
}
