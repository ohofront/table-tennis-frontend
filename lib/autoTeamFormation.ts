export const AUTO_TEAM_SIZE_OPTIONS = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
] as const;

export const DEFAULT_AUTO_TEAM_SIZE = 4;
export const MIN_AUTO_TEAM_PLAYERS = 4;

export interface AutoTeamPlayer {
  memberId: number;
  division?: string | null;
  openDivision?: string | null;
  clubName?: string | null;
}

const DIVISION_RANK_MAP: Record<string, number> = {
  "-3부": -3,
  "-2부": -2,
  "-1부": -1,
  "0부": 0,
  "1부": 1,
  "2부": 2,
  "3부": 3,
  "4부": 4,
  "5부": 5,
  "6부": 6,
  "7부": 7,
  "8부": 8,
  "9부": 9,
  "10부": 10,
  "11부": 11,
  "12부": 12,
  "13부": 13,
  선수부: -2,
  ACE: -1,
  희망부: 14,
};

export function sanitizeAutoTeamSize(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_AUTO_TEAM_SIZE;
  const intVal = Math.trunc(num);
  if (intVal < AUTO_TEAM_SIZE_OPTIONS[0]) return AUTO_TEAM_SIZE_OPTIONS[0];
  const maxVal = AUTO_TEAM_SIZE_OPTIONS[AUTO_TEAM_SIZE_OPTIONS.length - 1];
  if (intVal > maxVal) return maxVal;
  return intVal;
}

export function parseDivisionRank(division?: string | null): number {
  const raw = (division ?? "").trim();
  if (!raw) return 99;
  if (Object.prototype.hasOwnProperty.call(DIVISION_RANK_MAP, raw)) {
    return DIVISION_RANK_MAP[raw];
  }
  const upper = raw.toUpperCase();
  if (upper === "ACE") return -1;
  const match = raw.match(/(-?\d+)\s*부/);
  if (match) return Number(match[1]);
  return 99;
}

export function calculateAutoTeamSizes(
  playerCount: number,
  targetSize: number,
): number[] {
  if (!Number.isFinite(playerCount) || playerCount < MIN_AUTO_TEAM_PLAYERS) {
    return [];
  }
  const total = Math.trunc(playerCount);
  const k = sanitizeAutoTeamSize(targetSize);
  const maxTeams = Math.floor(total / 2);

  let bestSizes: number[] = [];
  let bestScore: [number, number, number, number] | null = null;

  for (let teamCount = 2; teamCount <= maxTeams; teamCount += 1) {
    const base = Math.floor(total / teamCount);
    const rem = total % teamCount;
    const sizes: number[] = [];
    for (let i = 0; i < teamCount; i += 1) {
      sizes.push(i < rem ? base + 1 : base);
    }

    let maxDev = 0;
    let totalDev = 0;
    let exactCount = 0;
    for (const s of sizes) {
      const dev = Math.abs(s - k);
      if (dev > maxDev) maxDev = dev;
      totalDev += dev;
      if (s === k) exactCount += 1;
    }

    const score: [number, number, number, number] = [
      maxDev,
      totalDev,
      -exactCount,
      -base,
    ];

    if (
      !bestScore ||
      score[0] < bestScore[0] ||
      (score[0] === bestScore[0] && score[1] < bestScore[1]) ||
      (score[0] === bestScore[0] &&
        score[1] === bestScore[1] &&
        score[2] < bestScore[2]) ||
      (score[0] === bestScore[0] &&
        score[1] === bestScore[1] &&
        score[2] === bestScore[2] &&
        score[3] < bestScore[3])
    ) {
      bestScore = score;
      bestSizes = sizes;
    }
  }

  return bestSizes;
}

export function formatTeamSizesSummary(sizes: number[]): string {
  if (sizes.length === 0) return "";
  const counts = new Map<number, number>();
  for (const s of sizes) {
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([size, count]) => `${size}명 × ${count}팀`)
    .join(", ");
}

export function buildAutoTeams(
  players: AutoTeamPlayer[],
  targetSize: number,
): number[][] {
  const teamSizes = calculateAutoTeamSizes(players.length, targetSize);
  if (teamSizes.length < 2) return [];

  const sorted = [...players].sort((a, b) => {
    const rankDiff =
      parseDivisionRank(a.division) - parseDivisionRank(b.division);
    if (rankDiff !== 0) return rankDiff;
    const clubA = (a.clubName ?? "").trim();
    const clubB = (b.clubName ?? "").trim();
    if (clubA !== clubB) return clubA.localeCompare(clubB, "ko");
    return a.memberId - b.memberId;
  });

  const teams = teamSizes.map(() => ({
    memberIds: [] as number[],
    rankSum: 0,
    clubCounts: new Map<string, number>(),
  }));

  let cursor = 0;
  const maxSlots = teamSizes[0];

  for (let slot = 0; slot < maxSlots; slot += 1) {
    const eligible = [] as number[];
    for (let i = 0; i < teams.length; i += 1) {
      if (teams[i].memberIds.length === slot && slot < teamSizes[i]) {
        eligible.push(i);
      }
    }
    if (eligible.length === 0) break;

    const remaining = new Set<number>(eligible);
    const slice = sorted.slice(cursor, cursor + eligible.length);
    cursor += slice.length;

    const ascendingTieBreak = slot % 2 === 0;

    for (const player of slice) {
      const clubKey = (player.clubName ?? "").trim();
      const playerRank = parseDivisionRank(player.division);
      const effectiveRank = playerRank === 99 ? 10 : playerRank;

      let chosenIdx = -1;
      let bestClubCount = Infinity;
      let bestRankSum = -Infinity;

      for (const teamIdx of remaining) {
        const team = teams[teamIdx];
        const sameClubCount = clubKey
          ? (team.clubCounts.get(clubKey) ?? 0)
          : 0;
        const isBetter =
          chosenIdx === -1 ||
          sameClubCount < bestClubCount ||
          (sameClubCount === bestClubCount && team.rankSum > bestRankSum) ||
          (sameClubCount === bestClubCount &&
            team.rankSum === bestRankSum &&
            (ascendingTieBreak ? teamIdx < chosenIdx : teamIdx > chosenIdx));

        if (isBetter) {
          chosenIdx = teamIdx;
          bestClubCount = sameClubCount;
          bestRankSum = team.rankSum;
        }
      }

      if (chosenIdx !== -1) {
        const target = teams[chosenIdx];
        target.memberIds.push(player.memberId);
        target.rankSum += effectiveRank;
        if (clubKey) {
          target.clubCounts.set(
            clubKey,
            (target.clubCounts.get(clubKey) ?? 0) + 1,
          );
        }
        remaining.delete(chosenIdx);
      }
    }
  }

  return teams.map((t) => t.memberIds);
}
