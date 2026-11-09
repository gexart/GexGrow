import { ArrowUpDown, Filter } from 'lucide-react';
import * as React from 'react';
import { cn } from '../utils';

export interface ColumnDef<T> {
  id?: string;
  key?: string;
  header: string;
  sortable?: boolean;
  filterable?: boolean;
  render?: (row: T) => React.ReactNode;
  cell?: (row: T) => React.ReactNode;
  width?: string;
}

export type Column<T> = ColumnDef<T>;

export interface ActionItem<T> {
  label: string;
  icon?: React.ReactNode;
  onClick: (row: T) => void;
}

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  isLoading?: boolean;
  keyExtractor?: (row: T) => string;
  keyField?: keyof T;
  selectedIds?: string[];
  onSelectRows?: (ids: string[]) => void;
  onSelectRow?: (id: string) => void;
  onSelectAll?: () => void;
  rowActions?: ((row: T) => React.ReactNode) | ActionItem<T>[];
  emptyState?: React.ReactNode;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  isLoading = false,
  keyExtractor,
  keyField,
  selectedIds = [],
  onSelectRows,
  onSelectRow,
  onSelectAll,
  rowActions,
  emptyState,
  className,
}: DataTableProps<T>) {
  const getKey = React.useCallback(
    (row: T): string => {
      if (keyExtractor) return keyExtractor(row);
      if (keyField) return String(row[keyField]);
      return (row as any).id || (row as any).key || JSON.stringify(row);
    },
    [keyExtractor, keyField],
  );

  const isAllSelected = data.length > 0 && selectedIds.length === data.length;

  const handleToggleAll = () => {
    if (onSelectAll) {
      onSelectAll();
    } else if (onSelectRows) {
      if (isAllSelected) {
        onSelectRows([]);
      } else {
        onSelectRows(data.map((r) => getKey(r)));
      }
    }
  };

  const handleToggleRow = (id: string) => {
    if (onSelectRow) {
      onSelectRow(id);
    } else if (onSelectRows) {
      if (selectedIds.includes(id)) {
        onSelectRows(selectedIds.filter((item) => item !== id));
      } else {
        onSelectRows([...selectedIds, id]);
      }
    }
  };

  const showCheckbox = Boolean(onSelectRow || onSelectRows || onSelectAll);

  return (
    <div
      className={cn(
        'w-full overflow-hidden rounded-[12px] border border-mist bg-card dark:bg-midnight shadow-xs',
        className,
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-mist bg-mist/60 dark:bg-slate-800/60 dark:border-slate-800 text-[13px] font-semibold text-text-muted">
              {showCheckbox && (
                <th className="py-3.5 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleToggleAll}
                    aria-label="Select all rows"
                    className="rounded border-mist text-flux-orange focus:ring-flux-orange/40 h-4 w-4"
                  />
                </th>
              )}
              {columns.map((col, idx) => {
                const colKey = col.id || col.key || `col-${idx}`;
                return (
                  <th
                    key={colKey}
                    style={col.width ? { width: col.width } : undefined}
                    className="px-4 py-3.5 whitespace-nowrap"
                  >
                    <div className="inline-flex items-center gap-1.5 cursor-pointer hover:text-slate-900 dark:hover:text-white">
                      <span>{col.header}</span>
                      {col.sortable && <ArrowUpDown className="h-3.5 w-3.5 opacity-60" />}
                      {col.filterable && <Filter className="h-3 w-3 opacity-60" />}
                    </div>
                  </th>
                );
              })}
              {rowActions && <th className="px-4 py-3.5 text-right w-28">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-mist dark:divide-slate-800/80">
            {isLoading ? (
              <tr>
                <td
                  colSpan={columns.length + (showCheckbox ? 1 : 0) + (rowActions ? 1 : 0)}
                  className="p-8 text-center"
                >
                  <div className="flex items-center justify-center gap-2 text-sm text-text-muted">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-flux-orange border-t-transparent" />
                    <span>Loading data...</span>
                  </div>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (showCheckbox ? 1 : 0) + (rowActions ? 1 : 0)}
                  className="p-8 text-center"
                >
                  {emptyState || (
                    <span className="text-sm text-text-muted">No records found.</span>
                  )}
                </td>
              </tr>
            ) : (
              data.map((row) => {
                const id = getKey(row);
                const isSelected = selectedIds.includes(id);

                return (
                  <tr
                    key={id}
                    className={cn(
                      'h-16 group transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40',
                      isSelected && 'bg-orange-50/40 dark:bg-orange-950/20',
                    )}
                  >
                    {showCheckbox && (
                      <td className="py-3 pl-4 pr-2 w-10">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(id)}
                          aria-label={`Select row ${id}`}
                          className="rounded border-mist text-flux-orange focus:ring-flux-orange/40 h-4 w-4"
                        />
                      </td>
                    )}
                    {columns.map((col, idx) => {
                      const colKey = col.id || col.key || `cell-${idx}`;
                      const content = col.render ? col.render(row) : col.cell ? col.cell(row) : null;
                      return (
                        <td key={colKey} className="px-4 py-3">
                          {content}
                        </td>
                      );
                    })}
                    {rowActions && (
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100">
                          {typeof rowActions === 'function' ? (
                            rowActions(row)
                          ) : (
                            <div className="flex items-center gap-1">
                              {rowActions.map((action, actionIdx) => (
                                <button
                                  key={actionIdx}
                                  type="button"
                                  onClick={() => action.onClick(row)}
                                  title={action.label}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
                                >
                                  {action.icon}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
