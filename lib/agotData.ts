import type {
  Competition,
  Group,
  Match,
  MatchFormat,
  Player,
  Status,
  Tournament,
} from "./types";

export type AgotEventCategory = "개인단식" | "개인복식" | "혼합복식";

export interface EventCriterion {
  id: number;
  category: AgotEventCategory;
  name: string;
  region: "오픈" | "관내";
  divisionRange: string;
  description: string;
  matchFormat: MatchFormat;
}

export const DIVISION_OPTIONS = [
  { value: "ACE", label: "ACE", ranking: 0 },
  { value: "1부", label: "1부", ranking: 1 },
  { value: "2부", label: "2부", ranking: 2 },
  { value: "3부", label: "3부", ranking: 3 },
  { value: "4부", label: "4부", ranking: 4 },
  { value: "5부", label: "5부", ranking: 5 },
  { value: "6부", label: "6부", ranking: 6 },
  { value: "7부", label: "7부", ranking: 7 },
  { value: "8부", label: "8부", ranking: 8 },
  { value: "9부", label: "9부", ranking: 9 },
  { value: "희망부", label: "희망부", ranking: 10 },
] as const;

export function rankingToDivisionLabel(openRanking?: number | null, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback;
  if (openRanking === 0) return "ACE";
  if (openRanking === 10) return "희망부";
  if (typeof openRanking === "number" && openRanking >= 1 && openRanking <= 9) {
    return `${openRanking}부`;
  }
  return "-";
}

export function divisionLabelToRanking(label: string): number | undefined {
  const found = DIVISION_OPTIONS.find((d) => d.value === label || d.label === label);
  return found ? found.ranking : undefined;
}

/**
 * 첨부 대회 요강 기준 25종 (개인단식 16 + 개인복식 6 + 혼합복식 3)
 */
export const EVENT_CRITERIA: EventCriterion[] = [
  // 개인단식 (16종)
  {
    id: 1,
    category: "개인단식",
    name: "남자ACE~3부(오픈)",
    region: "오픈",
    divisionRange: "ACE ~ 3부",
    description: "서울시 대회 ACE~3부 동호인",
    matchFormat: "SINGLES",
  },
  {
    id: 2,
    category: "개인단식",
    name: "남자4~5부(오픈)",
    region: "오픈",
    divisionRange: "4부 ~ 5부",
    description: "서울시 대회 4~5부 동호인",
    matchFormat: "SINGLES",
  },
  {
    id: 3,
    category: "개인단식",
    name: "남자6부(오픈)",
    region: "오픈",
    divisionRange: "6부",
    description: "서울시 대회 6부 동호인",
    matchFormat: "SINGLES",
  },
  {
    id: 4,
    category: "개인단식",
    name: "남자6부(관내)",
    region: "관내",
    divisionRange: "6부",
    description:
      "서울시대회 6부 동호인·전마포구대회 개인전 6부 참가 동호인 및 7부 입상자 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 5,
    category: "개인단식",
    name: "남자7부(관내)",
    region: "관내",
    divisionRange: "7부",
    description: "마포구 대회 7부 동호인 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 6,
    category: "개인단식",
    name: "남자8부(관내)",
    region: "관내",
    divisionRange: "8부",
    description: "마포구 대회 8부 동호인 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 7,
    category: "개인단식",
    name: "남자희망부(관내)",
    region: "관내",
    divisionRange: "희망부",
    description: "1년 미만의 초보 동호인·1회 출전만 가능 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 8,
    category: "개인단식",
    name: "남자실버부(오픈)",
    region: "오픈",
    divisionRange: "1~7부",
    description:
      "서울시대회 1~7부 통합·1960년 이전 출생 (연령 제한 핸디 적용, 8명 미만 시 남녀 통합)",
    matchFormat: "SINGLES",
  },
  {
    id: 9,
    category: "개인단식",
    name: "여자1~3부(오픈)",
    region: "오픈",
    divisionRange: "1부 ~ 3부",
    description: "서울시 대회 1부~3부 동호인",
    matchFormat: "SINGLES",
  },
  {
    id: 10,
    category: "개인단식",
    name: "여자4~5부(오픈)",
    region: "오픈",
    divisionRange: "4부 ~ 5부",
    description: "서울시 대회 4부~5부 동호인",
    matchFormat: "SINGLES",
  },
  {
    id: 11,
    category: "개인단식",
    name: "여자6부(오픈)",
    region: "오픈",
    divisionRange: "6부",
    description: "서울시 대회 6부 동호인",
    matchFormat: "SINGLES",
  },
  {
    id: 12,
    category: "개인단식",
    name: "여자6부(관내)",
    region: "관내",
    divisionRange: "6부",
    description:
      "서울시대회 6부 동호인·전마포구대회 개인전 6부 참가 동호인 및 7부 입상자 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 13,
    category: "개인단식",
    name: "여자7부(관내)",
    region: "관내",
    divisionRange: "7부",
    description: "마포구 대회 7부 동호인 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 14,
    category: "개인단식",
    name: "여자8부(관내)",
    region: "관내",
    divisionRange: "8부",
    description: "마포구 대회 8부 동호인 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 15,
    category: "개인단식",
    name: "여자희망부(관내)",
    region: "관내",
    divisionRange: "희망부",
    description: "1년 미만의 초보 동호인·1회 출전만 가능 (마포구민만 참가)",
    matchFormat: "SINGLES",
  },
  {
    id: 16,
    category: "개인단식",
    name: "여자실버부(오픈)",
    region: "오픈",
    divisionRange: "1~7부",
    description:
      "서울시대회 1~7부 통합·1960년 이전 출생 (연령 제한 핸디 적용, 8명 미만 시 남녀 통합)",
    matchFormat: "SINGLES",
  },
  // 개인복식 (6종)
  {
    id: 17,
    category: "개인복식",
    name: "남자오픈복식 부수합 5~12(오픈)",
    region: "오픈",
    divisionRange: "5 ~ 12",
    description:
      "ACE(-1)/1부(1)/2부(2)/3부(3)/4부(4)/5부(5)/6부(6) 적용, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 18,
    category: "개인복식",
    name: "남자 상위부 부수합 10~15(관내)",
    region: "관내",
    divisionRange: "10 ~ 15",
    description: "5부(5)/6부(6)/7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 19,
    category: "개인복식",
    name: "남자 하위부 부수합 14~18(관내)",
    region: "관내",
    divisionRange: "14 ~ 18",
    description: "7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 20,
    category: "개인복식",
    name: "여자오픈복식 부수합 5~12(오픈)",
    region: "오픈",
    divisionRange: "5 ~ 12",
    description:
      "ACE(-1)/1부(1)/2부(2)/3부(3)/4부(4)/5부(5)/6부(6) 적용, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 21,
    category: "개인복식",
    name: "여자 상위부 부수합 10~15(관내)",
    region: "관내",
    divisionRange: "10 ~ 15",
    description: "5부(5)/6부(6)/7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 22,
    category: "개인복식",
    name: "여자 하위부 부수합 14~18(관내)",
    region: "관내",
    divisionRange: "14 ~ 18",
    description: "7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  // 혼합복식 (3종)
  {
    id: 23,
    category: "혼합복식",
    name: "혼합복식 부수합 4~12(오픈)",
    region: "오픈",
    divisionRange: "4 ~ 12",
    description: "남+여, ACE(-1), 1~6부, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 24,
    category: "혼합복식",
    name: "혼합복식 부수합 10~18(관내)",
    region: "관내",
    divisionRange: "10 ~ 18",
    description: "남+여, 4~9부, 최대 핸디 3점",
    matchFormat: "DOUBLES",
  },
  {
    id: 25,
    category: "혼합복식",
    name: "실버혼성복식(오픈)",
    region: "오픈",
    divisionRange: "1~7부",
    description:
      "1960년생 포함 이전 출생, 1~7부, 남+남/남+여/여+여 가능, 최대 핸디 3점 (세부 계산 운영자 확인)",
    matchFormat: "DOUBLES",
  },
];

export const COMMON_CRITERIA_RULES: string[] = [
  "20세 이상 참가 가능 (출생연도 기준의 단순 확인이며 정확한 연령 및 출전 자격은 운영자가 확인).",
  "개인복식 참가자는 혼합복식 중복 참가 불가.",
  "이질러버는 남녀 선수부~6부만 가능, 공격형 돌출러버는 남녀 7~8부 가능, 희망부는 평면러버만 가능.",
  "관내 자격, 희망부 최초 출전 여부, 전 대회 승급 대상 및 실버 핸디캡 세부 사항은 대회 요강에 따라 수동 확인.",
];

export function findCriterionByName(name?: string): EventCriterion | undefined {
  if (!name) return undefined;
  return EVENT_CRITERIA.find(
    (c) => c.name === name || name.includes(c.name) || c.name.includes(name),
  );
}

export interface NormalizedAgotTournament {
  key: string; // "{year}/{id}"
  tournamentId: string;
  year: number;
  name: string;
  startDate: string;
  endDate: string;
  venue: string;
  region: string;
  hostName: string;
  notes: string;
  eventInfo: string;
  status: Status;
  courtCount: number;
  currentParticipants: number;
  totalMatches: number;
  completedMatches: number;
  progressRate: number;
}

/**
 * eventInfo 문자열에 "지역:마포구|주최:AGOT" 형태로 보조 메타가 저장된 경우 파싱
 */
export function parseEventMeta(eventInfo?: string, location?: string) {
  let region = "";
  let hostName = "";
  if (eventInfo) {
    const parts = eventInfo.split("|").map((s) => s.trim());
    for (const part of parts) {
      if (part.startsWith("지역:")) region = part.slice(3).trim();
      else if (part.startsWith("주최:")) hostName = part.slice(3).trim();
    }
  }
  let venue = location || "";
  if (!region && venue.includes(" / ")) {
    const [r, v] = venue.split(" / ");
    region = r.trim();
    venue = v.trim();
  }
  return { region, hostName, venue };
}

export function buildEventMeta(region: string, hostName: string): string {
  const tokens: string[] = [];
  if (region.trim()) tokens.push(`지역:${region.trim()}`);
  if (hostName.trim()) tokens.push(`주최:${hostName.trim()}`);
  return tokens.join(" | ");
}

export function normalizeAgotTournament(t: Tournament): NormalizedAgotTournament {
  const raw = t as unknown as Record<string, unknown>;
  const year =
    Number(t.year ?? raw.tournamentYear) ||
    Number(String(t.startDate ?? raw.startDate ?? "").slice(0, 4)) ||
    new Date().getFullYear();
  const tournamentId = String(t.tournamentId ?? raw.id ?? "");
  const rawLocation = String(t.venue ?? raw.location ?? "").trim();
  const eventInfo = String(raw.eventInfo ?? "");
  const parsed = parseEventMeta(eventInfo, rawLocation);
  const region = String(raw.region ?? parsed.region ?? "");
  const hostName = String(raw.hostName ?? parsed.hostName ?? "");
  const venue = parsed.venue || rawLocation || "-";
  const totalMatches = Number(raw.totalMatches ?? 0);
  const completedMatches = Number(raw.completedMatches ?? 0);
  const progressRate =
    totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;

  return {
    key: `${year}/${tournamentId}`,
    tournamentId,
    year,
    name: String(t.name ?? raw.tournamentName ?? "대회"),
    startDate: String(t.startDate ?? raw.startDate ?? "").slice(0, 10),
    endDate: String(t.endDate ?? raw.endDate ?? t.startDate ?? "").slice(0, 10),
    venue,
    region,
    hostName,
    notes: String(t.description ?? raw.notes ?? ""),
    eventInfo,
    status: (t.status ?? (raw.status as Status) ?? "SCHEDULED") as Status,
    courtCount: Number(raw.courtCount ?? 2) || 2,
    currentParticipants: Number(t.currentParticipants ?? raw.currentParticipants ?? 0),
    totalMatches,
    completedMatches,
    progressRate,
  };
}

export interface NormalizedAgotCompetition {
  competitionId: string;
  name: string;
  matchFormat: MatchFormat;
  categoryLabel: AgotEventCategory;
  competitionType: string;
  bestOf: number;
  playersPerGroup: number;
  description: string;
  status: Status;
}

export function normalizeAgotCompetition(c: Competition): NormalizedAgotCompetition {
  const raw = c as unknown as Record<string, unknown>;
  const name = String(c.name ?? raw.competitionName ?? "종목");
  const matchFormat = ((c.matchFormat ?? raw.matchFormat ?? "SINGLES") as MatchFormat);
  const criterion = findCriterionByName(name);
  const categoryLabel: AgotEventCategory =
    criterion?.category ??
    (name.includes("혼합") || name.includes("혼성")
      ? "혼합복식"
      : matchFormat === "DOUBLES"
        ? "개인복식"
        : "개인단식");
  return {
    competitionId: String(c.competitionId ?? raw.id ?? ""),
    name,
    matchFormat,
    categoryLabel,
    competitionType: String(raw.competitionType ?? "GROUP_STAGE"),
    bestOf: Number(c.bestOf ?? raw.bestOf ?? 5) || 5,
    playersPerGroup: Number(raw.playersPerGroup ?? 4) || 4,
    description: String(raw.description ?? criterion?.description ?? ""),
    status: ((raw.status as Status) ?? "SCHEDULED") as Status,
  };
}

export interface NormalizedAgotParticipant {
  participantId: string;
  userId: string;
  name: string;
  gender: "M" | "F";
  divisionLabel: string;
  club: string;
  divisionField: string;
  notes: string;
  isSeed: boolean;
  seedNumber?: number;
  status: string;
}

export function normalizeAgotParticipant(
  rawItem: Record<string, unknown>,
  usersById?: Map<string, Player>,
): NormalizedAgotParticipant {
  const userObj = (rawItem.user as Record<string, unknown> | undefined) ?? rawItem;
  const userId = String(
    userObj.userId ?? rawItem.userId ?? rawItem.participantId ?? "",
  );
  const fallbackUser = usersById?.get(userId);
  const openRanking =
    typeof userObj.openRanking === "number" ? userObj.openRanking : undefined;
  const name = String(
    userObj.realName ??
      userObj.name ??
      userObj.userName ??
      fallbackUser?.name ??
      `선수 #${userId}`,
  );
  const club = String(
    userObj.clubName ?? userObj.club ?? fallbackUser?.club ?? "-",
  );
  const gender = ((userObj.gender ?? fallbackUser?.gender ?? "M") as "M" | "F");
  const divisionLabel = rankingToDivisionLabel(
    openRanking,
    fallbackUser?.openDivision,
  );
  return {
    participantId: String(rawItem.participantId ?? rawItem.id ?? userId),
    userId,
    name,
    gender,
    divisionLabel,
    club: club || "-",
    divisionField: String(rawItem.division ?? ""),
    notes: String(rawItem.notes ?? ""),
    isSeed: Boolean(rawItem.isSeed),
    seedNumber:
      typeof rawItem.seedNumber === "number" ? rawItem.seedNumber : undefined,
    status: String(rawItem.status ?? "ACTIVE"),
  };
}

export interface NormalizedAgotMatch {
  matchId: string;
  matchCode: string;
  stageLabel: string;
  isGroupStage: boolean;
  groupId: string;
  groupName: string;
  rotationLabel: string;
  courtNumber?: number;
  sideAIds: string[];
  sideBIds: string[];
  sideAName: string;
  sideBName: string;
  sideASets: number;
  sideBSets: number;
  winnerSide: "A" | "B" | null;
  winnerName: string;
  status: Status;
  isBye: boolean;
  bestOf: number;
  sets: { setId?: string; setNumber: number; a: number; b: number }[];
}

export function normalizeAgotMatch(
  m: Match,
  index: number,
  usersById: Map<string, Player>,
  groupsById: Map<string, Group>,
  defaultBestOf = 5,
): NormalizedAgotMatch {
  const raw = m as unknown as Record<string, unknown>;
  const matchId = String(m.matchId ?? raw.id ?? index + 1);
  const groupId = raw.groupId != null ? String(raw.groupId) : "";
  const group = groupId ? groupsById.get(groupId) : undefined;
  const groupRaw = group as unknown as Record<string, unknown> | undefined;
  const groupName = group
    ? String(group.name || groupRaw?.groupName || "")
    : "";
  const roundNum = Number(raw.matchRound ?? m.matchRound ?? 1) || 1;
  const matchNum = Number(raw.matchNumber ?? raw.matchOrder ?? index + 1) || index + 1;
  const courtNumber =
    typeof m.courtNumber === "number"
      ? m.courtNumber
      : typeof raw.courtNumber === "number"
        ? raw.courtNumber
        : undefined;

  // Participants resolution
  const rawParticipants = Array.isArray(raw.participants)
    ? (raw.participants as Record<string, unknown>[])
    : [];

  let sideAIds: string[] = [];
  let sideBIds: string[] = [];
  let sideANames: string[] = [];
  let sideBNames: string[] = [];

  if (Array.isArray(m.sideA) && m.sideA.length > 0) {
    sideAIds = m.sideA.map((p) => String(p.userId));
    sideANames = m.sideA.map((p) => p.name || usersById.get(String(p.userId))?.name || `선수 ${p.userId}`);
  }
  if (Array.isArray(m.sideB) && m.sideB.length > 0) {
    sideBIds = m.sideB.map((p) => String(p.userId));
    sideBNames = m.sideB.map((p) => p.name || usersById.get(String(p.userId))?.name || `선수 ${p.userId}`);
  }

  if (rawParticipants.length > 0 && sideANames.length === 0 && sideBNames.length === 0) {
    for (const rp of rawParticipants) {
      const uid = String(rp.userId ?? "");
      const side = String(rp.side ?? "");
      const u = usersById.get(uid);
      const uName =
        String((rp.user as Record<string, unknown> | undefined)?.realName ?? rp.name ?? u?.name ?? (uid ? `선수 #${uid}` : "미정"));
      if (side === "SIDE_A" || side === "A") {
        if (uid) sideAIds.push(uid);
        sideANames.push(uName);
      } else if (side === "SIDE_B" || side === "B") {
        if (uid) sideBIds.push(uid);
        sideBNames.push(uName);
      }
    }
  }

  const sideAName = sideANames.join(" · ") || "미정";
  const sideBName = sideBNames.join(" · ") || "미정";

  const rawSets = Array.isArray(raw.sets)
    ? (raw.sets as Record<string, unknown>[])
    : [];
  const sets = rawSets
    .map((s, idx) => ({
      setId: s.setId != null ? String(s.setId) : undefined,
      setNumber: Number(s.setNumber ?? idx + 1),
      a: Number(s.sideAPoint ?? s.sideAScore ?? 0),
      b: Number(s.sideBPoint ?? s.sideBScore ?? 0),
    }))
    .sort((x, y) => x.setNumber - y.setNumber);

  const sideASets = Number(raw.sideASets ?? m.sideAWins ?? 0);
  const sideBSets = Number(raw.sideBSets ?? m.sideBWins ?? 0);

  const rawWinner = String(raw.winnerSide ?? m.winnerSide ?? "");
  const status = ((m.status ?? raw.status ?? "SCHEDULED") as Status);
  let winnerSide: "A" | "B" | null =
    rawWinner === "SIDE_A" || rawWinner === "A"
      ? "A"
      : rawWinner === "SIDE_B" || rawWinner === "B"
        ? "B"
        : null;
  if (!winnerSide && status === "COMPLETED" && sideASets !== sideBSets) {
    winnerSide = sideASets > sideBSets ? "A" : "B";
  }

  const winnerName =
    winnerSide === "A" ? sideAName : winnerSide === "B" ? sideBName : "-";

  const isGroupStage = Boolean(groupId);
  const codePrefix = isGroupStage ? "L" : "T";
  const matchCode =
    String(raw.matchCode ?? "") ||
    `${codePrefix}-${String(matchNum).padStart(2, "0")}`;
  const stageLabel = isGroupStage
    ? `${groupName || "예선"} ${roundNum}R`
    : roundNum === 2
      ? "결승"
      : roundNum === 4
        ? "준결승"
        : `본선 ${roundNum}R`;

  const rotationNum = Number(raw.rotation ?? Math.ceil((index + 1) / 2));
  const tableLabel = courtNumber ? `${courtNumber}번대` : "미배정";
  const rotationLabel = `${rotationNum}회전 / ${tableLabel}`;

  return {
    matchId,
    matchCode,
    stageLabel,
    isGroupStage,
    groupId,
    groupName,
    rotationLabel,
    courtNumber,
    sideAIds,
    sideBIds,
    sideAName,
    sideBName,
    sideASets,
    sideBSets,
    winnerSide,
    winnerName,
    status,
    isBye: String(raw.isBye ?? "N") === "Y",
    bestOf: Number(m.bestOf ?? raw.totalSets ?? defaultBestOf) || defaultBestOf,
    sets,
  };
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? "");
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
