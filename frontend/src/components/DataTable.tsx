import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type FilterFn,
  type SortingState,
} from "@tanstack/react-table";
import { useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "./States";
import { Icon } from "./Icon";

export interface Col<T> {
  id: string;
  header: string;
  /** The value used for sorting and searching. */
  value: (row: T) => string | number | null;
  /** Text that search matches, when it differs from the sort value (for example a stage name). */
  searchText?: (row: T) => string;
  /** How the cell looks. Defaults to the value. */
  cell?: (row: T) => ReactNode;
  numeric?: boolean;
  className?: string;
}

interface Props<T> {
  rows: T[];
  columns: Col<T>[];
  rowKey: (row: T) => number;
  rowLabel: (row: T) => string;
  noun: string; // "organization", used in empty-state wording
  onAdd: () => void;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  toolbar?: ReactNode;
  /** Applied before searching, for example the contacts status filter. */
  filter?: (row: T) => boolean;
  initialSort?: SortingState;
}

const textMatch =
  <T,>(cols: Col<T>[]): FilterFn<T> =>
  (row, _id, term: string) => {
    const needle = term.trim().toLowerCase();
    if (!needle) return true;
    return cols.some((c) =>
      String(c.searchText ? c.searchText(row.original) : (c.value(row.original) ?? ""))
        .toLowerCase()
        .includes(needle),
    );
  };

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowLabel,
  noun,
  onAdd,
  onEdit,
  onDelete,
  toolbar,
  filter,
  initialSort = [],
}: Props<T>) {
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>(initialSort);
  const data = useMemo(() => (filter ? rows.filter(filter) : rows), [rows, filter]);

  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        header: c.header,
        accessorFn: (row) => c.value(row) ?? "",
        cell: ({ row }) => (c.cell ? c.cell(row.original) : (c.value(row.original) ?? "")),
        sortingFn: "alphanumeric",
        meta: c,
      })),
    [columns],
  );

  // TanStack Table can't be memoized by React Compiler; this app doesn't use the compiler.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: defs,
    state: { sorting, globalFilter: search },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    globalFilterFn: useMemo(() => textMatch(columns), [columns]),
    enableSortingRemoval: false,
    sortDescFirst: false,
    getRowId: (row) => String(rowKey(row)),
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const visible = table.getRowModel().rows;

  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input
            type="search"
            aria-label={`Search ${noun}s`}
            placeholder={`Search ${noun}s`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {toolbar}
      </div>
      <div className="panel">
        {rows.length === 0 ? (
          <EmptyState title={`No ${noun}s yet`}>
            <p>Add your first {noun} to get started.</p>
            <button type="button" className="btn btn-primary" onClick={onAdd}>
              <Icon name="plus" />
              Add {noun}
            </button>
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState title="No matches">
            <p>Nothing matches your search or filter. Change the words or clear the filter to see every {noun}.</p>
          </EmptyState>
        ) : (
          <table>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const meta = header.column.columnDef.meta as Col<T>;
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className={meta.numeric ? "num" : undefined}
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      >
                        <button type="button" onClick={header.column.getToggleSortingHandler()}>
                          {meta.header}
                          {sorted && <Icon name={sorted === "asc" ? "up" : "down"} className="sort" />}
                        </button>
                      </th>
                    );
                  })}
                  <th className="num">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              ))}
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta as Col<T>;
                    return (
                      <td key={cell.id} className={[meta.numeric ? "num" : "", meta.className ?? ""].join(" ").trim()}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                  <td className="actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${rowLabel(row.original)}`}
                      onClick={() => onEdit(row.original)}
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={`Delete ${rowLabel(row.original)}`}
                      onClick={() => onDelete(row.original)}
                    >
                      <Icon name="trash" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
