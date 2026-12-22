"use client";
import Link from "next/link";
import { PlayerAvatar } from "@/components/common/PlayerAvatar";
import { Modal } from "@/components/common/Modal";
import { useState } from "react";
import { useApi, useList } from "@/hooks/useApi";
import { useDebounce } from "@/hooks/useDebounce";
import { queryString } from "@/lib/api";
import type { Match, Player, PlayerStats, Ranking } from "@/lib/types";
import { DataTable, type Column } from "@/components/common/DataTable";
import { QueryState } from "@/components/common/QueryState";
import { AdminOnly } from "@/components/common/AdminOnly";
import { RankingChart } from "@/components/ranking/RankingChart";
import { TrendChart } from "@/components/ranking/TrendChart";
import { date, names } from "@/lib/format";
import { StatusBadge } from "@/components/common/StatusBadge";
export function normalizePlayer(
  raw: Partial<Player> & {
    realName?: string;
    userName?: string;
    clubName?: string;
    phoneNumber?: string;
    openRanking?: number;
    regionRanking?: number;
  },
): Player {
  return {
    ...raw,
    userId: String(raw.userId ?? ""),
    name: raw.name || raw.realName || raw.userName || "선수",
    nickname: raw.nickname || raw.userName || "",
    club: raw.club || raw.clubName || "",
    gender: raw.gender || "M",
    phone: raw.phone || raw.phoneNumber || "",
    birthDate: raw.birthDate || "",
    openDivision:
      raw.openDivision || (raw.openRanking ? `${raw.openRanking}부` : ""),
    localDivision:
      raw.localDivision || (raw.regionRanking ? `${raw.regionRanking}부` : ""),
    totalMatches: raw.totalMatches ?? 0,
    winRate: raw.winRate ?? 0,
    profileImageUrl: raw.profileImageUrl,
  };
}

const columns: Column<Player>[] = [
  {
    key: "name",
    label: "선수",
    render: (p) => (
      <Link className="player-cell" href={`/players/${p.userId}`}>
        <PlayerAvatar player={p} />
        <span>
          <strong>{p.name}</strong>
          <small>{p.nickname}</small>
        </span>
      </Link>
    ),
  },
  { key: "club", label: "소속 클럽", render: (p) => p.club || "무소속" },
  {
    key: "winRate",
    label: "승률",
    render: (p) => (
      <strong className="green">
        {p.winRate !== undefined && p.winRate !== null ? `${p.winRate}%` : "-"}
      </strong>
    ),
  },
  {
    key: "matches",
    label: "총 경기",
    render: (p) =>
      p.totalMatches !== undefined && p.totalMatches !== null
        ? `${p.totalMatches}경기`
        : "-",
  },
  {
    key: "detail",
    label: "관리",
    render: (p) => (
      <div className="inline-actions">
        <Link className="text-link" href={`/players/${p.userId}`}>
          상세 보기 →
        </Link>
        <AdminOnly>
          <Link href={`/players/${p.userId}/edit`}>수정</Link>
        </AdminOnly>
      </div>
    ),
  },
];
export function Players() {
  const [keyword, setKeyword] = useState("");
  const [club, setClub] = useState("");
  const [gender, setGender] = useState("");
  const [sort, setSort] = useState("reg_date,desc");
  const search = useDebounce(keyword);
  const clubSearch = useDebounce(club);
  const players = useList<Player>(
    `/users${queryString({ keyword: search, club: clubSearch, gender, sort })}`,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OUR PLAYERS</p>
          <h1>선수 관리</h1>
          <p>함께 플레이하는 선수들을 만나보세요.</p>
        </div>
        <AdminOnly>
          <Link className="button" href="/players/new">
            + 선수 추가
          </Link>
        </AdminOnly>
      </div>
      <section className="panel">
        <div className="filters">
          <input
            aria-label="선수 이름 검색"
            placeholder="이름 / 닉네임 검색"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <input
            aria-label="클럽 검색"
            placeholder="클럽 검색"
            value={club}
            onChange={(e) => setClub(e.target.value)}
          />
          <select
            aria-label="성별"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">성별 전체</option>
            <option value="M">남성</option>
            <option value="F">여성</option>
          </select>
          <select
            aria-label="정렬"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="reg_date,desc">최근등록순</option>
            <option value="reg_date,asc">오래된순</option>
            <option value="realName,asc">이름순</option>
            <option value="userName,asc">닉네임순</option>
          </select>
        </div>
        <QueryState
          pending={players.isPending}
          error={players.error}
          retry={() => players.refetch()}
        >
          <DataTable
            columns={columns}
            rows={(players.data ?? []).map(normalizePlayer)}
            rowKey={(p) => p.userId}
          />
        </QueryState>
      </section>
    </>
  );
}
import { useRouter } from "next/navigation";
import { downloadCsv } from "@/lib/export";
import type { MatchSet } from "@/lib/types";
import { SetScoreGrid } from "@/components/match/SetScoreGrid";
import { Download, Eye } from "lucide-react";

function MatchDetailReadOnlyModal({
  match,
  onClose,
}: {
  match: Match;
  onClose: () => void;
}) {
  const setsQuery = useList<MatchSet>(`/matches/${match.matchId}/sets`);
  const normalizedSets = (setsQuery.data ?? []).map((raw) => {
    const r = raw as unknown as Record<string, unknown>;
    return {
      setNumber: Number(r.setNumber ?? 0),
      a: String(r.sideAPoint ?? r.sideAScore ?? 0),
      b: String(r.sideBPoint ?? r.sideBScore ?? 0),
    };
  });

  return (
    <Modal titleId="readonly-match-modal" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="readonly-match-modal" className="text-lg font-bold">
            경기 결과 상세 (SCR-010 읽기 전용)
          </h2>
          <StatusBadge status={match.status} />
        </div>
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm flex flex-wrap justify-between gap-2">
          <span>
            <strong>M-{String(match.matchId).padStart(2, "0")}</strong> ·{" "}
            {match.matchRound} ·{" "}
            {match.courtNumber ? `${match.courtNumber}탁` : match.venue || "-"}
          </span>
          <span className="font-bold">
            {names(match.sideA)} {match.sideAWins} : {match.sideBWins}{" "}
            {names(match.sideB)}
          </span>
        </div>
        <QueryState
          pending={setsQuery.isPending}
          error={setsQuery.error}
          empty={!normalizedSets.length}
          retry={() => setsQuery.refetch()}
        >
          <SetScoreGrid
            rows={normalizedSets
              .sort((a, b) => a.setNumber - b.setNumber)
              .map(({ a, b }) => ({ a, b }))}
            sideA={names(match.sideA)}
            sideB={names(match.sideB)}
            readOnly
          />
        </QueryState>
        <div className="actions">
          <Link className="button secondary small" href={`/matches/${match.matchId}`}>
            전체 페이지로 보기
          </Link>
          <button type="button" className="button small" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function PlayerDetail({ userId }: { userId: string }) {
  const router = useRouter();
  const player = useApi<Player>(`/users/${userId}`);
  const allUsers = useList<Player>("/users");
  const stats = useApi<PlayerStats>(`/players/${userId}/stats`);
  const matches = useList<Match>(`/players/${userId}/matches`);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const playerData = player.data ? normalizePlayer(player.data) : null;
  const userList = (allUsers.data ?? []).map(normalizePlayer);

  // 득세트 / 실세트 / 세트득실 누적 계산 (SCR-013)
  let setsWon = 0;
  let setsLost = 0;
  const matchRows = (matches.data ?? []).map((m) => {
    const isSideA = (m.sideA ?? []).some((p) => String(p.userId) === String(userId));
    const mySets = isSideA ? m.sideAWins : m.sideBWins;
    const oppSets = isSideA ? m.sideBWins : m.sideAWins;
    const opponent = isSideA ? names(m.sideB) : names(m.sideA);
    if (m.status === "COMPLETED") {
      setsWon += mySets;
      setsLost += oppSets;
    }
    const won =
      m.status === "COMPLETED" &&
      ((isSideA && (m.winnerSide === "A" || m.sideAWins > m.sideBWins)) ||
        (!isSideA && (m.winnerSide === "B" || m.sideBWins > m.sideAWins)));
    return {
      match: m,
      opponent,
      resultLabel: m.status !== "COMPLETED" ? "예정" : won ? "승" : "패",
      scoreLabel: `${mySets}:${oppSets}`,
    };
  });
  const setDiff = setsWon - setsLost;

  function handleExportHistory() {
    downloadCsv(
      `${playerData?.name || "선수"}_경기이력.csv`,
      ["일시", "구분", "상대", "결과", "세트스코어"],
      matchRows.map((r) => [
        date(r.match.scheduledAt),
        r.match.matchRound,
        r.opponent,
        r.resultLabel,
        r.scoreLabel,
      ]),
    );
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PLAYER HISTORY (SCR-013)</p>
          <h1>개인 / 팀 경기이력</h1>
          <p>참가자별 경기 이력과 누적 성적을 조회합니다.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="선수 전환"
            value={userId}
            onChange={(e) => {
              if (e.target.value) router.push(`/players/${e.target.value}`);
            }}
          >
            {userList.map((u) => (
              <option key={u.userId} value={u.userId}>
                {u.name} ({u.club || "무소속"})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="button secondary small"
            onClick={handleExportHistory}
          >
            <Download size={14} />
            엑셀 저장
          </button>
          <AdminOnly>
            <Link className="button secondary small" href={`/players/${userId}/edit`}>
              프로필 수정
            </Link>
          </AdminOnly>
        </div>
      </div>
      <QueryState
        pending={player.isPending}
        error={player.error}
        retry={() => player.refetch()}
      >
        {playerData && (
          <section className="panel profile">
            <PlayerAvatar player={playerData} large />
            <div>
              <h2>
                {playerData.name} <small>{playerData.nickname}</small>
              </h2>
              <p>
                {playerData.club || "무소속"} ·{" "}
                {playerData.gender === "M" ? "남성" : "여성"}
              </p>
              <p>생년월일: {playerData.birthDate || "미등록"}</p>
              <p>
                오픈부수: {playerData.openDivision || "미등록"} · 지역부수:{" "}
                {playerData.localDivision || "미등록"}
              </p>
            </div>
          </section>
        )}
      </QueryState>
      <QueryState
        pending={stats.isPending}
        error={stats.error}
        retry={() => stats.refetch()}
      >
        {stats.data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-5">
              {[
                { label: "총 경기", value: stats.data.totalMatches },
                { label: "승", value: stats.data.wins },
                {
                  label: "패",
                  value:
                    stats.data.losses ??
                    Math.max(
                      0,
                      (stats.data.totalMatches ?? 0) - (stats.data.wins ?? 0),
                    ),
                },
                { label: "승률", value: `${stats.data.winRate}%` },
                { label: "득세트", value: setsWon },
                { label: "실세트", value: setsLost },
                {
                  label: "세트득실",
                  value: setDiff > 0 ? `+${setDiff}` : setDiff,
                },
              ].map((s) => (
                <div className="metric" key={s.label}>
                  <div>
                    <p>{s.label}</p>
                    <strong>{s.value}</strong>
                  </div>
                </div>
              ))}
            </div>
            <TrendChart userId={userId} />
          </>
        )}
      </QueryState>
      <section className="panel">
        <div className="panel-heading">
          <h2>경기 이력 ({matchRows.length}경기)</h2>
        </div>
        <QueryState
          pending={matches.isPending}
          error={matches.error}
          empty={!matchRows.length}
          retry={() => matches.refetch()}
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>일시</th>
                  <th>구분</th>
                  <th>상대</th>
                  <th>결과</th>
                  <th>세트스코어</th>
                  <th>상세</th>
                </tr>
              </thead>
              <tbody>
                {matchRows.map(({ match, opponent, resultLabel, scoreLabel }) => (
                  <tr key={match.matchId}>
                    <td>{date(match.scheduledAt)}</td>
                    <td>{match.matchRound}</td>
                    <td className="font-semibold">{opponent}</td>
                    <td>
                      <span
                        className={`badge ${
                          resultLabel === "승"
                            ? "status-IN_PROGRESS"
                            : resultLabel === "패"
                              ? "status-CANCELLED"
                              : "status-SCHEDULED"
                        }`}
                      >
                        {resultLabel}
                      </span>
                    </td>
                    <td className="font-mono font-semibold">{scoreLabel}</td>
                    <td>
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => setSelectedMatch(match)}
                      >
                        <Eye size={13} />
                        보기
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
      </section>

      {selectedMatch && (
        <MatchDetailReadOnlyModal
          match={selectedMatch}
          onClose={() => setSelectedMatch(null)}
        />
      )}
    </>
  );
}
export function Rankings() {
  const [period, setPeriod] = useState("month");
  const [club, setClub] = useState("");
  const [gender, setGender] = useState("");
  const [ageGroup, setAgeGroup] = useState("");
  const [selected, setSelected] = useState<Ranking | null>(null);
  const debouncedClub = useDebounce(club);
  const rankings = useList<Ranking>(
    `/rankings${queryString({ period, club: debouncedClub, gender })}`,
  );
  const history = useApi<PlayerStats>(
    `/players/${selected?.userId}/stats`,
    Boolean(selected),
  );
  const normalizedRankings = (rankings.data ?? []).map((r, i) => {
    const p = normalizePlayer(r);
    const raw = r as unknown as Record<string, unknown>;
    return {
      ...p,
      rank: typeof raw.rank === "number" ? raw.rank : (raw.ranking as number) ?? i + 1,
      averageScore:
        typeof raw.averagePoints === "number"
          ? raw.averagePoints
          : (raw.averageScore as number) ?? 0,
    };
  });
  const filteredRankings = ageGroup
    ? normalizedRankings.filter((r) => {
        if (!r.birthDate) return false;
        const birthYear = new Date(r.birthDate).getFullYear();
        if (Number.isNaN(birthYear)) return false;
        const age = new Date().getFullYear() - birthYear;
        const group = Math.floor(age / 10) * 10;
        return group === Number(ageGroup);
      })
    : normalizedRankings;
  const rankingColumns: Column<Ranking>[] = [
    {
      key: "rank",
      label: "순위",
      render: (p) => <span className={`rank rank-${p.rank}`}>{p.rank}</span>,
    },
    ...columns.filter((c) => c.key !== "detail"),
    {
      key: "average",
      label: "평균 득점",
      render: (p) => p.averageScore,
    },
    {
      key: "chart",
      label: "추이",
      render: (p) => (
        <button className="text-link" onClick={() => setSelected(p)}>
          그래프 보기 ↗
        </button>
      ),
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TRACK YOUR PROGRESS</p>
          <h1>통계 · 랭킹</h1>
          <p>기록 속에서 발견하는 우리들의 성장.</p>
        </div>
      </div>
      <section className="panel">
        <div className="filters">
          <select
            aria-label="통계 기간"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="month">최근 1개월</option>
            <option value="quarter">최근 3개월</option>
            <option value="year">최근 1년</option>
            <option value="all">전체 기간</option>
          </select>
          <input
            aria-label="클럽 필터"
            placeholder="전체 클럽"
            value={club}
            onChange={(e) => setClub(e.target.value)}
          />
          <select
            aria-label="성별 필터"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">성별 전체</option>
            <option value="M">남성</option>
            <option value="F">여성</option>
          </select>
          <select
            aria-label="연령 필터"
            value={ageGroup}
            onChange={(e) => setAgeGroup(e.target.value)}
          >
            <option value="">연령 전체</option>
            {[10, 20, 30, 40, 50, 60, 70].map((age) => (
              <option key={age} value={age}>
                {age}대
              </option>
            ))}
          </select>
        </div>
        <QueryState
          pending={rankings.isPending}
          error={rankings.error}
          retry={() => rankings.refetch()}
        >
          <DataTable
            columns={rankingColumns}
            rows={filteredRankings}
            rowKey={(r) => r.userId}
          />
          {Boolean(filteredRankings.length) && (
            <RankingChart
              period={
                {
                  month: "최근 1개월",
                  quarter: "최근 3개월",
                  year: "최근 1년",
                  all: "전체 기간",
                }[period]
              }
              data={filteredRankings
                .slice(0, 10)
                .map((r) => ({ name: r.name, value: r.winRate }))}
            />
          )}
        </QueryState>
      </section>
      {selected && (
        <Modal titleId="chart-title" wide onClose={() => setSelected(null)}>
          <div className="row-between">
            <h2 id="chart-title">{selected.name}의 승률 추이</h2>
            <button
              autoFocus
              className="button secondary"
              onClick={() => setSelected(null)}
            >
              닫기
            </button>
          </div>
          <QueryState
            pending={history.isPending}
            error={history.error}
            empty={!history.data?.history?.length}
            retry={() => history.refetch()}
          >
            <RankingChart
              line
              data={
                history.data?.history?.map((h) => ({
                  name: h.date,
                  value: h.winRate,
                })) ?? []
              }
            />
          </QueryState>
          <Link className="text-link" href={`/players/${selected.userId}`}>
            선수 프로필 보기 →
          </Link>
        </Modal>
      )}
    </>
  );
}
