import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_TEAM_SIZE_OPTIONS,
  DEFAULT_AUTO_TEAM_SIZE,
  buildAutoTeams,
  calculateAutoTeamSizes,
  formatTeamSizesSummary,
  parseDivisionRank,
  sanitizeAutoTeamSize,
  type AutoTeamPlayer,
} from "@/lib/autoTeamFormation";
import {
  AUTO_TEAM_SIZE_STORAGE_KEY,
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

describe("autoTeamFormation helpers", () => {
  it("sanitizeAutoTeamSize clamps to 2..12 and defaults to 4", () => {
    expect(sanitizeAutoTeamSize(undefined)).toBe(DEFAULT_AUTO_TEAM_SIZE);
    expect(sanitizeAutoTeamSize("abc")).toBe(DEFAULT_AUTO_TEAM_SIZE);
    expect(sanitizeAutoTeamSize(1)).toBe(2);
    expect(sanitizeAutoTeamSize(2)).toBe(2);
    expect(sanitizeAutoTeamSize(7.9)).toBe(7);
    expect(sanitizeAutoTeamSize(12)).toBe(12);
    expect(sanitizeAutoTeamSize(20)).toBe(12);
  });

  it("parseDivisionRank handles standard and special divisions", () => {
    expect(parseDivisionRank("-3부")).toBe(-3);
    expect(parseDivisionRank("선수부")).toBe(-2);
    expect(parseDivisionRank("ACE")).toBe(-1);
    expect(parseDivisionRank("1부")).toBe(1);
    expect(parseDivisionRank("13부")).toBe(13);
    expect(parseDivisionRank("희망부")).toBe(14);
    expect(parseDivisionRank("기타")).toBe(99);
    expect(parseDivisionRank(null)).toBe(99);
  });

  it("calculateAutoTeamSizes returns [] when fewer than 4 players", () => {
    expect(calculateAutoTeamSizes(0, 4)).toEqual([]);
    expect(calculateAutoTeamSizes(3, 2)).toEqual([]);
  });

  it("calculateAutoTeamSizes produces expected exact distributions", () => {
    expect(calculateAutoTeamSizes(55, 4)).toEqual([
      4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3,
    ]);
    expect(calculateAutoTeamSizes(55, 5)).toEqual([
      5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5,
    ]);
    expect(calculateAutoTeamSizes(55, 2)).toHaveLength(27);
    expect(calculateAutoTeamSizes(55, 2)[0]).toBe(3);
    expect(calculateAutoTeamSizes(55, 2)[26]).toBe(2);

    expect(calculateAutoTeamSizes(8, 4)).toEqual([4, 4]);
    expect(calculateAutoTeamSizes(9, 4)).toEqual([5, 4]);
    expect(calculateAutoTeamSizes(6, 3)).toEqual([3, 3]);
    expect(calculateAutoTeamSizes(5, 2)).toEqual([3, 2]);
  });

  it("calculateAutoTeamSizes satisfies invariants for N=4..16 and N=55 across 2..12", () => {
    const counts = [
      ...Array.from({ length: 13 }, (_, i) => i + 4),
      55,
    ];
    for (const n of counts) {
      for (const k of AUTO_TEAM_SIZE_OPTIONS) {
        const sizes = calculateAutoTeamSizes(n, k);
        expect(sizes.length).toBeGreaterThanOrEqual(2);
        expect(sizes.reduce((acc, s) => acc + s, 0)).toBe(n);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(2);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("formatTeamSizesSummary formats grouped counts descending", () => {
    expect(formatTeamSizesSummary([])).toBe("");
    expect(formatTeamSizesSummary([5, 5])).toBe("5명 × 2팀");
    expect(formatTeamSizesSummary([4, 4, 4, 3])).toBe("4명 × 3팀, 3명 × 1팀");
  });

  it("buildAutoTeams assigns all players uniquely with balanced divisions and club spreading", () => {
    const players: AutoTeamPlayer[] = [
      { memberId: 1, division: "1부", clubName: "A클럽" },
      { memberId: 2, division: "1부", clubName: "A클럽" },
      { memberId: 3, division: "2부", clubName: "B클럽" },
      { memberId: 4, division: "2부", clubName: "B클럽" },
      { memberId: 5, division: "5부", clubName: "A클럽" },
      { memberId: 6, division: "5부", clubName: "A클럽" },
      { memberId: 7, division: "6부", clubName: "B클럽" },
      { memberId: 8, division: "6부", clubName: "B클럽" },
    ];
    const teams = buildAutoTeams(players, 4);
    expect(teams.map((t) => t.length)).toEqual([4, 4]);

    const flat = teams.flat();
    expect(flat).toHaveLength(players.length);
    expect(new Set(flat).size).toBe(players.length);

    const byId = new Map(players.map((p) => [p.memberId, p]));
    const rankSums = teams.map((team) =>
      team.reduce((sum, id) => sum + parseDivisionRank(byId.get(id)?.division), 0),
    );
    expect(rankSums).toEqual([14, 14]);

    for (const team of teams) {
      const aCount = team.filter((id) => byId.get(id)?.clubName === "A클럽").length;
      const bCount = team.filter((id) => byId.get(id)?.clubName === "B클럽").length;
      expect(aCount).toBe(2);
      expect(bCount).toBe(2);
    }
  });

  it("buildAutoTeams returns [] when player count < 4", () => {
    expect(
      buildAutoTeams(
        [
          { memberId: 1, division: "1부" },
          { memberId: 2, division: "2부" },
          { memberId: 3, division: "3부" },
        ],
        2,
      ),
    ).toEqual([]);
  });
});

describe("useAgotStore autoTeamSizeByCompetition", () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage: memoryStorage });
    useAgotStore.setState({
      manualTeamDraftByCompetition: {},
      autoTeamSizeByCompetition: {},
      manualTeamDraftsHydrated: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists, hydrates, and clears autoTeamSize per competition", () => {
    const store = useAgotStore.getState();
    store.setAutoTeamSize("comp-1", 6);
    store.setAutoTeamSize("comp-2", 99);

    expect(useAgotStore.getState().autoTeamSizeByCompetition).toEqual({
      "comp-1": 6,
      "comp-2": 12,
    });
    expect(memoryStorage.getItem(AUTO_TEAM_SIZE_STORAGE_KEY)).toBeTruthy();

    // simulate reload
    useAgotStore.setState({
      autoTeamSizeByCompetition: {},
      manualTeamDraftsHydrated: false,
    });
    useAgotStore.getState().hydrateManualTeamDrafts();

    expect(useAgotStore.getState().autoTeamSizeByCompetition).toEqual({
      "comp-1": 6,
      "comp-2": 12,
    });

    // clearing removes only target competition
    useAgotStore.getState().clearManualTeamDraft("comp-1");
    expect(useAgotStore.getState().autoTeamSizeByCompetition).toEqual({
      "comp-2": 12,
    });
    const persisted = JSON.parse(
      memoryStorage.getItem(AUTO_TEAM_SIZE_STORAGE_KEY) ?? "{}",
    );
    expect(persisted["comp-1"]).toBeUndefined();
    expect(persisted["comp-2"]).toBe(12);
  });
});
