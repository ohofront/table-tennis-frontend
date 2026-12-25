import { describe, expect, it } from "vitest";
import { selectionState } from "@/components/common/SelectAll";

describe("목록 전체 선택", () => {
  it("전체를 선택하고 다시 해제한다", () => {
    const ids = [1, 2, 3];
    const selected = selectionState(ids, []).toggle();
    expect(selected).toEqual(ids);
    const full = selectionState(ids, selected);
    expect(full.all).toBe(true);
    expect(full.partial).toBe(false);
    expect(full.toggle()).toEqual([]);
  });

  it("개별 해제 후 부분 선택을 표시하고 중복 없이 다시 선택한다", () => {
    const partial = selectionState(["a", "b"], ["a"]);
    expect(partial.partial).toBe(true);
    expect(partial.all).toBe(false);
    expect(partial.toggle()).toEqual(["a", "b"]);
  });

  it("검색 결과 밖의 선택은 유지하고 선택 가능 목록에 없는 항목은 추가하지 않는다", () => {
    const selected = selectionState([2, 4], [1, 2], true).toggle();
    expect(selected).toEqual([1, 2, 4]);
    expect(selectionState([2, 4], selected, true).toggle()).toEqual([1]);
  });

  it("빈 목록과 같은 개수의 다른 선택을 전체 선택으로 표시하지 않는다", () => {
    expect(selectionState([1], [2]).toggle()).toEqual([1]);
    expect(selectionState([], []).all).toBe(false);
    expect(selectionState([1], [2])).toMatchObject({
      all: false,
      partial: false,
    });
  });
});
