"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_PAGE_SIZE,
  paginateItems,
  type PageSizeOption,
  type PaginationSlice,
} from "@/lib/pagination";

export interface UseClientPaginationOptions {
  initialPageSize?: PageSizeOption;
  resetKey?: string | number;
}

export interface UseClientPaginationResult<T>
  extends Omit<PaginationSlice<T>, "pageSize"> {
  pageSize: PageSizeOption;
  setPage: (page: number) => void;
  setPageSize: (size: PageSizeOption) => void;
}

export function useClientPagination<T>(
  items: readonly T[],
  options: UseClientPaginationOptions = {},
): UseClientPaginationResult<T> {
  const { initialPageSize = DEFAULT_PAGE_SIZE, resetKey } = options;
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(initialPageSize);

  useEffect(() => {
    setPageState(1);
  }, [resetKey]);

  const slice = useMemo(
    () => paginateItems(items, page, pageSize),
    [items, page, pageSize],
  );

  useEffect(() => {
    if (page !== slice.page) {
      setPageState(slice.page);
    }
  }, [page, slice.page]);

  function setPage(nextPage: number) {
    setPageState(Math.min(Math.max(1, nextPage), slice.totalPages));
  }

  function setPageSize(nextSize: PageSizeOption) {
    setPageSizeState(nextSize);
    setPageState(1);
  }

  return {
    ...slice,
    pageSize,
    setPage,
    setPageSize,
  };
}
