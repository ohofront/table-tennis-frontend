import { describe, expect, it } from "vitest";
import {
  AUDIT_ACTION_LABELS,
  getAuditActionLabel,
} from "@/lib/tournamentSettings";

describe("getAuditActionLabel", () => {
  it("maps all defined audit action codes to Korean labels", () => {
    const expected: Record<string, string> = {
      GROUP_AUTO_ASSIGN: "조 자동 배정",
      GROUP_MOVE_PARTICIPANT: "조 참가자 이동",
      GROUP_FINALIZE: "조 순위 확정",
      GROUP_UNFINALIZE: "조 순위 확정 취소",
      BRACKET_GENERATE: "대진표 생성",
      BRACKET_REGENERATE: "대진표 재생성",
      MATCH_STATUS_CHANGE: "경기 상태 변경",
      MATCH_SCORE_UPDATE: "경기 점수 수정",
      TOURNAMENT_FINALIZE: "대회 확정",
      TOURNAMENT_UNFINALIZE: "대회 확정 취소",
    };

    expect(Object.keys(AUDIT_ACTION_LABELS)).toHaveLength(
      Object.keys(expected).length,
    );

    for (const [code, label] of Object.entries(expected)) {
      expect(getAuditActionLabel(code)).toBe(label);
    }
  });

  it("falls back to the original action string for unmapped codes", () => {
    expect(getAuditActionLabel("NEW_FUTURE_ACTION")).toBe("NEW_FUTURE_ACTION");
    expect(getAuditActionLabel("조별 순위 확정")).toBe("조별 순위 확정");
    expect(getAuditActionLabel("toString")).toBe("toString");
  });

  it("returns '-' when action is missing or empty", () => {
    expect(getAuditActionLabel(undefined)).toBe("-");
    expect(getAuditActionLabel(null)).toBe("-");
    expect(getAuditActionLabel("")).toBe("-");
  });
});
