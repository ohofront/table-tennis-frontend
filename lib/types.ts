export type Role = "USER" | "ADMIN";
export type Status =
  | "SCHEDULED"
  | "CALLED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "WALKOVER";
export type MatchFormat = "SINGLES" | "DOUBLES" | "TEAM";
export type CompetitionType =
  | "ROUND_ROBIN"
  | "SINGLE_ELIMINATION"
  | "DOUBLE_ELIMINATION"
  | "GROUP_STAGE";
export type WalkoverReason = "WO" | "RET" | "DSQ";
export interface Player {
  userId: string;
  name: string;
  nickname: string;
  club: string;
  gender: "M" | "F";
  birthDate?: string;
  email?: string;
  phone?: string;
  profileImageUrl?: string;
  openDivision?: string;
  localDivision?: string;
  totalMatches: number;
  winRate: number;
  averageScore?: number;
}
export interface LoginResponseData {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
  user?: Player & { role: Role };
}
export interface Session {
  accessToken: string;
  refreshToken?: string;
  user: Player & { role: Role };
}
export interface MatchSet {
  setId?: string;
  setNumber: number;
  sideAScore: number;
  sideBScore: number;
}
export interface Match {
  matchId: string;
  competitionId: string;
  matchFormat: MatchFormat;
  sideA: Player[];
  sideB: Player[];
  scheduledAt: string;
  venue: string;
  matchRound: string;
  courtNumber?: number;
  notes?: string;
  status: Status;
  sideAWins: number;
  sideBWins: number;
  winnerSide?: "A" | "B" | null;
  bestOf: number;
  durationSeconds?: number;
}
export interface Competition {
  competitionId: string;
  name: string;
  matchFormat: MatchFormat;
  bestOf: number;
}
export interface PlayerStats {
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
  averageScore: number;
  history: { date: string; winRate: number }[];
}
export interface Ranking extends Player {
  rank: number;
  averageScore: number;
}
export interface Post {
  id: string;
  title: string;
  content: string;
  authorName: string;
  createdAt: string;
  views: number;
}
export interface Comment {
  commentId: string;
  content: string;
  authorName: string;
  createdAt: string;
  parentCommentId?: string | null;
  comment_depth: number;
}
export interface Tournament {
  tournamentId: string;
  year: number;
  name: string;
  startDate: string;
  endDate: string;
  venue: string;
  status: Status;
  description?: string;
  competitions: Competition[];
  capacity?: number;
  registrationStart?: string;
  registrationEnd?: string;
  isClosed?: "Y" | "N" | string;
  currentParticipants?: number;
}
export interface Group {
  groupId: string;
  name: string;
  participants: Player[];
}

export type TeamType = "CLUB" | "COMPANY" | "PUBLIC";

export interface TeamMember {
  userId: number | string;
  name?: string;
  realName?: string;
  nickname?: string;
  role?: "CAPTAIN" | "MEMBER" | string;
  isCaptain?: boolean;
  joinedAt?: string;
  regDate?: string;
}

export interface Team {
  teamId?: number | string;
  id?: number | string;
  teamName?: string;
  name?: string;
  teamType?: TeamType;
  type?: TeamType;
  description?: string;
  logoImage?: string;
  captainId?: number | string;
  captainUserId?: number | string;
  captainName?: string;
  captain?: {
    userId: number | string;
    realName?: string;
    userName?: string;
    name?: string;
  };
  memberCount?: number;
  members?: TeamMember[];
  tournaments?: { tournamentName?: string; name?: string; status?: string }[];
  regDate?: string;
  createdAt?: string;
}

export type RegistrationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface TournamentTeamRegistration {
  registrationId?: number | string;
  id?: number | string;
  teamId: number | string;
  teamName?: string;
  teamType?: TeamType;
  captainName?: string;
  rosterUserIds?: (number | string)[];
  rosterMembers?: { userId: number | string; name?: string; realName?: string }[];
  status: RegistrationStatus;
  notes?: string;
  registeredAt?: string;
  regDate?: string;
}

export interface PlayerTitle {
  userId: number | string;
  userName?: string;
  realName?: string;
  clubName?: string;
  profileImage?: string;
  winRate?: number;
  totalMatches?: number;
  wins?: number;
  averagePoints?: number;
  averageScore?: number;
}

export interface RankingTitles {
  winRateKing?: PlayerTitle | null;
  mostMatchesKing?: PlayerTitle | null;
  avgScoreKing?: PlayerTitle | null;
}

export interface PlayerStatsHistoryItem {
  period?: string;
  date?: string;
  yearMonth?: string;
  winRate?: number;
  averagePoints?: number;
  averageScore?: number;
  totalMatches?: number;
  wins?: number;
  losses?: number;
}

export interface AutoAssignRequest {
  groupCount: number;
  seedByRanking: boolean;
}

export type AttendanceStatus = "ATTEND" | "ABSENT" | "UNDECIDED";

export interface AttendanceItem {
  userId: number | string;
  status: AttendanceStatus;
  respondedAt?: string;
}

export interface Schedule {
  scheduleId: number | string;
  teamId: number | string;
  title: string;
  scheduleDate: string; // YYYY-MM-DD
  startTime: string; // e.g. 19:00:00 or 19:00
  location?: string;
  createdBy?: number | string;
  createdAt?: string;
}

export interface ScheduleRequest {
  title: string;
  scheduleDate: string;
  startTime: string;
  location?: string;
}

export interface TournamentRules {
  bestOf: 3 | 5 | 7;
  targetScore: number;
  deuceEnabled: boolean;
  timeoutCount: number;
  winPoints: number;
  lossPoints: number;
  walkoverLossPoints: number;
  forfeitLossPoints: number;
  tieBreakOrder: string[];
  includeWalkoverInStats: boolean;
  courtCount: number;
  allowPublicResults: boolean;
}

export interface GroupRankingRow {
  rank: number;
  userId: string;
  name: string;
  club?: string;
  wins: number;
  losses: number;
  points: number;
  setsWon: number;
  setsLost: number;
  setDiff: number;
  pointsWon: number;
  pointsLost: number;
  pointDiff: number;
  qualified?: boolean;
  tieBreakReason?: string;
}

export interface GroupRankingResponse {
  groupId: string;
  groupName?: string;
  finalized?: boolean;
  tieBreakNote?: string;
  completedMatches?: number;
  totalMatches?: number;
  rankings: GroupRankingRow[];
}

export interface FinalReportEntry {
  rank: number;
  userId?: string;
  name: string;
  club?: string;
  resultLabel?: string;
  wins: number;
  losses: number;
  setsWon?: number;
  setsLost?: number;
  setDiff: number;
}

export interface FinalReport {
  finalized?: boolean;
  champion?: FinalReportEntry | null;
  runnerUp?: FinalReportEntry | null;
  thirdPlace?: FinalReportEntry[];
  totalMatches: number;
  completedMatches: number;
  cancelledMatches: number;
  averageDurationSeconds?: number;
  mostWins?: { name: string; wins: number } | null;
  mostSets?: { name: string; sets: number } | null;
  standings: FinalReportEntry[];
}
