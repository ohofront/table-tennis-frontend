import { describe, expect, it } from "vitest";
import type {
  DrawGroupItem,
  DrawKnockoutRound,
  EntryResponse,
} from "@/lib/agotData";
import {
  createGroupEditDraft,
  hasGroupMatchRecords,
  hasKnockoutInProgress,
  moveEntryBetweenGroups,
  reorderEntryInGroup,
} from "@/lib/drawGuards";
import type { Match } from "@/lib/types";

function makeEntry(entryId: number, name: string): EntryResponse {
  return {
    entryId,
    entryNo: entryId,
    displayName: name,
    members: [],
    attended: true,
  };
}

function makeRawMatch(overrides: Record<string, unknown>): Match {
  return {
    matchId: 1,
    status: "SCHEDULED",
    sideASets: 0,
    sideBSets: 0,
    isBye: "N",
    ...overrides,
  } as unknown as Match;
}

describe("drawGuards", () => {
  it("detects group match records accurately", () => {
    const emptyGroups: DrawGroupItem[] = [
      {
        groupId: 1,
        groupName: "A조",
        entries: [makeEntry(1, "1팀"), makeEntry(2, "2팀")],
        matches: [makeRawMatch({ status: "SCHEDULED" })],
      },
    ];
    expect(hasGroupMatchRecords(emptyGroups)).toBe(false);

    const recordedGroups: DrawGroupItem[] = [
      {
        groupId: 1,
        groupName: "A조",
        entries: [makeEntry(1, "1팀"), makeEntry(2, "2팀")],
        matches: [
          makeRawMatch({ status: "SCHEDULED" }),
          makeRawMatch({ status: "COMPLETED", sideASets: 4, sideBSets: 3 }),
        ],
      },
    ];
    expect(hasGroupMatchRecords(recordedGroups)).toBe(true);
  });

  it("ignores bye matches when checking group records and knockout progress", () => {
    const groupsWithByeOnly: DrawGroupItem[] = [
      {
        groupId: 1,
        groupName: "A조",
        entries: [makeEntry(1, "1팀")],
        matches: [makeRawMatch({ status: "COMPLETED", isBye: "Y" })],
      },
    ];
    expect(hasGroupMatchRecords(groupsWithByeOnly)).toBe(false);

    const knockoutWithByeOnly: DrawKnockoutRound[] = [
      {
        round: 1,
        roundLabel: "8강",
        matches: [
          makeRawMatch({ status: "COMPLETED", isBye: "Y" }),
          makeRawMatch({ status: "SCHEDULED", isBye: "N" }),
        ],
      },
    ];
    expect(hasKnockoutInProgress(knockoutWithByeOnly)).toBe(false);
  });

  it("detects knockout tournament in progress or completed", () => {
    const scheduledKnockout: DrawKnockoutRound[] = [
      {
        round: 1,
        roundLabel: "8강",
        matches: [makeRawMatch({ status: "SCHEDULED" })],
      },
    ];
    expect(hasKnockoutInProgress(scheduledKnockout)).toBe(false);

    const activeKnockout: DrawKnockoutRound[] = [
      {
        round: 1,
        roundLabel: "8강",
        matches: [
          makeRawMatch({ status: "COMPLETED", sideASets: 5, sideBSets: 2 }),
          makeRawMatch({ status: "SCHEDULED" }),
        ],
      },
    ];
    expect(hasKnockoutInProgress(activeKnockout)).toBe(true);
  });

  it("moves entries between groups and reorders within a group", () => {
    const groups: DrawGroupItem[] = [
      {
        groupId: 53,
        groupName: "A조",
        entries: [makeEntry(1, "1팀"), makeEntry(3, "3팀")],
      },
      {
        groupId: 54,
        groupName: "B조",
        entries: [makeEntry(2, "2팀"), makeEntry(4, "4팀")],
      },
    ];

    const draft = createGroupEditDraft(groups);
    const moved = moveEntryBetweenGroups(draft, 1, 53, 54);
    expect(moved[0].entries.map((e) => e.entryId)).toEqual([3]);
    expect(moved[1].entries.map((e) => e.entryId)).toEqual([2, 4, 1]);

    const reordered = reorderEntryInGroup(moved, 54, 1, "up");
    expect(reordered[1].entries.map((e) => e.entryId)).toEqual([2, 1, 4]);
  });
});
