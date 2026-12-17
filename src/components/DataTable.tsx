import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { filterSortPaginate, SortDirection } from '../utils/datatable';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  getRowKey: (row: T) => string;
  getSearchText: (row: T) => string;
  defaultSortKey: string;
  defaultSortDir?: SortDirection;
  emptyMessage?: string;
  tableLabel: string;
  tableMinWidthClass?: string;
}

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
  getSearchText,
  defaultSortKey,
  defaultSortDir = 'asc',
  emptyMessage = 'No matching records found.',
  tableLabel,
  tableMinWidthClass = 'w-full',
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState<SortDirection>(defaultSortDir);

  const columnMap = useMemo(() => {
    const map = new Map<string, DataTableColumn<T>>();
    columns.forEach((c) => map.set(c.key, c));
    return map;
  }, [columns]);

  const result = useMemo(
    () =>
      filterSortPaginate({
        rows,
        search,
        getSearchText,
        sortKey,
        sortDir,
        getSortValue: (row, key) => {
          const col = columnMap.get(key);
          return col?.sortValue ? col.sortValue(row) : '';
        },
        page,
        pageSize,
      }),
    [rows, search, getSearchText, sortKey, sortDir, columnMap, page, pageSize]
  );

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let i = 1; i <= result.totalPages; i++) {
      pages.push(i);
    }
    return pages;
  }, [result.totalPages]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      {/* Top DataTable Controls: Show N entries | Search */}
      <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center space-x-2 text-xs text-slate-700">
          <span>Show</span>
          <select
            aria-label={`Entries per page for ${tableLabel}`}
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0b7d7c]"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span>entries</span>
        </div>

        <div className="flex items-center space-x-2 text-xs text-slate-700">
          <label htmlFor={`dt-search-${tableLabel.replace(/\s+/g, '-')}`} className="font-medium">
            Search:
          </label>
          <input
            id={`dt-search-${tableLabel.replace(/\s+/g, '-')}`}
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter records..."
            className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 w-56 focus:outline-none focus:border-[#0b7d7c]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className={`${tableMinWidthClass} text-left border-collapse`} aria-label={tableLabel}>
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const alignClass =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                    ? 'text-center'
                    : 'text-left';
                return (
                  <th key={col.key} className={`px-4 py-3 select-none whitespace-nowrap ${alignClass}`}>
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center space-x-1.5 font-semibold text-slate-800 hover:text-[#0b7d7c] ${
                          col.align === 'right' ? 'flex-row-reverse space-x-reverse' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-slate-600" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-slate-600" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5 text-slate-300" />
                        )}
                      </button>
                    ) : (
                      <span>{col.label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-slate-500">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              result.items.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-slate-50/90 transition-colors">
                  {columns.map((col) => {
                    const alignClass =
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left';
                    return (
                      <td key={col.key} className={`px-4 py-3.5 align-middle ${alignClass}`}>
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Info & Pagination */}
      <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
        <div className="tabular-nums">
          Showing {result.startIndex} to {result.endIndex} of {result.totalFiltered} entries
          {result.totalFiltered !== result.totalEntries && (
            <span className="text-slate-400"> (filtered from {result.totalEntries} total entries)</span>
          )}
        </div>

        <div className="flex items-center space-x-1">
          <button
            type="button"
            disabled={result.currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium"
          >
            Previous
          </button>
          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setPage(num)}
              className={`px-3 py-1.5 rounded-lg border font-medium tabular-nums ${
                num === result.currentPage
                  ? 'bg-[#0b7d7c] border-[#0b7d7c] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={result.currentPage >= result.totalPages}
            onClick={() => setPage((p) => Math.min(result.totalPages, p + 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
