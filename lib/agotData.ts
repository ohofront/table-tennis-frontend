import type {
  Competition,
  Match,
  MatchFormat,
  Status,
  Tournament,
} from "./types";

export type AgotEventCategory = "개인단식" | "개인복식" | "혼합복식" | "단체전";
export type AgotEventTypeCode = "SINGLES" | "DOUBLES" | "MIXED_DOUBLES" | "TEAM";
export type EventCriteriaCategory =
  | "SINGLES"
  | "DOUBLES"
  | "MIXED_DOUBLES"
  | "TEAM";
export type EventCriteriaGender = "M" | "F" | "MIXED" | "ANY";
export type EventCriteriaRegionScope = "OPEN" | "LOCAL";

export const EVENT_CRITERIA_CATEGORY_OPTIONS: readonly {
  value: EventCriteriaCategory;
  label: AgotEventCategory;
}[] = [
  { value: "SINGLES", label: "개인단식" },
  { value: "DOUBLES", label: "개인복식" },
  { value: "MIXED_DOUBLES", label: "혼합복식" },
  { value: "TEAM", label: "단체전" },
];

export const EVENT_CRITERIA_GENDER_OPTIONS: readonly {
  value: EventCriteriaGender;
  label: string;
}[] = [
  { value: "M", label: "남자" },
  { value: "F", label: "여자" },
  { value: "MIXED", label: "혼합" },
  { value: "ANY", label: "무관" },
];

export interface EventCriterion {
  id: number;
  categoryCode: EventCriteriaCategory;
  category: AgotEventCategory;
  name: string;
  region: "오픈" | "관내";
  divisionRange: string;
  description: string;
  matchFormat: MatchFormat;
}

export const DIVISION_OPTIONS = [
  { value: "-3부", label: "-3부", ranking: -3 },
  { value: "-2부", label: "-2부", ranking: -2 },
  { value: "-1부", label: "-1부", ranking: -1 },
  { value: "0부", label: "0부", ranking: 0 },
  { value: "1부", label: "1부", ranking: 1 },
  { value: "2부", label: "2부", ranking: 2 },
  { value: "3부", label: "3부", ranking: 3 },
  { value: "4부", label: "4부", ranking: 4 },
  { value: "5부", label: "5부", ranking: 5 },
  { value: "6부", label: "6부", ranking: 6 },
  { value: "7부", label: "7부", ranking: 7 },
  { value: "8부", label: "8부", ranking: 8 },
  { value: "9부", label: "9부", ranking: 9 },
  { value: "10부", label: "10부", ranking: 10 },
  { value: "11부", label: "11부", ranking: 11 },
  { value: "12부", label: "12부", ranking: 12 },
  { value: "13부", label: "13부", ranking: 13 },
] as const;

export const OPEN_DIVISION_OPTIONS = [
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

export function eventTypeToCategoryLabel(
  eventType?: string,
  matchFormat?: string,
  name?: string,
): AgotEventCategory {
  if (eventType === "TEAM") return "단체전";
  if (eventType === "MIXED_DOUBLES") return "혼합복식";
  if (eventType === "DOUBLES") return "개인복식";
  if (eventType === "SINGLES") return "개인단식";
  if (name && name.includes("단체")) return "단체전";
  if (name && (name.includes("혼합") || name.includes("혼성"))) return "혼합복식";
  if (matchFormat === "TEAM") return "단체전";
  if (matchFormat === "DOUBLES") return "개인복식";
  return "개인단식";
}

/* ==========================================================================
   Backend OpenAPI v3 Schemas (AGOT Integration)
   ========================================================================== */

export interface CompetitionSummaryItem {
  competitionId: number;
  competitionName: string;
  eventType?: string;
  entryCount: number;
  totalMatches: number;
  completedMatches: number;
  progressRate: number;
  status: Status;
}

export interface PipelineSummary {
  memberRegistered: number;
  entriesRegistered: number;
  drawsGenerated: number;
  resultsCompleted: number;
}

export interface TournamentSummaryResponse {
  tournamentYear: number;
  tournamentId: number;
  tournamentName: string;
  startDate?: string;
  region?: string;
  hostName?: string;
  location?: string;
  memberCount: number;
  entryCount: number;
  competitionCount: number;
  totalMatches: number;
  completedMatches: number;
  progressRate: number;
  competitions: CompetitionSummaryItem[];
  pipeline: PipelineSummary;
}

export interface MemberResponse {
  memberId: number;
  name: string;
  gender: "M" | "F" | string;
  division: string;
  openDivision?: string | null;
  clubName?: string;
  birthYear?: number | null;
  isLocal?: boolean;
  isHopeEligible?: boolean;
  notes?: string;
  userId?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface MemberRequest {
  name: string;
  gender: "M" | "F";
  division: string;
  openDivision?: string | null;
  clubName?: string;
  birthYear?: number;
  isLocal?: boolean;
  isHopeEligible?: boolean;
  notes?: string;
  userId?: number | null;
}

export type MemberBulkDuplicatePolicy = "SKIP" | "ALLOW" | "FAIL";

export interface MemberBulkRequest {
  members: MemberRequest[];
  onDuplicate?: MemberBulkDuplicatePolicy;
}

export interface MemberBulkError {
  index: number;
  name: string;
  message: string;
}

export interface MemberBulkResponse {
  totalCount: number;
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  created: MemberResponse[];
  errors: MemberBulkError[];
}

export interface EventCriteriaResponse {
  criteriaId: number;
  category: EventCriteriaCategory | string;
  categoryLabel: string;
  name: string;
  gender?: EventCriteriaGender | string;
  regionScope: EventCriteriaRegionScope | string;
  divisionRange: string;
  handicapSumMin?: number | null;
  handicapSumMax?: number | null;
  maxHandicap?: number | null;
  description: string;
  displayOrder: number;
}

export interface EventCriteriaRequest {
  category: EventCriteriaCategory;
  name: string;
  gender?: EventCriteriaGender;
  regionScope: EventCriteriaRegionScope;
  divisionRange: string;
  handicapSumMin?: number;
  handicapSumMax?: number;
  maxHandicap?: number;
  description?: string;
  displayOrder?: number;
}

export interface EntryMemberItem {
  memberId: number;
  name: string;
  gender: string;
  division: string;
  openDivision?: string | null;
  clubName?: string;
  isLocal?: boolean;
}

export type EntryKind = "INDIVIDUAL" | "PAIR" | "TEAM";
export type TeamGenerationType = "MANUAL" | "AUTO";

export interface EntryResponse {
  entryId: number;
  entryNo: number;
  entryKind?: EntryKind | string;
  teamGenerationType?: TeamGenerationType | string;
  teamNo?: number | null;
  teamName?: string | null;
  displayName: string;
  members: EntryMemberItem[];
  divisionLabel?: string;
  clubLabel?: string;
  eligibilityStatus?: "CONFIRMED" | "WARNING" | string;
  eligibilityMessage?: string | null;
  attended: boolean;
  seedNumber?: number | null;
}

export interface EntryCreateRequest {
  memberIds: number[];
  seedNumber?: number | null;
  notes?: string;
  attended?: boolean;
}

export interface EntryPatchRequest {
  attended?: boolean;
  eligibilityStatus?: "CONFIRMED" | "WARNING";
  eligibilityMessage?: string;
  eligibilityMessagePresent?: boolean;
  seedNumber?: number;
  seedNumberPresent?: boolean;
  notes?: string;
  notesPresent?: boolean;
}

export type DrawFormatCode =
  | "GROUP_THEN_KNOCKOUT"
  | "ROUND_ROBIN"
  | "SINGLE_ELIMINATION";

export interface DrawSettings {
  format?: string;
  groupCount?: number;
  qualifyPerGroup?: number;
  bestOf?: number;
  tableCount?: number;
  spreadSameClub?: boolean;
  playAllSets?: boolean;
}

export interface DrawGroupItem {
  groupId: number;
  groupName: string;
  entries: EntryResponse[];
  matches?: Match[];
}

export interface DrawKnockoutRound {
  round: number;
  roundLabel: string;
  matches: Match[];
}

export interface DrawResponse {
  competitionId: number;
  competitionName: string;
  hasDraw: boolean;
  attendedEntryCount: number;
  individualTeamMode?: boolean;
  attendedIndividualCount?: number;
  expectedAutoTeamCount?: number | null;
  autoTeamFormationPossible?: boolean;
  expectedAutoTeamSizes?: number[];
  settings?: DrawSettings | null;
  groups: DrawGroupItem[];
  knockout: DrawKnockoutRound[];
}

export interface DrawGenerateRequest {
  format: DrawFormatCode;
  groupCount?: number;
  qualifyPerGroup?: number;
  bestOf?: number;
  tableCount?: number;
  spreadSameClub?: boolean;
  playAllSets?: boolean;
  regenerate?: boolean;
  force?: boolean;
  manualTeams?: number[][];
}

export interface SetPointItem {
  setNumber: number;
  sideAPoint: number;
  sideBPoint: number;
}

export interface MatchResultRequest {
  sideASets: number;
  sideBSets: number;
  sets?: SetPointItem[];
}

export interface StandingRow {
  rank: number;
  entryId: number;
  displayName: string;
  played: number;
  wins: number;
  draws?: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  setRatio?: number | null;
  setRatioDisplay?: string;
  status?: "PROVISIONAL" | "CONFIRMED" | string;
}

export interface GroupStanding {
  groupId: number;
  groupName: string;
  finalized: boolean;
  tieUnresolved: boolean;
  rows: StandingRow[];
}

export interface StandingsResponse {
  groups: GroupStanding[];
}

export interface AwardItem {
  awardId?: number;
  place: number;
  placeLabel?: string;
  entryId: number;
  displayName: string;
  divisionLabel?: string;
  clubLabel?: string;
}

export interface CompetitionAwardsResponse {
  competitionId: number;
  competitionName?: string;
  confirmed: boolean;
  awards: AwardItem[];
}

export interface AwardsSaveRequest {
  awards: { place: number; entryId: number }[];
  confirmed?: boolean;
}

export interface TournamentBackupPayload {
  schemaVersion: string;
  exportedAt?: string;
  tournament: Record<string, unknown>;
  rule?: Record<string, unknown>;
  members?: unknown[];
  competitions?: unknown[];
  groups?: unknown[];
  entries?: unknown[];
  matches?: unknown[];
  awards?: unknown[];
}

export interface TournamentRestoreResponse {
  schemaVersion: string;
  mode: string;
  tournamentYear: number;
  tournamentId: number;
  tournamentName: string;
  restoredMembers: number;
  restoredCompetitions: number;
  restoredGroups: number;
  restoredEntries: number;
  restoredMatches: number;
  restoredSets: number;
  restoredAwards: number;
}

/* ==========================================================================
   Fallback / Common Criteria Rules (25 Standard Events)
   ========================================================================== */

export const EVENT_CRITERIA: EventCriterion[] = [
  { id: 1, categoryCode: "SINGLES", category: "개인단식", name: "남자ACE~3부(오픈)", region: "오픈", divisionRange: "ACE ~ 3부", description: "서울시 대회 ACE~3부 동호인", matchFormat: "SINGLES" },
  { id: 2, categoryCode: "SINGLES", category: "개인단식", name: "남자4~5부(오픈)", region: "오픈", divisionRange: "4부 ~ 5부", description: "서울시 대회 4~5부 동호인", matchFormat: "SINGLES" },
  { id: 3, categoryCode: "SINGLES", category: "개인단식", name: "남자6부(오픈)", region: "오픈", divisionRange: "6부", description: "서울시 대회 6부 동호인", matchFormat: "SINGLES" },
  { id: 4, categoryCode: "SINGLES", category: "개인단식", name: "남자6부(관내)", region: "관내", divisionRange: "6부", description: "서울시대회 6부 동호인·전마포구대회 개인전 6부 참가 동호인 및 7부 입상자 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 5, categoryCode: "SINGLES", category: "개인단식", name: "남자7부(관내)", region: "관내", divisionRange: "7부", description: "마포구 대회 7부 동호인 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 6, categoryCode: "SINGLES", category: "개인단식", name: "남자8부(관내)", region: "관내", divisionRange: "8부", description: "마포구 대회 8부 동호인 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 7, categoryCode: "SINGLES", category: "개인단식", name: "남자희망부(관내)", region: "관내", divisionRange: "희망부", description: "1년 미만의 초보 동호인·1회 출전만 가능 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 8, categoryCode: "SINGLES", category: "개인단식", name: "남자실버부(오픈)", region: "오픈", divisionRange: "1~7부", description: "서울시대회 1~7부 통합·1960년 이전 출생 (연령 제한 핸디 적용, 8명 미만 시 남녀 통합)", matchFormat: "SINGLES" },
  { id: 9, categoryCode: "SINGLES", category: "개인단식", name: "여자1~3부(오픈)", region: "오픈", divisionRange: "1부 ~ 3부", description: "서울시 대회 1부~3부 동호인", matchFormat: "SINGLES" },
  { id: 10, categoryCode: "SINGLES", category: "개인단식", name: "여자4~5부(오픈)", region: "오픈", divisionRange: "4부 ~ 5부", description: "서울시 대회 4부~5부 동호인", matchFormat: "SINGLES" },
  { id: 11, categoryCode: "SINGLES", category: "개인단식", name: "여자6부(오픈)", region: "오픈", divisionRange: "6부", description: "서울시 대회 6부 동호인", matchFormat: "SINGLES" },
  { id: 12, categoryCode: "SINGLES", category: "개인단식", name: "여자6부(관내)", region: "관내", divisionRange: "6부", description: "서울시대회 6부 동호인·전마포구대회 개인전 6부 참가 동호인 및 7부 입상자 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 13, categoryCode: "SINGLES", category: "개인단식", name: "여자7부(관내)", region: "관내", divisionRange: "7부", description: "마포구 대회 7부 동호인 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 14, categoryCode: "SINGLES", category: "개인단식", name: "여자8부(관내)", region: "관내", divisionRange: "8부", description: "마포구 대회 8부 동호인 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 15, categoryCode: "SINGLES", category: "개인단식", name: "여자희망부(관내)", region: "관내", divisionRange: "희망부", description: "1년 미만의 초보 동호인·1회 출전만 가능 (마포구민만 참가)", matchFormat: "SINGLES" },
  { id: 16, categoryCode: "SINGLES", category: "개인단식", name: "여자실버부(오픈)", region: "오픈", divisionRange: "1~7부", description: "서울시대회 1~7부 통합·1960년 이전 출생 (연령 제한 핸디 적용, 8명 미만 시 남녀 통합)", matchFormat: "SINGLES" },
  { id: 17, categoryCode: "DOUBLES", category: "개인복식", name: "남자오픈복식 부수합 5~12(오픈)", region: "오픈", divisionRange: "5 ~ 12", description: "ACE(-1)/1부(1)/2부(2)/3부(3)/4부(4)/5부(5)/6부(6) 적용, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 18, categoryCode: "DOUBLES", category: "개인복식", name: "남자 상위부 부수합 10~15(관내)", region: "관내", divisionRange: "10 ~ 15", description: "5부(5)/6부(6)/7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 19, categoryCode: "DOUBLES", category: "개인복식", name: "남자 하위부 부수합 14~18(관내)", region: "관내", divisionRange: "14 ~ 18", description: "7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 20, categoryCode: "DOUBLES", category: "개인복식", name: "여자오픈복식 부수합 5~12(오픈)", region: "오픈", divisionRange: "5 ~ 12", description: "ACE(-1)/1부(1)/2부(2)/3부(3)/4부(4)/5부(5)/6부(6) 적용, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 21, categoryCode: "DOUBLES", category: "개인복식", name: "여자 상위부 부수합 10~15(관내)", region: "관내", divisionRange: "10 ~ 15", description: "5부(5)/6부(6)/7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 22, categoryCode: "DOUBLES", category: "개인복식", name: "여자 하위부 부수합 14~18(관내)", region: "관내", divisionRange: "14 ~ 18", description: "7부(7)/8부(8)/9부(9) 적용, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 23, categoryCode: "MIXED_DOUBLES", category: "혼합복식", name: "혼합복식 부수합 4~12(오픈)", region: "오픈", divisionRange: "4 ~ 12", description: "남+여, ACE(-1), 1~6부, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 24, categoryCode: "MIXED_DOUBLES", category: "혼합복식", name: "혼합복식 부수합 10~18(관내)", region: "관내", divisionRange: "10 ~ 18", description: "남+여, 4~9부, 최대 핸디 3점", matchFormat: "DOUBLES" },
  { id: 25, categoryCode: "MIXED_DOUBLES", category: "혼합복식", name: "실버혼성복식(오픈)", region: "오픈", divisionRange: "1~7부", description: "1960년생 포함 이전 출생, 1~7부, 남+남/남+여/여+여 가능, 최대 핸디 3점 (세부 계산 운영자 확인)", matchFormat: "DOUBLES" },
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

/* ==========================================================================
   Normalizers
   ========================================================================== */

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
  status: Status;
  courtCount: number;
  currentParticipants: number;
  competitionCount: number;
  totalMatches: number;
  completedMatches: number;
  progressRate: number;
}

export function normalizeAgotTournament(t: Tournament): NormalizedAgotTournament {
  const raw = t as unknown as Record<string, unknown>;
  const year =
    Number(t.year ?? raw.tournamentYear) ||
    Number(String(t.startDate ?? raw.startDate ?? "").slice(0, 4)) ||
    new Date().getFullYear();
  const tournamentId = String(t.tournamentId ?? raw.id ?? "");
  const venue = String(t.venue ?? raw.location ?? "").trim() || "-";
  const region = String(raw.region ?? "").trim();
  const hostName = String(raw.hostName ?? "").trim();
  const totalMatches = Number(raw.totalMatches ?? 0);
  const completedMatches = Number(raw.completedMatches ?? 0);
  const progressRate =
    typeof raw.progressRate === "number"
      ? Math.round(raw.progressRate * 10) / 10
      : totalMatches > 0
        ? Math.round((completedMatches / totalMatches) * 1000) / 10
        : 0;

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
    status: ((t.status ?? raw.status ?? "SCHEDULED") as Status),
    courtCount: Number(raw.courtCount ?? 2) || 2,
    currentParticipants: Number(t.currentParticipants ?? raw.currentParticipants ?? 0),
    competitionCount: Number(raw.competitionCount ?? 0),
    totalMatches,
    completedMatches,
    progressRate,
  };
}

export interface NormalizedAgotCompetition {
  competitionId: string;
  criteriaId?: number;
  name: string;
  eventType: AgotEventTypeCode;
  matchFormat: MatchFormat;
  categoryLabel: AgotEventCategory;
  competitionType: string;
  bestOf: number;
  playersPerGroup: number;
  description: string;
  status: Status;
  isDoubles: boolean;
  isTeam: boolean;
  awardsConfirmed: boolean;
}

export function normalizeAgotCompetition(c: Competition): NormalizedAgotCompetition {
  const raw = c as unknown as Record<string, unknown>;
  const name = String(c.name ?? raw.competitionName ?? "종목");
  const matchFormat = ((c.matchFormat ?? raw.matchFormat ?? "SINGLES") as MatchFormat);
  const criterion = findCriterionByName(name);
  const eventTypeRaw = String(raw.eventType ?? "");
  const categoryLabel = eventTypeToCategoryLabel(eventTypeRaw, matchFormat, name);
  const eventType: AgotEventTypeCode =
    eventTypeRaw === "MIXED_DOUBLES" ||
    eventTypeRaw === "DOUBLES" ||
    eventTypeRaw === "SINGLES" ||
    eventTypeRaw === "TEAM"
      ? eventTypeRaw
      : categoryLabel === "단체전"
        ? "TEAM"
        : categoryLabel === "혼합복식"
          ? "MIXED_DOUBLES"
          : categoryLabel === "개인복식"
            ? "DOUBLES"
            : "SINGLES";

  return {
    competitionId: String(c.competitionId ?? raw.id ?? ""),
    criteriaId:
      typeof raw.criteriaId === "number" ? raw.criteriaId : criterion?.id,
    name,
    eventType,
    matchFormat,
    categoryLabel,
    competitionType: String(raw.competitionType ?? "GROUP_STAGE"),
    bestOf: Number(raw.drawBestOf ?? c.bestOf ?? raw.bestOf ?? 5) || 5,
    playersPerGroup: Number(raw.playersPerGroup ?? 5) || 5,
    description: String(raw.description ?? criterion?.description ?? ""),
    status: ((raw.status as Status) ?? "SCHEDULED") as Status,
    isDoubles: eventType === "DOUBLES" || eventType === "MIXED_DOUBLES",
    isTeam: eventType === "TEAM",
    awardsConfirmed: Boolean(raw.awardsConfirmed),
  };
}

export interface NormalizedAgotMatch {
  matchId: string;
  matchCode: string;
  stage: "GROUP" | "KNOCKOUT";
  stageLabel: string;
  isGroupStage: boolean;
  groupId: string;
  groupName: string;
  rotationLabel: string;
  courtNumber?: number;
  sideAEntryId?: number;
  sideBEntryId?: number;
  sideAName: string;
  sideBName: string;
  sideASets: number;
  sideBSets: number;
  winnerSide: "A" | "B" | "DRAW" | null;
  winnerName: string;
  status: Status;
  isBye: boolean;
  bestOf: number;
  sets: { setId?: string; setNumber: number; a: number; b: number }[];
}

export function normalizeAgotMatch(
  m: Match,
  index: number,
  defaultBestOf = 5,
): NormalizedAgotMatch {
  const raw = m as unknown as Record<string, unknown>;
  const matchId = String(m.matchId ?? raw.id ?? index + 1);
  const groupId = raw.groupId != null ? String(raw.groupId) : "";
  const groupName = String(raw.groupName ?? "");
  const stageRaw = String(raw.stage ?? "");
  const isGroupStage =
    stageRaw === "GROUP" || (stageRaw !== "KNOCKOUT" && Boolean(groupId));
  const stage: "GROUP" | "KNOCKOUT" = isGroupStage ? "GROUP" : "KNOCKOUT";

  const roundNum = Number(raw.matchRound ?? m.matchRound ?? 1) || 1;
  const matchNum =
    Number(raw.matchNumber ?? raw.matchOrder ?? index + 1) || index + 1;
  const courtNumber =
    typeof m.courtNumber === "number"
      ? m.courtNumber
      : typeof raw.courtNumber === "number"
        ? raw.courtNumber
        : undefined;

  const sideAName =
    String(raw.sideAName ?? "") ||
    (Array.isArray(m.sideA) && m.sideA.length
      ? m.sideA.map((p) => p.name).join(" / ")
      : "미정");
  const sideBName =
    String(raw.sideBName ?? "") ||
    (Array.isArray(m.sideB) && m.sideB.length
      ? m.sideB.map((p) => p.name).join(" / ")
      : "미정");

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
  let winnerSide: "A" | "B" | "DRAW" | null =
    rawWinner === "SIDE_A" || rawWinner === "A"
      ? "A"
      : rawWinner === "SIDE_B" || rawWinner === "B"
        ? "B"
        : rawWinner === "DRAW"
          ? "DRAW"
          : null;
  if (!winnerSide && status === "COMPLETED") {
    if (sideASets !== sideBSets) {
      winnerSide = sideASets > sideBSets ? "A" : "B";
    } else if (sideASets > 0) {
      winnerSide = "DRAW";
    }
  }

  const winnerName =
    String(raw.winnerName ?? "") ||
    (winnerSide === "A"
      ? sideAName
      : winnerSide === "B"
        ? sideBName
        : winnerSide === "DRAW"
          ? "무승부"
          : "-");

  const codePrefix = isGroupStage ? "L" : "T";
  const matchCode =
    String(raw.matchCode ?? "") ||
    `${codePrefix}-${String(matchNum).padStart(2, "0")}`;

  const stageLabel =
    String(raw.roundLabel ?? "") ||
    (isGroupStage
      ? `${groupName || "예선"} ${roundNum}R`
      : roundNum === 2
        ? "결승"
        : roundNum === 4
          ? "준결승"
          : `본선 ${roundNum}R`);

  const rotationNum =
    typeof raw.rotation === "number" && raw.rotation > 0
      ? raw.rotation
      : Math.ceil((index + 1) / 2);
  const tableLabel = courtNumber ? `${courtNumber}번대` : "미배정";
  const rotationLabel = `${rotationNum}회전 / ${tableLabel}`;

  return {
    matchId,
    matchCode,
    stage,
    stageLabel,
    isGroupStage,
    groupId,
    groupName,
    rotationLabel,
    courtNumber,
    sideAEntryId:
      typeof raw.sideAEntryId === "number" ? raw.sideAEntryId : undefined,
    sideBEntryId:
      typeof raw.sideBEntryId === "number" ? raw.sideBEntryId : undefined,
    sideAName,
    sideBName,
    sideASets,
    sideBSets,
    winnerSide,
    winnerName,
    status,
    isBye: String(raw.isBye ?? "N") === "Y",
    bestOf:
      Number(raw.bestOf ?? m.bestOf ?? raw.totalSets ?? defaultBestOf) ||
      defaultBestOf,
    sets,
  };
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
) {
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
