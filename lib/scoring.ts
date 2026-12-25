import type { MatchSet } from "./types";

export const MAX_MATCH_SETS = 9;

export type SetModeCode =
  | "BO3"
  | "BO5"
  | "BO7"
  | "TEAM_7"
  | "TEAM_8"
  | "TEAM_9";

export interface SetModeOption {
  code: SetModeCode;
  label: string;
  bestOf: number;
  isTeamSetMode: boolean;
}

export const SET_MODE_OPTIONS: readonly SetModeOption[] = [
  { code: "BO5", label: "5전 3선승", bestOf: 5, isTeamSetMode: false },
  { code: "BO3", label: "3전 2선승", bestOf: 3, isTeamSetMode: false },
  { code: "BO7", label: "7전 4선승", bestOf: 7, isTeamSetMode: false },
  { code: "TEAM_7", label: "7세트 단체", bestOf: 7, isTeamSetMode: true },
  { code: "TEAM_8", label: "8세트 단체", bestOf: 8, isTeamSetMode: true },
  { code: "TEAM_9", label: "9세트 단체", bestOf: 9, isTeamSetMode: true },
] as const;

const SET_MODE_CODES = new Set<string>(SET_MODE_OPTIONS.map((o) => o.code));

export function getSetModeOption(code: SetModeCode): SetModeOption {
  return (
    SET_MODE_OPTIONS.find((option) => option.code === code) ??
    SET_MODE_OPTIONS[0]
  );
}

export function sanitizeSetMode(value: unknown): SetModeCode | undefined {
  if (typeof value === "string" && SET_MODE_CODES.has(value)) {
    return value as SetModeCode;
  }
  return undefined;
}

export function resolveSetMode(
  bestOf?: number | null,
  isTeam?: boolean,
  preferred?: SetModeCode,
  playAllSets?: boolean,
): SetModeCode {
  if (bestOf === 7 && typeof playAllSets === "boolean") {
    return playAllSets ? "TEAM_7" : "BO7";
  }
  const safePreferred = sanitizeSetMode(preferred);
  if (safePreferred && getSetModeOption(safePreferred).bestOf === bestOf) {
    return safePreferred;
  }
  if (bestOf === 9) return "TEAM_9";
  if (bestOf === 8) return "TEAM_8";
  if (bestOf === 7) return isTeam ? "TEAM_7" : "BO7";
  if (bestOf === 3) return "BO3";
  return "BO5";
}

export function validateMatchSetWins(
  aWins: number,
  bWins: number,
  modeCode: SetModeCode,
  options: { allowDraw?: boolean } = {},
): string | null {
  const option = getSetModeOption(modeCode);
  const { bestOf, isTeamSetMode, label } = option;
  const winTarget = Math.floor(bestOf / 2) + 1;

  if (
    !Number.isInteger(aWins) ||
    !Number.isInteger(bWins) ||
    aWins < 0 ||
    bWins < 0
  ) {
    return isTeamSetMode
      ? `유효한 세트 승수를 입력해주세요 (${label}: ${winTarget}선승 또는 총 ${bestOf}세트 합계).`
      : `유효한 세트 승수를 입력해주세요 (${bestOf}전 ${winTarget}선승 기준).`;
  }

  if (!isTeamSetMode) {
    const valid =
      (aWins === winTarget && bWins < winTarget) ||
      (bWins === winTarget && aWins < winTarget);
    return valid
      ? null
      : `유효한 세트 승수를 입력해주세요 (${bestOf}전 ${winTarget}선승 기준).`;
  }

  const total = aWins + bWins;
  if (total <= 0 || total > bestOf) {
    return `유효한 세트 승수를 입력해주세요 (${label}: ${winTarget}선승 또는 총 ${bestOf}세트 합계).`;
  }

  if (aWins === bWins) {
    if (total === bestOf && bestOf % 2 === 0) {
      if (options.allowDraw === false) {
        return "본선 토너먼트에서는 무승부를 입력할 수 없습니다.";
      }
      return null;
    }
    return `유효한 세트 승수를 입력해주세요 (${label}: ${winTarget}선승 또는 총 ${bestOf}세트 합계).`;
  }

  const earlyMajority =
    (aWins === winTarget && bWins < winTarget) ||
    (bWins === winTarget && aWins < winTarget);
  const fullSetsCompleted = total === bestOf;
  if (earlyMajority || fullSetsCompleted) {
    return null;
  }

  return `유효한 세트 승수를 입력해주세요 (${label}: ${winTarget}선승 또는 총 ${bestOf}세트 합계).`;
}

export interface ScoringOptions {
  targetScore?: number;
  deuceEnabled?: boolean;
  allowFullSets?: boolean;
}

export function setWinner(
  a: number,
  b: number,
  options: ScoringOptions = {},
): "A" | "B" | null {
  if (![a, b].every((n) => Number.isInteger(n) && n >= 0)) return null;
  const targetScore = options.targetScore ?? 11;
  const deuceEnabled = options.deuceEnabled ?? true;
  const high = Math.max(a, b),
    low = Math.min(a, b);
  if (deuceEnabled) {
    if (
      !(
        (high === targetScore && low <= targetScore - 2) ||
        (high > targetScore && high - low === 2)
      )
    )
      return null;
  } else {
    if (high !== targetScore || low >= targetScore) return null;
  }
  return a > b ? "A" : "B";
}

export function scoreMatch(
  sets: MatchSet[],
  bestOf: number,
  options: ScoringOptions = {},
) {
  let sideAWins = 0,
    sideBWins = 0;
  const errors: string[] = [];
  const allowFullSets = options.allowFullSets ?? false;
  const target = Math.floor(bestOf / 2) + 1;
  const targetScore = options.targetScore ?? 11;
  const deuceEnabled = options.deuceEnabled ?? true;

  if (
    !Number.isInteger(bestOf) ||
    bestOf < 1 ||
    (!allowFullSets && bestOf % 2 === 0)
  ) {
    errors.push("경기의 세트 수 설정이 올바르지 않습니다.");
  }

  sets.forEach((set, index) => {
    if (set.setNumber !== index + 1)
      errors.push("세트는 1세트부터 순서대로 입력해주세요.");
    if (!allowFullSets && (sideAWins >= target || sideBWins >= target))
      errors.push("승자가 확정된 뒤에는 세트를 추가할 수 없습니다.");
    const winner = setWinner(set.sideAScore, set.sideBScore, options);
    if (!winner)
      errors.push(
        deuceEnabled
          ? `${set.setNumber}세트: ${targetScore}점 이상, 2점 차로 종료된 점수를 입력해주세요.`
          : `${set.setNumber}세트: ${targetScore}점 선취 점수를 입력해주세요.`,
      );
    if (winner === "A") sideAWins++;
    if (winner === "B") sideBWins++;
  });

  if (sets.length > bestOf) errors.push("최대 세트 수를 초과했습니다.");

  const winnerSide = allowFullSets
    ? sideAWins > sideBWins && (sideAWins >= target || sets.length === bestOf)
      ? "A"
      : sideBWins > sideAWins && (sideBWins >= target || sets.length === bestOf)
        ? "B"
        : null
    : sideAWins >= target
      ? "A"
      : sideBWins >= target
        ? "B"
        : null;

  return { sideAWins, sideBWins, winnerSide, errors };
}
