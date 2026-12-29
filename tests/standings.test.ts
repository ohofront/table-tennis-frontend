import { describe, expect, it } from "vitest";
import {
  normalizeAgotMatch,
  type GroupStanding,
  type NormalizedAgotMatch,
} from "@/lib/agotData";
import { applyHeadToHeadTieBreaker } from "@/lib/standings";
import type { Match } from "@/lib/types";

function makeGroupMatch(params: {
  id: number;
  groupId: number;
  sideAEntryId: number;
  sideBEntryId: number;
  sideASets: number;
  sideBSets: number;
  winnerSide?: "SIDE_A" | "SIDE_B" | "DRAW";
  status?: "COMPLETED" | "SCHEDULED" | "WALKOVER";
}): NormalizedAgotMatch {
  const raw = {
    matchId: params.id,
    stage: "GROUP",
    groupId: params.groupId,
    groupName: "A조",
    sideAEntryId: params.sideAEntryId,
    sideBEntryId: params.sideBEntryId,
    sideAName: `팀${params.sideAEntryId}`,
    sideBName: `팀${params.sideBEntryId}`,
    sideASets: params.sideASets,
    sideBSets: params.sideBSets,
    winnerSide: params.winnerSide,
    status: params.status ?? "COMPLETED",
    isBye: "N",
  } as unknown as Match;
  return normalizeAgotMatch(raw, params.id - 1, 7);
}

describe("applyHeadToHeadTieBreaker", () => {
  it("places head-to-head winner ahead when wins, losses, setsWon, setsLost, and setRatio are identical (Group A 1팀 vs 13팀)", () => {
    const groups: GroupStanding[] = [
      {
        groupId: 53,
        groupName: "A조",
        finalized: false,
        tieUnresolved: false,
        rows: [
          {
            rank: 1,
            entryId: 348,
            displayName: "7팀",
            played: 6,
            wins: 5,
            losses: 1,
            setsWon: 26,
            setsLost: 16,
            setRatio: 1.63,
            setRatioDisplay: "1.63",
            status: "CONFIRMED",
          },
          {
            rank: 2,
            entryId: 350,
            displayName: "9팀",
            played: 6,
            wins: 4,
            losses: 2,
            setsWon: 22,
            setsLost: 20,
            setRatio: 1.1,
            setRatioDisplay: "1.10",
            status: "CONFIRMED",
          },
          {
            rank: 3,
            entryId: 342,
            displayName: "1팀",
            played: 6,
            wins: 3,
            losses: 3,
            setsWon: 22,
            setsLost: 20,
            setRatio: 1.1,
            setRatioDisplay: "1.10",
            status: "CONFIRMED",
          },
          {
            rank: 4,
            entryId: 354,
            displayName: "13팀",
            played: 6,
            wins: 3,
            losses: 3,
            setsWon: 22,
            setsLost: 20,
            setRatio: 1.1,
            setRatioDisplay: "1.10",
            status: "CONFIRMED",
          },
          {
            rank: 5,
            entryId: 346,
            displayName: "5팀",
            played: 6,
            wins: 3,
            losses: 3,
            setsWon: 21,
            setsLost: 21,
            setRatio: 1.0,
            setRatioDisplay: "1.00",
            status: "CONFIRMED",
          },
        ],
      },
    ];

    const matches: NormalizedAgotMatch[] = [
      // L-07: 1팀(342) vs 13팀(354) -> 3 : 4 (13팀 승)
      makeGroupMatch({
        id: 7,
        groupId: 53,
        sideAEntryId: 342,
        sideBEntryId: 354,
        sideASets: 3,
        sideBSets: 4,
        winnerSide: "SIDE_B",
      }),
      // L-21: 13팀(354) vs 5팀(346) -> 3 : 4 (5팀 승)
      makeGroupMatch({
        id: 21,
        groupId: 53,
        sideAEntryId: 354,
        sideBEntryId: 346,
        sideASets: 3,
        sideBSets: 4,
        winnerSide: "SIDE_B",
      }),
      // L-31: 1팀(342) vs 5팀(346) -> 5 : 2 (1팀 승)
      makeGroupMatch({
        id: 31,
        groupId: 53,
        sideAEntryId: 342,
        sideBEntryId: 346,
        sideASets: 5,
        sideBSets: 2,
        winnerSide: "SIDE_A",
      }),
    ];

    const result = applyHeadToHeadTieBreaker(groups, matches);
    const rows = result[0].rows;

    expect(rows.map((r) => ({ rank: r.rank, name: r.displayName }))).toEqual([
      { rank: 1, name: "7팀" },
      { rank: 2, name: "9팀" },
      { rank: 3, name: "13팀" },
      { rank: 4, name: "1팀" },
      { rank: 5, name: "5팀" },
    ]);
  });

  it("does not reorder teams whose setsWon/setsLost/setRatio differ", () => {
    const groups: GroupStanding[] = [
      {
        groupId: 54,
        groupName: "B조",
        finalized: true,
        tieUnresolved: false,
        rows: [
          {
            rank: 2,
            entryId: 345,
            displayName: "4팀",
            played: 5,
            wins: 3,
            losses: 2,
            setsWon: 19,
            setsLost: 16,
            setRatio: 1.19,
            setRatioDisplay: "1.19",
          },
          {
            rank: 3,
            entryId: 349,
            displayName: "8팀",
            played: 5,
            wins: 3,
            losses: 2,
            setsWon: 20,
            setsLost: 15,
            setRatio: 1.33,
            setRatioDisplay: "1.33",
          },
        ],
      },
    ];

    const matches = [
      makeGroupMatch({
        id: 1,
        groupId: 54,
        sideAEntryId: 345,
        sideBEntryId: 349,
        sideASets: 2,
        sideBSets: 5,
        winnerSide: "SIDE_B",
      }),
    ];

    const result = applyHeadToHeadTieBreaker(groups, matches);
    expect(result[0].rows.map((r) => r.displayName)).toEqual(["4팀", "8팀"]);
  });

  it("preserves original order when tied teams have not played yet", () => {
    const groups: GroupStanding[] = [
      {
        groupId: 53,
        groupName: "A조",
        finalized: false,
        tieUnresolved: true,
        rows: [
          {
            rank: 3,
            entryId: 101,
            displayName: "A팀",
            played: 4,
            wins: 2,
            losses: 2,
            setsWon: 12,
            setsLost: 12,
            setRatio: 1.0,
            setRatioDisplay: "1.00",
          },
          {
            rank: 3,
            entryId: 102,
            displayName: "B팀",
            played: 4,
            wins: 2,
            losses: 2,
            setsWon: 12,
            setsLost: 12,
            setRatio: 1.0,
            setRatioDisplay: "1.00",
          },
        ],
      },
    ];

    const matches = [
      makeGroupMatch({
        id: 10,
        groupId: 53,
        sideAEntryId: 101,
        sideBEntryId: 102,
        sideASets: 0,
        sideBSets: 0,
        status: "SCHEDULED",
      }),
    ];

    const result = applyHeadToHeadTieBreaker(groups, matches);
    expect(result[0].rows.map((r) => ({ rank: r.rank, id: r.entryId }))).toEqual([
      { rank: 3, id: 101 },
      { rank: 3, id: 102 },
    ]);
  });

  it("separates shared ranks when head-to-head breaks an unresolved tie", () => {
    const groups: GroupStanding[] = [
      {
        groupId: 53,
        groupName: "A조",
        finalized: false,
        tieUnresolved: true,
        rows: [
          {
            rank: 3,
            entryId: 101,
            displayName: "A팀",
            played: 4,
            wins: 2,
            losses: 2,
            setsWon: 12,
            setsLost: 12,
            setRatio: 1.0,
            setRatioDisplay: "1.00",
          },
          {
            rank: 3,
            entryId: 102,
            displayName: "B팀",
            played: 4,
            wins: 2,
            losses: 2,
            setsWon: 12,
            setsLost: 12,
            setRatio: 1.0,
            setRatioDisplay: "1.00",
          },
        ],
      },
    ];

    const matches = [
      makeGroupMatch({
        id: 10,
        groupId: 53,
        sideAEntryId: 101,
        sideBEntryId: 102,
        sideASets: 2,
        sideBSets: 4,
        winnerSide: "SIDE_B",
      }),
    ];

    const result = applyHeadToHeadTieBreaker(groups, matches);
    expect(result[0].rows.map((r) => ({ rank: r.rank, id: r.entryId }))).toEqual([
      { rank: 3, id: 102 },
      { rank: 4, id: 101 },
    ]);
  });
});
