import type {
  GroupStanding,
  NormalizedAgotMatch,
  StandingRow,
} from "./agotData";

function computeRatio(won: number, lost: number): number {
  if (lost === 0) {
    return won > 0 ? Number.POSITIVE_INFINITY : 0;
  }
  return won / lost;
}

function ratioKey(row: StandingRow): string {
  if (row.setRatioDisplay != null && row.setRatioDisplay !== "") {
    return row.setRatioDisplay;
  }
  if (row.setRatio != null && Number.isFinite(row.setRatio)) {
    return row.setRatio.toFixed(2);
  }
  if (row.setsLost === 0) {
    return row.setsWon > 0 ? "INF" : "0.00";
  }
  return (row.setsWon / row.setsLost).toFixed(2);
}

/**
 * Key for identifying rows that are completely tied on
 * wins, losses, draws, setsWon, setsLost, and setRatio.
 */
function statTieKey(row: StandingRow): string {
  return [
    row.wins,
    row.losses,
    row.draws ?? 0,
    row.setsWon,
    row.setsLost,
    ratioKey(row),
  ].join("|");
}

interface HeadToHeadStats {
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  setRatio: number;
  pointsWon: number;
  pointsLost: number;
  pointRatio: number | null;
}

function getMatchWinnerSide(m: NormalizedAgotMatch): "A" | "B" | null {
  if (m.winnerSide === "A" || m.winnerSide === "B") return m.winnerSide;
  if (m.sideASets !== m.sideBSets) {
    return m.sideASets > m.sideBSets ? "A" : "B";
  }
  return null;
}

function computeHeadToHeadStats(
  entryIds: Set<number>,
  groupMatches: NormalizedAgotMatch[],
): Map<number, HeadToHeadStats> {
  const stats = new Map<
    number,
    {
      wins: number;
      losses: number;
      setsWon: number;
      setsLost: number;
      pointsWon: number;
      pointsLost: number;
      allHavePoints: boolean;
      matchCount: number;
    }
  >();

  for (const id of entryIds) {
    stats.set(id, {
      wins: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      pointsWon: 0,
      pointsLost: 0,
      allHavePoints: true,
      matchCount: 0,
    });
  }

  for (const m of groupMatches) {
    if (m.isBye) continue;
    if (m.status !== "COMPLETED" && m.status !== "WALKOVER") continue;
    const aId = m.sideAEntryId;
    const bId = m.sideBEntryId;
    if (aId == null || bId == null || aId === bId) continue;
    if (!entryIds.has(aId) || !entryIds.has(bId)) continue;

    const aStat = stats.get(aId)!;
    const bStat = stats.get(bId)!;
    aStat.matchCount += 1;
    bStat.matchCount += 1;

    const winner = getMatchWinnerSide(m);
    if (winner === "A") {
      aStat.wins += 1;
      bStat.losses += 1;
    } else if (winner === "B") {
      bStat.wins += 1;
      aStat.losses += 1;
    }

    aStat.setsWon += m.sideASets;
    aStat.setsLost += m.sideBSets;
    bStat.setsWon += m.sideBSets;
    bStat.setsLost += m.sideASets;

    if (m.sets.length > 0) {
      for (const s of m.sets) {
        aStat.pointsWon += s.a;
        aStat.pointsLost += s.b;
        bStat.pointsWon += s.b;
        bStat.pointsLost += s.a;
      }
    } else {
      aStat.allHavePoints = false;
      bStat.allHavePoints = false;
    }
  }

  const result = new Map<number, HeadToHeadStats>();
  for (const [id, s] of stats.entries()) {
    result.set(id, {
      wins: s.wins,
      losses: s.losses,
      setsWon: s.setsWon,
      setsLost: s.setsLost,
      setRatio: computeRatio(s.setsWon, s.setsLost),
      pointsWon: s.pointsWon,
      pointsLost: s.pointsLost,
      pointRatio:
        s.matchCount > 0 && s.allHavePoints
          ? computeRatio(s.pointsWon, s.pointsLost)
          : null,
    });
  }
  return result;
}

function compareH2H(a: HeadToHeadStats, b: HeadToHeadStats): number {
  if (a.wins !== b.wins) return b.wins - a.wins;
  if (a.losses !== b.losses) return a.losses - b.losses;
  if (a.setRatio !== b.setRatio) return b.setRatio - a.setRatio;
  const aSetDiff = a.setsWon - a.setsLost;
  const bSetDiff = b.setsWon - b.setsLost;
  if (aSetDiff !== bSetDiff) return bSetDiff - aSetDiff;
  if (
    a.pointRatio != null &&
    b.pointRatio != null &&
    a.pointRatio !== b.pointRatio
  ) {
    return b.pointRatio - a.pointRatio;
  }
  return 0;
}

interface RankedBucketEntry {
  row: StandingRow;
  originalIndex: number;
  strictlyAheadOfPrev: boolean;
}

function resolveTiedBucket(
  bucket: { row: StandingRow; originalIndex: number }[],
  groupMatches: NormalizedAgotMatch[],
): RankedBucketEntry[] {
  if (bucket.length <= 1) {
    return bucket.map((item) => ({ ...item, strictlyAheadOfPrev: true }));
  }

  const entryIds = new Set(bucket.map((item) => item.row.entryId));
  const h2h = computeHeadToHeadStats(entryIds, groupMatches);

  const sorted = [...bucket].sort((a, b) => {
    const cmp = compareH2H(h2h.get(a.row.entryId)!, h2h.get(b.row.entryId)!);
    if (cmp !== 0) return cmp;
    return a.originalIndex - b.originalIndex;
  });

  const output: RankedBucketEntry[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (
      j < sorted.length &&
      compareH2H(
        h2h.get(sorted[i].row.entryId)!,
        h2h.get(sorted[j].row.entryId)!,
      ) === 0
    ) {
      j++;
    }
    const sub = sorted.slice(i, j);
    if (sub.length > 1 && sub.length < bucket.length) {
      const subResolved = resolveTiedBucket(sub, groupMatches);
      subResolved.forEach((item, idx) => {
        output.push({
          ...item,
          strictlyAheadOfPrev: idx === 0 ? true : item.strictlyAheadOfPrev,
        });
      });
    } else {
      sub.forEach((item, idx) => {
        output.push({
          ...item,
          strictlyAheadOfPrev: idx === 0,
        });
      });
    }
    i = j;
  }

  return output;
}

/**
 * When teams in the same group have identical wins, losses, setsWon, setsLost,
 * and setRatio, breaks the tie using their direct head-to-head match results
 * (winner of head-to-head ranks higher) and updates their rank numbers accordingly.
 */
export function applyHeadToHeadTieBreaker(
  groups: GroupStanding[],
  matches: NormalizedAgotMatch[],
): GroupStanding[] {
  if (!groups.length || !matches.length) return groups;

  return groups.map((group) => {
    if (group.rows.length <= 1) return group;

    const groupIdStr = String(group.groupId);
    const groupMatches = matches.filter(
      (m) => m.isGroupStage && (!m.groupId || m.groupId === groupIdStr),
    );
    if (!groupMatches.length) return group;

    const newRows: StandingRow[] = [];
    let i = 0;
    while (i < group.rows.length) {
      const key = statTieKey(group.rows[i]);
      let j = i + 1;
      while (j < group.rows.length && statTieKey(group.rows[j]) === key) {
        j++;
      }

      if (j - i === 1) {
        newRows.push(group.rows[i]);
      } else {
        const bucket = group.rows.slice(i, j).map((row, offset) => ({
          row,
          originalIndex: i + offset,
        }));
        const originalRanks = bucket
          .map((b) => b.row.rank)
          .sort((a, b) => a - b);
        const startRank = originalRanks[0] ?? i + 1;
        const hadDistinctRanks =
          new Set(originalRanks).size === originalRanks.length;

        const resolved = resolveTiedBucket(bucket, groupMatches);
        let currentRank = startRank;
        resolved.forEach((entry, offset) => {
          if (offset > 0) {
            if (entry.strictlyAheadOfPrev || hadDistinctRanks) {
              currentRank = hadDistinctRanks
                ? originalRanks[offset]
                : startRank + offset;
            }
          }
          newRows.push({
            ...entry.row,
            rank: currentRank,
          });
        });
      }

      i = j;
    }

    return {
      ...group,
      rows: newRows,
    };
  });
}
