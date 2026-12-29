export const PAGE_SIZE_OPTIONS = [10, 20] as const;

export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

export const DEFAULT_PAGE_SIZE: PageSizeOption = 10;

export interface PaginationSlice<T> {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  pageItems: T[];
}

export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): PaginationSlice<T> {
  const safePageSize = pageSize > 0 ? Math.floor(pageSize) : DEFAULT_PAGE_SIZE;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page || 1)), totalPages);
  const startIndex = (safePage - 1) * safePageSize;
  const endIndex = Math.min(startIndex + safePageSize, totalItems);
  const pageItems = items.slice(startIndex, endIndex);

  return {
    page: safePage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    pageItems,
  };
}

export function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number,
  maxVisible = 5,
): number[] {
  if (totalPages <= 0) return [];
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage || 1)), safeTotal);
  const safeMax = Math.max(1, Math.floor(maxVisible));

  if (safeTotal <= safeMax) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  const half = Math.floor(safeMax / 2);
  let start = Math.max(1, safeCurrent - half);
  let end = start + safeMax - 1;

  if (end > safeTotal) {
    end = safeTotal;
    start = Math.max(1, end - safeMax + 1);
  }

  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}
