import { describe, expect, it } from "vitest";
import {
  normalizeAgotMatch,
  type DrawKnockoutRound,
  type DrawResponse,
  type EntryResponse,
  type GroupStanding,
  type NormalizedAgotMatch,
} from "@/lib/agotData";
import {
  applyHeadToHeadTieBreaker,
  buildCompetitionParticipants,
  deriveKnockoutAwards,
} from "@/lib/standings";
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

function makeKnockoutMatch(params: {
  id: number;
  matchCode: string;
  roundLabel: string;
  sideAEntryId: number;
  sideBEntryId: number;
  sideAName: string;
  sideBName: string;
  sideASets: number;
  sideBSets: number;
  winnerSide?: "SIDE_A" | "SIDE_B" | "A" | "B";
  status?: "COMPLETED" | "SCHEDULED" | "WALKOVER";
}): Match {
  return {
    matchId: params.id,
    matchCode: params.matchCode,
    stage: "KNOCKOUT",
    roundLabel: params.roundLabel,
    sideAEntryId: params.sideAEntryId,
    sideBEntryId: params.sideBEntryId,
    sideAName: params.sideAName,
    sideBName: params.sideBName,
    sideASets: params.sideASets,
    sideBSets: params.sideBSets,
    winnerSide: params.winnerSide,
    status: params.status ?? "COMPLETED",
    isBye: "N",
  } as unknown as Match;
}

describe("deriveKnockoutAwards", () => {
  it("derives 1st, 2nd, and joint 3rd place teams from completed 8강/4강/결승 results", () => {
    const knockout: DrawKnockoutRound[] = [
      {
        round: 1,
        roundLabel: "8강",
        matches: [
          makeKnockoutMatch({
            id: 1,
            matchCode: "T-01",
            roundLabel: "8강",
            sideAEntryId: 7,
            sideBEntryId: 2,
            sideAName: "7팀 (김승실 / 윤진용 / 신순희 / 오대진 / 김옥형)",
            sideBName: "2팀 (한경구 / 강희준 / 정영옥 / 이지윤)",
            sideASets: 5,
            sideBSets: 2,
            winnerSide: "SIDE_A",
          }),
          makeKnockoutMatch({
            id: 2,
            matchCode: "T-02",
            roundLabel: "8강",
            sideAEntryId: 4,
            sideBEntryId: 1,
            sideAName: "4팀 (나신철 / 김현아 / 이용희 / 이지원)",
            sideBName: "1팀 (오우근 / 윤미자 / 황미정 / 조성철)",
            sideASets: 3,
            sideBSets: 4,
            winnerSide: "SIDE_B",
          }),
          makeKnockoutMatch({
            id: 3,
            matchCode: "T-03",
            roundLabel: "8강",
            sideAEntryId: 6,
            sideBEntryId: 13,
            sideAName: "6팀 (배찬석 / 정찬희 / 정설 / 박유태)",
            sideBName: "13팀 (박남용 / 배석민 / 유병천 / 임영주)",
            sideASets: 4,
            sideBSets: 3,
            winnerSide: "SIDE_A",
          }),
          makeKnockoutMatch({
            id: 4,
            matchCode: "T-04",
            roundLabel: "8강",
            sideAEntryId: 9,
            sideBEntryId: 8,
            sideAName: "9팀 (선상국 / 서미영 / 이태구 / 박승현 / 조창갑)",
            sideBName: "8팀 (강현우 / 김미혜 / 이미순 / 김종일)",
            sideASets: 4,
            sideBSets: 3,
            winnerSide: "SIDE_A",
          }),
        ],
      },
      {
        round: 2,
        roundLabel: "4강",
        matches: [
          makeKnockoutMatch({
            id: 5,
            matchCode: "T-05",
            roundLabel: "4강",
            sideAEntryId: 7,
            sideBEntryId: 1,
            sideAName: "7팀 (김승실 / 윤진용 / 신순희 / 오대진 / 김옥형)",
            sideBName: "1팀 (오우근 / 윤미자 / 황미정 / 조성철)",
            sideASets: 3,
            sideBSets: 4,
            winnerSide: "SIDE_B",
          }),
          makeKnockoutMatch({
            id: 6,
            matchCode: "T-06",
            roundLabel: "4강",
            sideAEntryId: 6,
            sideBEntryId: 9,
            sideAName: "6팀 (배찬석 / 정찬희 / 정설 / 박유태)",
            sideBName: "9팀 (선상국 / 서미영 / 이태구 / 박승현 / 조창갑)",
            sideASets: 3,
            sideBSets: 4,
            winnerSide: "SIDE_B",
          }),
        ],
      },
      {
        round: 3,
        roundLabel: "결승",
        matches: [
          makeKnockoutMatch({
            id: 7,
            matchCode: "T-07",
            roundLabel: "결승",
            sideAEntryId: 1,
            sideBEntryId: 9,
            sideAName: "1팀 (오우근 / 윤미자 / 황미정 / 조성철)",
            sideBName: "9팀 (선상국 / 서미영 / 이태구 / 박승현 / 조창갑)",
            sideASets: 3,
            sideBSets: 4,
            winnerSide: "SIDE_B",
          }),
        ],
      },
    ];

    const awards = deriveKnockoutAwards(knockout);
    expect(awards.map((a) => ({ place: a.place, entryId: a.entryId, name: a.displayName }))).toEqual([
      {
        place: 1,
        entryId: 9,
        name: "9팀 (선상국 / 서미영 / 이태구 / 박승현 / 조창갑)",
      },
      {
        place: 2,
        entryId: 1,
        name: "1팀 (오우근 / 윤미자 / 황미정 / 조성철)",
      },
      {
        place: 3,
        entryId: 7,
        name: "7팀 (김승실 / 윤진용 / 신순희 / 오대진 / 김옥형)",
      },
      {
        place: 3,
        entryId: 6,
        name: "6팀 (배찬석 / 정찬희 / 정설 / 박유태)",
      },
    ]);
  });

  it("ignores scheduled matches that have not completed", () => {
    const knockout: DrawKnockoutRound[] = [
      {
        round: 1,
        roundLabel: "결승",
        matches: [
          makeKnockoutMatch({
            id: 1,
            matchCode: "T-01",
            roundLabel: "결승",
            sideAEntryId: 1,
            sideBEntryId: 2,
            sideAName: "1팀",
            sideBName: "2팀",
            sideASets: 0,
            sideBSets: 0,
            status: "SCHEDULED",
          }),
        ],
      },
    ];

    expect(deriveKnockoutAwards(knockout)).toEqual([]);
  });
});

describe("buildCompetitionParticipants", () => {
  it("returns only entries participating in the competition draw, excluding unattended or individual pre-registration entries", () => {
    const draw: DrawResponse = {
      competitionId: 10,
      competitionName: "단체전",
      hasDraw: true,
      attendedEntryCount: 2,
      groups: [
        {
          groupId: 1,
          groupName: "A조",
          entries: [
            {
              entryId: 201,
              entryNo: 1,
              entryKind: "TEAM",
              displayName: "1팀 (홍길동 / 김철수)",
              clubLabel: "성산탁구클럽",
              members: [],
              attended: true,
            },
            {
              entryId: 202,
              entryNo: 2,
              entryKind: "TEAM",
              displayName: "2팀 (이영희 / 박민수)",
              clubLabel: "성산탁구클럽",
              members: [],
              attended: true,
            },
          ],
        },
      ],
      knockout: [],
    };

    const allEntries: EntryResponse[] = [
      {
        entryId: 101,
        entryNo: 1,
        entryKind: "INDIVIDUAL",
        displayName: "홍길동",
        clubLabel: "성산탁구클럽",
        members: [],
        attended: true,
      },
      {
        entryId: 102,
        entryNo: 2,
        entryKind: "INDIVIDUAL",
        displayName: "불참자",
        clubLabel: "성산탁구클럽",
        members: [],
        attended: false,
      },
      ...draw.groups[0].entries,
    ];

    const participants = buildCompetitionParticipants({
      draw,
      entries: allEntries,
      isTeam: true,
    });

    expect(participants.map((p) => p.entryId)).toEqual([201, 202]);
  });

  it("falls back to attended entries when draw does not exist yet", () => {
    const entries: EntryResponse[] = [
      {
        entryId: 1,
        entryNo: 1,
        displayName: "출전선수",
        clubLabel: "A클럽",
        members: [],
        attended: true,
      },
      {
        entryId: 2,
        entryNo: 2,
        displayName: "미출전선수",
        clubLabel: "B클럽",
        members: [],
        attended: false,
      },
    ];

    const participants = buildCompetitionParticipants({
      draw: null,
      entries,
      isTeam: false,
    });

    expect(participants.map((p) => p.entryId)).toEqual([1]);
  });
});
