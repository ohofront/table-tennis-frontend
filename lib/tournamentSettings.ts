import type { TournamentRules } from "./types";

export const DEFAULT_TOURNAMENT_RULES: TournamentRules = {
  bestOf: 5,
  targetScore: 11,
  deuceEnabled: true,
  timeoutCount: 1,
  winPoints: 2,
  lossPoints: 1,
  walkoverLossPoints: 0,
  forfeitLossPoints: 0,
  tieBreakOrder: ["승자승", "세트득실", "점수득실", "관리자 결정"],
  includeWalkoverInStats: true,
  courtCount: 8,
  allowPublicResults: true,
};

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  targetLabel?: string | null;
  reason: string;
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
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

export function getAuditActionLabel(action?: string | null): string {
  if (!action) return "-";
  return Object.prototype.hasOwnProperty.call(AUDIT_ACTION_LABELS, action)
    ? AUDIT_ACTION_LABELS[action]
    : action;
}

export function getAuditTargetLabel(
  target?: string | null,
  targetLabel?: string | null,
): string {
  return targetLabel?.trim() || target?.trim() || "-";
}

export interface LiveMatchMeta {
  calledAt?: string;
  startedAt?: string;
  referee?: string;
  statusOverride?: "SCHEDULED" | "CALLED" | "IN_PROGRESS" | "COMPLETED";
}

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getTournamentRules(tournamentKey: string): TournamentRules {
  return {
    ...DEFAULT_TOURNAMENT_RULES,
    ...safeRead<Partial<TournamentRules>>(`tt_rules_${tournamentKey}`, {}),
  };
}

export function saveTournamentRules(
  tournamentKey: string,
  rules: TournamentRules,
) {
  safeWrite(`tt_rules_${tournamentKey}`, rules);
}

export function getLiveMatchMeta(
  tournamentKey: string,
): Record<string, LiveMatchMeta> {
  return safeRead<Record<string, LiveMatchMeta>>(
    `tt_live_${tournamentKey}`,
    {},
  );
}

export function updateLiveMatchMeta(
  tournamentKey: string,
  matchId: string,
  patch: Partial<LiveMatchMeta>,
) {
  const all = getLiveMatchMeta(tournamentKey);
  all[matchId] = { ...all[matchId], ...patch };
  safeWrite(`tt_live_${tournamentKey}`, all);
  return all;
}

export function getAuditLogs(tournamentKey: string): AuditLogEntry[] {
  return safeRead<AuditLogEntry[]>(`tt_audit_${tournamentKey}`, []);
}

export function appendAuditLog(
  tournamentKey: string,
  entry: Omit<AuditLogEntry, "id" | "timestamp">,
) {
  const logs = getAuditLogs(tournamentKey);
  const next: AuditLogEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  const updated = [next, ...logs].slice(0, 100);
  safeWrite(`tt_audit_${tournamentKey}`, updated);
  return updated;
}
