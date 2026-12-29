"use client";

import {
  getVisiblePageNumbers,
  PAGE_SIZE_OPTIONS,
  type PageSizeOption,
} from "@/lib/pagination";

interface AgotPaginationProps {
  page: number; // 1-based
  pageSize: PageSizeOption;
  totalItems: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: PageSizeOption) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function AgotPagination({
  page,
  pageSize,
  totalItems,
  totalPages,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  ariaLabel = "목록 페이지 이동",
}: AgotPaginationProps) {
  if (totalItems <= 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);
  const visiblePages = getVisiblePageNumbers(safePage, safeTotalPages, 5);

  return (
    <div className="agot-pagination agot-no-print">
      <div className="agot-pagination-info">
        총 <strong>{totalItems.toLocaleString()}</strong>건 중{" "}
        {start.toLocaleString()}–{end.toLocaleString()}
      </div>

      <nav className="agot-pagination-pages" aria-label={ariaLabel}>
        <button
          type="button"
          className="agot-btn sm"
          disabled={disabled || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          이전
        </button>

        {visiblePages[0] > 1 && (
          <>
            <button
              type="button"
              className="agot-btn sm"
              disabled={disabled}
              onClick={() => onPageChange(1)}
            >
              1
            </button>
            {visiblePages[0] > 2 && (
              <span className="agot-pagination-ellipsis" aria-hidden="true">
                …
              </span>
            )}
          </>
        )}

        {visiblePages.map((p) => (
          <button
            key={p}
            type="button"
            className={`agot-btn sm ${p === safePage ? "primary" : ""}`}
            aria-current={p === safePage ? "page" : undefined}
            disabled={disabled}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        ))}

        {visiblePages[visiblePages.length - 1] < safeTotalPages && (
          <>
            {visiblePages[visiblePages.length - 1] < safeTotalPages - 1 && (
              <span className="agot-pagination-ellipsis" aria-hidden="true">
                …
              </span>
            )}
            <button
              type="button"
              className="agot-btn sm"
              disabled={disabled}
              onClick={() => onPageChange(safeTotalPages)}
            >
              {safeTotalPages}
            </button>
          </>
        )}

        <button
          type="button"
          className="agot-btn sm"
          disabled={disabled || safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          다음
        </button>
      </nav>

      <div className="agot-pagination-size">
        <select
          aria-label="페이지당 표시 개수"
          value={pageSize}
          disabled={disabled}
          onChange={(e) =>
            onPageSizeChange(Number(e.target.value) as PageSizeOption)
          }
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}개씩 보기
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
