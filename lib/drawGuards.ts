import type {
  DrawGroupItem,
  DrawKnockoutRound,
  EntryResponse,
} from "./agotData";

function isByeMatch(raw: Record<string, unknown>): boolean {
  return String(raw.isBye ?? "N") === "Y";
}

/**
 * Returns true if a non-bye match has any recorded result or active progress.
 */
export function isMatchRecorded(match: unknown): boolean {
  if (!match || typeof match !== "object") return false;
  const raw = match as Record<string, unknown>;
  if (isByeMatch(raw)) return false;

  const status = String(raw.status ?? "");
  if (
    status === "COMPLETED" ||
    status === "IN_PROGRESS" ||
    status === "WALKOVER"
  ) {
    return true;
  }

  const sideASets = Number(raw.sideASets ?? raw.sideAWins ?? 0);
  const sideBSets = Number(raw.sideBSets ?? raw.sideBWins ?? 0);
  if (sideASets > 0 || sideBSets > 0) {
    return true;
  }

  if (Array.isArray(raw.sets) && raw.sets.length > 0) {
    return true;
  }

  const winnerSide = String(raw.winnerSide ?? "");
  if (
    winnerSide === "A" ||
    winnerSide === "B" ||
    winnerSide === "SIDE_A" ||
    winnerSide === "SIDE_B" ||
    winnerSide === "DRAW"
  ) {
    return true;
  }

  return false;
}

/**
 * Returns true if any group-stage match has recorded results or is in progress.
 */
export function hasGroupMatchRecords(
  groups: readonly DrawGroupItem[],
): boolean {
  return groups.some((group) =>
    (group.matches ?? []).some((match) => isMatchRecorded(match)),
  );
}

/**
 * Returns true if the knockout tournament has started (any non-bye match is
 * called, in progress, completed, walkover, or has recorded scores/winner).
 */
export function hasKnockoutInProgress(
  knockout: readonly DrawKnockoutRound[],
): boolean {
  return knockout.some((round) =>
    (round.matches ?? []).some((match) => {
      if (!match || typeof match !== "object") return false;
      const raw = match as unknown as Record<string, unknown>;
      if (isByeMatch(raw)) return false;
      if (String(raw.status ?? "") === "CALLED") return true;
      return isMatchRecorded(raw);
    }),
  );
}

export interface GroupEditDraft {
  groupId: number;
  groupName: string;
  entries: EntryResponse[];
}

export function createGroupEditDraft(
  groups: readonly DrawGroupItem[],
): GroupEditDraft[] {
  return groups.map((g) => ({
    groupId: g.groupId,
    groupName: g.groupName,
    entries: [...g.entries],
  }));
}

export function moveEntryBetweenGroups(
  draft: readonly GroupEditDraft[],
  entryId: number,
  fromGroupId: number,
  toGroupId: number,
): GroupEditDraft[] {
  if (fromGroupId === toGroupId) return [...draft];

  const source = draft.find((g) => g.groupId === fromGroupId);
  const target = draft.find((g) => g.groupId === toGroupId);
  if (!source || !target) return [...draft];

  const moving = source.entries.find((e) => e.entryId === entryId);
  if (!moving) return [...draft];

  return draft.map((g) => {
    if (g.groupId === fromGroupId) {
      return {
        ...g,
        entries: g.entries.filter((e) => e.entryId !== entryId),
      };
    }
    if (g.groupId === toGroupId) {
      return {
        ...g,
        entries: [...g.entries, moving],
      };
    }
    return g;
  });
}

export function reorderEntryInGroup(
  draft: readonly GroupEditDraft[],
  groupId: number,
  entryId: number,
  direction: "up" | "down",
): GroupEditDraft[] {
  return draft.map((g) => {
    if (g.groupId !== groupId) return g;
    const idx = g.entries.findIndex((e) => e.entryId === entryId);
    if (idx < 0) return g;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= g.entries.length) return g;

    const nextEntries = [...g.entries];
    const [moved] = nextEntries.splice(idx, 1);
    nextEntries.splice(targetIdx, 0, moved);
    return {
      ...g,
      entries: nextEntries,
    };
  });
}
