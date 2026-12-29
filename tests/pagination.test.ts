import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  getVisiblePageNumbers,
  paginateItems,
} from "@/lib/pagination";

describe("pagination helpers", () => {
  it("exposes 10 and 20 page size options with 10 as default", () => {
    expect(PAGE_SIZE_OPTIONS).toEqual([10, 20]);
    expect(DEFAULT_PAGE_SIZE).toBe(10);
  });

  it("slices items into pages of 10 and 20 correctly", () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);

    const p1 = paginateItems(items, 1, 10);
    expect(p1.page).toBe(1);
    expect(p1.totalPages).toBe(3);
    expect(p1.startIndex).toBe(0);
    expect(p1.endIndex).toBe(10);
    expect(p1.pageItems).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const p3 = paginateItems(items, 3, 10);
    expect(p3.page).toBe(3);
    expect(p3.startIndex).toBe(20);
    expect(p3.endIndex).toBe(25);
    expect(p3.pageItems).toEqual([21, 22, 23, 24, 25]);

    const p20 = paginateItems(items, 1, 20);
    expect(p20.totalPages).toBe(2);
    expect(p20.pageItems).toHaveLength(20);
    expect(p20.pageItems[19]).toBe(20);

    const p20Page2 = paginateItems(items, 2, 20);
    expect(p20Page2.pageItems).toEqual([21, 22, 23, 24, 25]);
  });

  it("clamps out-of-range page numbers and handles empty lists", () => {
    const items = [1, 2, 3];
    expect(paginateItems(items, 99, 10).page).toBe(1);
    expect(paginateItems(items, 0, 10).page).toBe(1);

    const empty = paginateItems([], 2, 10);
    expect(empty.page).toBe(1);
    expect(empty.totalPages).toBe(1);
    expect(empty.totalItems).toBe(0);
    expect(empty.pageItems).toEqual([]);
  });

  it("computes sliding visible page number windows", () => {
    expect(getVisiblePageNumbers(1, 3, 5)).toEqual([1, 2, 3]);
    expect(getVisiblePageNumbers(1, 10, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getVisiblePageNumbers(5, 10, 5)).toEqual([3, 4, 5, 6, 7]);
    expect(getVisiblePageNumbers(10, 10, 5)).toEqual([6, 7, 8, 9, 10]);
  });
});
