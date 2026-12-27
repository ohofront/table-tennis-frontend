import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MANUAL_TEAM_DRAFT,
  MANUAL_TEAM_DRAFTS_STORAGE_KEY,
  sanitizeManualTeamDraft,
  useAgotStore,
} from "@/store/agot";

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

describe("sanitizeManualTeamDraft", () => {
  it("유효하지 않은 입력은 기본값으로 정규화", () => {
    expect(sanitizeManualTeamDraft(null)).toEqual(DEFAULT_MANUAL_TEAM_DRAFT);
    expect(sanitizeManualTeamDraft("invalid")).toEqual(
      DEFAULT_MANUAL_TEAM_DRAFT,
    );
    expect(sanitizeManualTeamDraft({ mode: "UNKNOWN", teams: "bad" })).toEqual(
      DEFAULT_MANUAL_TEAM_DRAFT,
    );
  });

  it("중복 memberId 제거, 최소 2팀 보정, activeTeamIndex 범위 제한", () => {
    const result = sanitizeManualTeamDraft({
      mode: "MANUAL",
      teams: [[1, 2, 2, "x", NaN]],
      activeTeamIndex: 99,
    });
    expect(result).toEqual({
      mode: "MANUAL",
      teams: [[1, 2], []],
      activeTeamIndex: 1,
    });

    const dedupAcrossTeams = sanitizeManualTeamDraft({
      mode: "MANUAL",
      teams: [
        [10, 20],
        [20, 30, 10],
        [30, 40],
      ],
      activeTeamIndex: -5,
    });
    expect(dedupAcrossTeams).toEqual({
      mode: "MANUAL",
      teams: [[10, 20], [30], [40]],
      activeTeamIndex: 0,
    });
  });
});

describe("useAgotStore manual team draft lifecycle", () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage: memoryStorage });
    useAgotStore.setState({
      manualTeamDraftByCompetition: {},
      manualTeamDraftsHydrated: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("모드/배정/팀 추가·삭제/활성 팀 인덱스를 종목별로 유지", () => {
    const store = useAgotStore.getState();
    store.setManualTeamMode("comp-1", "MANUAL");
    store.setManualTeams("comp-1", [
      [1, 2],
      [3, 4],
    ]);
    store.setManualTeams("comp-1", (prev) => [...prev, [5, 6]]);
    store.setManualActiveTeamIndex("comp-1", 2);

    store.setManualTeamMode("comp-2", "MANUAL");
    store.setManualTeams("comp-2", [[10], [20]]);
    store.setManualActiveTeamIndex("comp-2", 1);

    // 다른 종목으로 전환해도 comp-1 초안이 유지되는지 확인
    expect(useAgotStore.getState().manualTeamDraftByCompetition["comp-1"]).toEqual({
      mode: "MANUAL",
      teams: [
        [1, 2],
        [3, 4],
        [5, 6],
      ],
      activeTeamIndex: 2,
    });
    expect(useAgotStore.getState().manualTeamDraftByCompetition["comp-2"]).toEqual({
      mode: "MANUAL",
      teams: [[10], [20]],
      activeTeamIndex: 1,
    });

    // 팀 삭제 시 activeTeamIndex가 범위 내로 조정되는지 확인
    store.setManualTeams("comp-1", (prev) => prev.filter((_, idx) => idx !== 2));
    expect(
      useAgotStore.getState().manualTeamDraftByCompetition["comp-1"]
        .activeTeamIndex,
    ).toBe(1);
    expect(
      useAgotStore.getState().manualTeamDraftByCompetition["comp-1"].teams,
    ).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it("새로고침(초기화 후 hydrate) 시 localStorage에서 초안 복원", () => {
    const store = useAgotStore.getState();
    store.setManualTeamMode("comp-1", "MANUAL");
    store.setManualTeams("comp-1", [
      [101, 102],
      [103, 104],
    ]);
    store.setManualActiveTeamIndex("comp-1", 1);

    expect(memoryStorage.getItem(MANUAL_TEAM_DRAFTS_STORAGE_KEY)).toBeTruthy();

    // 새로고침 시뮬레이션
    useAgotStore.setState({
      manualTeamDraftByCompetition: {},
      manualTeamDraftsHydrated: false,
    });
    useAgotStore.getState().hydrateManualTeamDrafts();

    expect(useAgotStore.getState().manualTeamDraftsHydrated).toBe(true);
    expect(useAgotStore.getState().manualTeamDraftByCompetition["comp-1"]).toEqual({
      mode: "MANUAL",
      teams: [
        [101, 102],
        [103, 104],
      ],
      activeTeamIndex: 1,
    });
  });

  it("setManualTeams updater가 동일한 prev 참조를 반환하면 no-op 처리", () => {
    useAgotStore.getState().setManualTeams("untouched-comp", (prev) => prev);
    expect(
      useAgotStore.getState().manualTeamDraftByCompetition["untouched-comp"],
    ).toBeUndefined();
    expect(memoryStorage.getItem(MANUAL_TEAM_DRAFTS_STORAGE_KEY)).toBeNull();
  });

  it("resetManualTeamAssignment는 모드를 유지하면서 배정과 활성 팀만 초기화", () => {
    const store = useAgotStore.getState();
    store.setManualTeamMode("comp-1", "MANUAL");
    store.setManualTeams("comp-1", [
      [1, 2],
      [3, 4],
      [5],
    ]);
    store.setManualActiveTeamIndex("comp-1", 2);

    store.resetManualTeamAssignment("comp-1");

    expect(useAgotStore.getState().manualTeamDraftByCompetition["comp-1"]).toEqual({
      mode: "MANUAL",
      teams: [[], []],
      activeTeamIndex: 0,
    });
  });

  it("clearManualTeamDraft는 스토어와 localStorage에서 해당 종목 초안 삭제", () => {
    const store = useAgotStore.getState();
    store.setManualTeamMode("comp-1", "MANUAL");
    store.setManualTeams("comp-1", [
      [1, 2],
      [3, 4],
    ]);
    store.setManualTeamMode("comp-2", "MANUAL");

    store.clearManualTeamDraft("comp-1");

    expect(
      useAgotStore.getState().manualTeamDraftByCompetition["comp-1"],
    ).toBeUndefined();
    expect(
      useAgotStore.getState().manualTeamDraftByCompetition["comp-2"],
    ).toBeDefined();

    const persisted = JSON.parse(
      memoryStorage.getItem(MANUAL_TEAM_DRAFTS_STORAGE_KEY) ?? "{}",
    );
    expect(persisted["comp-1"]).toBeUndefined();
    expect(persisted["comp-2"]).toBeDefined();
  });
});
