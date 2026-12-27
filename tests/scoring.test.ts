import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveSetMode,
  scoreMatch,
  setWinner,
  validateMatchSetWins,
} from "@/lib/scoring";
import { SET_MODE_STORAGE_KEY, useAgotStore } from "@/store/agot";
const sets = (scores: number[][]) =>
  scores.map(([sideAScore, sideBScore], i) => ({
    setNumber: i + 1,
    sideAScore,
    sideBScore,
  }));
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}
describe("탁구 세트 종료와 경기 승자", () => {
  it.each([
    [11, 0, "A"],
    [9, 11, "B"],
    [12, 10, "A"],
    [24, 26, "B"],
    [10, 8, null],
    [11, 10, null],
    [12, 9, null],
    [14, 10, null],
    [-1, 11, null],
    [11.5, 9, null],
    [11, 11, null],
  ])("%s:%s → %s", (a, b, winner) =>
    expect(setWinner(a as number, b as number)).toBe(winner),
  );
  it("5전제에서 2:1은 아직 승자 미확정이다", () =>
    expect(
      scoreMatch(
        sets([
          [11, 9],
          [7, 11],
          [11, 8],
        ]),
        5,
      ).winnerSide,
    ).toBeNull());
  it("3전제에서는 2:1이 승리다", () =>
    expect(
      scoreMatch(
        sets([
          [11, 9],
          [7, 11],
          [11, 8],
        ]),
        3,
      ),
    ).toMatchObject({
      winnerSide: "A",
      sideAWins: 2,
      sideBWins: 1,
      errors: [],
    }));
  it("승부가 끝난 뒤 세트를 거부한다", () =>
    expect(
      scoreMatch(
        sets([
          [11, 8],
          [11, 6],
          [11, 2],
          [4, 11],
        ]),
        5,
      ).errors,
    ).toContain("승자가 확정된 뒤에는 세트를 추가할 수 없습니다."));
  it("중간 세트가 빠지면 거부한다", () =>
    expect(
      scoreMatch([{ setNumber: 2, sideAScore: 11, sideBScore: 5 }], 5).errors
        .length,
    ).toBeGreaterThan(0));
  it("진행 중 점수는 저장할 수 없다", () =>
    expect(scoreMatch(sets([[8, 9]]), 5).errors.length).toBeGreaterThan(0));

  it("단체전 풀세트(7·8·9세트) 채점을 지원한다", () => {
    expect(
      scoreMatch(
        sets([
          [11, 5],
          [11, 7],
          [11, 8],
          [11, 9],
          [11, 6],
          [8, 11],
          [7, 11],
        ]),
        7,
        { allowFullSets: true },
      ),
    ).toMatchObject({
      sideAWins: 5,
      sideBWins: 2,
      winnerSide: "A",
      errors: [],
    });

    expect(
      scoreMatch(
        sets([
          [11, 4],
          [11, 5],
          [11, 6],
          [11, 7],
          [11, 8],
          [11, 9],
          [11, 3],
        ]),
        7,
        { allowFullSets: true },
      ),
    ).toMatchObject({
      sideAWins: 7,
      sideBWins: 0,
      winnerSide: "A",
      errors: [],
    });

    expect(
      scoreMatch(
        sets([
          [11, 8],
          [8, 11],
          [11, 6],
          [6, 11],
          [11, 9],
          [9, 11],
          [11, 7],
          [7, 11],
        ]),
        8,
        { allowFullSets: true },
      ),
    ).toMatchObject({
      sideAWins: 4,
      sideBWins: 4,
      winnerSide: null,
      errors: [],
    });

    expect(
      scoreMatch(
        sets([
          [11, 5],
          [11, 6],
          [11, 7],
          [11, 8],
          [11, 9],
          [12, 10],
          [9, 11],
          [8, 11],
        ]),
        8,
        { allowFullSets: true },
      ),
    ).toMatchObject({
      sideAWins: 6,
      sideBWins: 2,
      winnerSide: "A",
      errors: [],
    });

    expect(
      scoreMatch(
        sets([
          [11, 5],
          [11, 6],
          [11, 7],
          [11, 8],
          [11, 9],
          [9, 11],
          [8, 11],
          [7, 11],
          [11, 4],
        ]),
        9,
        { allowFullSets: true },
      ),
    ).toMatchObject({
      sideAWins: 6,
      sideBWins: 3,
      winnerSide: "A",
      errors: [],
    });

    expect(
      scoreMatch(
        sets([
          [11, 1],
          [11, 2],
          [11, 3],
          [11, 4],
          [11, 5],
          [11, 6],
          [11, 7],
          [11, 8],
          [11, 9],
        ]),
        9,
        { allowFullSets: true },
      ),
    ).toMatchObject({
      sideAWins: 9,
      sideBWins: 0,
      winnerSide: "A",
      errors: [],
    });

    expect(
      scoreMatch(
        sets(Array.from({ length: 10 }, () => [11, 5])),
        9,
        { allowFullSets: true },
      ).errors,
    ).toContain("최대 세트 수를 초과했습니다.");

    expect(
      scoreMatch(sets([[10, 8]]), 8, { allowFullSets: true }).errors.length,
    ).toBeGreaterThan(0);
  });
});

describe("validateMatchSetWins 및 resolveSetMode", () => {
  it("표준 방식(BO3/BO5/BO7) 승수를 검증한다", () => {
    expect(validateMatchSetWins(2, 1, "BO3")).toBeNull();
    expect(validateMatchSetWins(3, 0, "BO3")).not.toBeNull();
    expect(validateMatchSetWins(3, 2, "BO5")).toBeNull();
    expect(validateMatchSetWins(4, 1, "BO5")).not.toBeNull();
    expect(validateMatchSetWins(4, 3, "BO7")).toBeNull();
    expect(validateMatchSetWins(5, 2, "BO7")).not.toBeNull();
  });

  it("단체전 풀세트 방식(TEAM_7/TEAM_8/TEAM_9) 승수 및 무승부를 검증한다", () => {
    expect(validateMatchSetWins(4, 0, "TEAM_7")).toBeNull();
    expect(validateMatchSetWins(5, 2, "TEAM_7")).toBeNull();
    expect(validateMatchSetWins(7, 0, "TEAM_7")).toBeNull();
    expect(validateMatchSetWins(3, 3, "TEAM_7")).not.toBeNull();

    expect(validateMatchSetWins(5, 1, "TEAM_8")).toBeNull();
    expect(validateMatchSetWins(6, 2, "TEAM_8")).toBeNull();
    expect(validateMatchSetWins(4, 4, "TEAM_8", { allowDraw: true })).toBeNull();
    expect(
      validateMatchSetWins(4, 4, "TEAM_8", { allowDraw: false }),
    ).toBe("본선 토너먼트에서는 무승부를 입력할 수 없습니다.");
    expect(validateMatchSetWins(3, 3, "TEAM_8")).not.toBeNull();

    expect(validateMatchSetWins(5, 0, "TEAM_9")).toBeNull();
    expect(validateMatchSetWins(6, 3, "TEAM_9")).toBeNull();
    expect(validateMatchSetWins(9, 0, "TEAM_9")).toBeNull();
    expect(validateMatchSetWins(4, 4, "TEAM_9")).not.toBeNull();
  });

  it("resolveSetMode가 bestOf·단체전 여부·저장값을 우선순위에 맞게 해석한다", () => {
    expect(resolveSetMode(7, false, "BO7", true)).toBe("TEAM_7");
    expect(resolveSetMode(7, true, "TEAM_7", false)).toBe("BO7");
    expect(resolveSetMode(9, false)).toBe("TEAM_9");
    expect(resolveSetMode(8, false)).toBe("TEAM_8");
    expect(resolveSetMode(7, true)).toBe("TEAM_7");
    expect(resolveSetMode(7, false)).toBe("BO7");
    expect(resolveSetMode(7, false, "TEAM_7")).toBe("TEAM_7");
    expect(resolveSetMode(5, true, "TEAM_7")).toBe("BO5");
    expect(resolveSetMode(3, false)).toBe("BO3");
    expect(resolveSetMode(undefined, false)).toBe("BO5");
  });
});

describe("useAgotStore setModeByCompetition", () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage: memoryStorage });
    useAgotStore.setState({
      manualTeamDraftByCompetition: {},
      autoTeamSizeByCompetition: {},
      setModeByCompetition: {},
      manualTeamDraftsHydrated: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("종목별 세트 방식을 저장·복원·삭제한다", () => {
    const store = useAgotStore.getState();
    store.setCompetitionSetMode("comp-1", "TEAM_8");
    store.setCompetitionSetMode("comp-2", "TEAM_9");

    expect(useAgotStore.getState().setModeByCompetition).toEqual({
      "comp-1": "TEAM_8",
      "comp-2": "TEAM_9",
    });
    expect(memoryStorage.getItem(SET_MODE_STORAGE_KEY)).toBeTruthy();

    useAgotStore.setState({
      setModeByCompetition: {},
      manualTeamDraftsHydrated: false,
    });
    useAgotStore.getState().hydrateManualTeamDrafts();

    expect(useAgotStore.getState().setModeByCompetition).toEqual({
      "comp-1": "TEAM_8",
      "comp-2": "TEAM_9",
    });

    useAgotStore.getState().clearManualTeamDraft("comp-1");
    expect(useAgotStore.getState().setModeByCompetition).toEqual({
      "comp-2": "TEAM_9",
    });
  });
});
