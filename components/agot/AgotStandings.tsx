"use client";
import { useMemo, useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { useApi, useList } from "@/hooks/useApi";
import { api, json, list } from "@/lib/api";
import type { FinalReport, Group, Match, Player } from "@/lib/types";
import { useActiveTournament } from "@/store/agot";
import {
  downloadCsv,
  normalizeAgotMatch,
  normalizeAgotParticipant,
} from "@/lib/agotData";
import { normalizePlayer } from "@/components/screens/Players";
import {
  PendingApiBanner,
  TournamentCompetitionBar,
} from "@/components/agot/TournamentCompetitionBar";
import { QueryState } from "@/components/common/QueryState";
import { useAuth } from "@/store/auth";

interface ComputedStandingRow {
  rank: number;
  userId: string;
  name: string;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  setRatioLabel: string;
  setRatioVal: number;
  pointsWon: number;
  pointsLost: number;
  finalized: boolean;
}

export function AgotStandings() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  const {
    tournamentsQuery,
    tournaments,
    activeTournament,
    selectTournament,
    competitions,
    activeCompetition,
    selectCompetition,
  } = useActiveTournament(true);

  const compId = activeCompetition?.competitionId ?? "";
  const usersQuery = useList<Player>("/users");
  const groupsQuery = useList<Group>(
    `/competitions/${compId}/groups`,
    Boolean(compId),
  );
  const matchesQuery = useList<Match>(
    `/competitions/${compId}/matches`,
    Boolean(compId),
  );
  const finalReportPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/final-report`
    : "";
  const finalReportQuery = useApi<FinalReport>(
    finalReportPath,
    Boolean(activeTournament),
  );

  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const groupParticipantQueries = useQueries({
    queries: (groupsQuery.data ?? []).map((g) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? "");
      return {
        queryKey: [`/groups/${gid}/participants`],
        queryFn: ({ signal }: { signal?: AbortSignal }) =>
          list<Record<string, unknown>>(`/groups/${gid}/participants`, signal),
        enabled: Boolean(gid && (!g.participants || g.participants.length === 0)),
      };
    }),
  });

  const groupRankingQueries = useQueries({
    queries: (groupsQuery.data ?? []).map((g) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? "");
      return {
        queryKey: [`/groups/${gid}/ranking`],
        queryFn: ({ signal }: { signal?: AbortSignal }) =>
          api<Record<string, unknown>>(`/groups/${gid}/ranking`, { signal }),
        enabled: Boolean(gid),
      };
    }),
  });

  const usersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const u of usersQuery.data ?? []) {
      const norm = normalizePlayer(u);
      map.set(norm.userId, norm);
    }
    return map;
  }, [usersQuery.data]);

  const groupsById = useMemo(() => {
    const map = new Map<string, Group>();
    (groupsQuery.data ?? []).forEach((g, idx) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? "");
      const name = String(
        g.name || raw.groupName || `${String.fromCharCode(65 + idx)}조`,
      );
      if (gid) map.set(gid, { ...g, groupId: gid, name });
    });
    return map;
  }, [groupsQuery.data]);

  const normalizedMatches = useMemo(() => {
    const bestOf = activeCompetition?.bestOf || 5;
    return (matchesQuery.data ?? []).map((m, i) =>
      normalizeAgotMatch(m, i, usersById, groupsById, bestOf),
    );
  }, [matchesQuery.data, usersById, groupsById, activeCompetition]);

  const groupStandings = useMemo(() => {
    return (groupsQuery.data ?? []).map((g, idx) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? idx + 1);
      const groupName = String(
        g.name || raw.groupName || `${String.fromCharCode(65 + idx)}조`,
      );

      const rankingData = groupRankingQueries[idx]?.data;
      const finalized = Boolean(
        rankingData?.finalized ?? (raw.isFinalized === "Y"),
      );

      const embedded = Array.isArray(g.participants) ? g.participants : [];
      const fetched = groupParticipantQueries[idx]?.data ?? [];
      const memberList: { userId: string; name: string }[] =
        embedded.length > 0
          ? embedded.map((p) => {
              const np = normalizePlayer(p);
              return { userId: np.userId, name: np.name };
            })
          : fetched.map((item) => {
              const np = normalizeAgotParticipant(item, usersById);
              return { userId: np.userId, name: np.name };
            });

      const groupMatches = normalizedMatches.filter(
        (m) => m.groupId === gid && m.status === "COMPLETED",
      );

      // 선수별 집계
      const map = new Map<
        string,
        {
          userId: string;
          name: string;
          played: number;
          wins: number;
          losses: number;
          setsWon: number;
          setsLost: number;
          pointsWon: number;
          pointsLost: number;
        }
      >();

      for (const mem of memberList) {
        map.set(mem.userId, {
          userId: mem.userId,
          name: mem.name,
          played: 0,
          wins: 0,
          losses: 0,
          setsWon: 0,
          setsLost: 0,
          pointsWon: 0,
          pointsLost: 0,
        });
      }

      for (const m of groupMatches) {
        const aKey = m.sideAIds[0] || m.sideAName;
        const bKey = m.sideBIds[0] || m.sideBName;
        if (!map.has(aKey)) {
          map.set(aKey, {
            userId: aKey,
            name: m.sideAName,
            played: 0,
            wins: 0,
            losses: 0,
            setsWon: 0,
            setsLost: 0,
            pointsWon: 0,
            pointsLost: 0,
          });
        }
        if (!map.has(bKey)) {
          map.set(bKey, {
            userId: bKey,
            name: m.sideBName,
            played: 0,
            wins: 0,
            losses: 0,
            setsWon: 0,
            setsLost: 0,
            pointsWon: 0,
            pointsLost: 0,
          });
        }
        const aStat = map.get(aKey)!;
        const bStat = map.get(bKey)!;
        aStat.played += 1;
        bStat.played += 1;
        if (m.winnerSide === "A") {
          aStat.wins += 1;
          bStat.losses += 1;
        } else if (m.winnerSide === "B") {
          bStat.wins += 1;
          aStat.losses += 1;
        }
        aStat.setsWon += m.sideASets;
        aStat.setsLost += m.sideBSets;
        bStat.setsWon += m.sideBSets;
        bStat.setsLost += m.sideASets;
        for (const s of m.sets) {
          aStat.pointsWon += s.a;
          aStat.pointsLost += s.b;
          bStat.pointsWon += s.b;
          bStat.pointsLost += s.a;
        }
      }

      // 동률자 간 승수 계산 헬퍼
      const h2hWins = (uid: string, tiedIds: Set<string>) => {
        let count = 0;
        for (const m of groupMatches) {
          const aKey = m.sideAIds[0] || m.sideAName;
          const bKey = m.sideBIds[0] || m.sideBName;
          if (tiedIds.has(aKey) && tiedIds.has(bKey)) {
            if (aKey === uid && m.winnerSide === "A") count++;
            if (bKey === uid && m.winnerSide === "B") count++;
          }
        }
        return count;
      };

      const entriesArr = Array.from(map.values());
      const winsGroups = new Map<number, Set<string>>();
      for (const item of entriesArr) {
        if (!winsGroups.has(item.wins)) winsGroups.set(item.wins, new Set());
        winsGroups.get(item.wins)!.add(item.userId);
      }

      const sorted = entriesArr.sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        const tied = winsGroups.get(a.wins);
        if (tied && tied.size > 1) {
          const hA = h2hWins(a.userId, tied);
          const hB = h2hWins(b.userId, tied);
          if (hB !== hA) return hB - hA;
        }
        const ratioA =
          a.setsLost === 0
            ? a.setsWon > 0
              ? Number.POSITIVE_INFINITY
              : 0
            : a.setsWon / a.setsLost;
        const ratioB =
          b.setsLost === 0
            ? b.setsWon > 0
              ? Number.POSITIVE_INFINITY
              : 0
            : b.setsWon / b.setsLost;
        if (ratioB !== ratioA) return ratioB - ratioA;
        if (a.losses !== b.losses) return a.losses - b.losses;
        return a.name.localeCompare(b.name, "ko");
      });

      const rows: ComputedStandingRow[] = sorted.map((item, rIdx) => {
        const setRatioVal =
          item.setsLost === 0
            ? item.setsWon > 0
              ? Number.POSITIVE_INFINITY
              : 0
            : item.setsWon / item.setsLost;
        const setRatioLabel =
          item.setsLost === 0
            ? item.setsWon > 0
              ? "∞"
              : "0.00"
            : (item.setsWon / item.setsLost).toFixed(2);
        return {
          rank: rIdx + 1,
          userId: item.userId,
          name: item.name,
          played: item.played,
          wins: item.wins,
          losses: item.losses,
          setsWon: item.setsWon,
          setsLost: item.setsLost,
          setRatioLabel,
          setRatioVal,
          pointsWon: item.pointsWon,
          pointsLost: item.pointsLost,
          finalized,
        };
      });

      return {
        groupId: gid,
        groupName,
        finalized,
        rows,
      };
    });
  }, [
    groupsQuery.data,
    groupRankingQueries,
    groupParticipantQueries,
    normalizedMatches,
    usersById,
  ]);

  async function handleFinalizeGroup(groupId: string, groupName: string, finalized: boolean) {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 조 순위를 확정할 수 있습니다.");
      return;
    }
    setBusyGroupId(groupId);
    setError("");
    setFeedback("");
    try {
      if (finalized) {
        await api(
          `/groups/${groupId}/unfinalize`,
          json("POST", { reason: "운영자 순위 재검토" }),
        );
        setFeedback(`${groupName} 순위 확정이 해제되었습니다.`);
      } else {
        await api(`/groups/${groupId}/finalize`, json("POST"));
        setFeedback(`${groupName} 순위가 최종 확정되었습니다.`);
      }
      await queryClient.invalidateQueries({
        queryKey: [`/groups/${groupId}/ranking`],
      });
    } catch (err) {
      setError((err as Error).message || "조 순위 확정 처리에 실패했습니다.");
    } finally {
      setBusyGroupId(null);
    }
  }

  function handleExportCsv() {
    const csvRows: (string | number)[][] = [];
    for (const g of groupStandings) {
      for (const r of g.rows) {
        csvRows.push([
          g.groupName,
          r.rank,
          r.name,
          r.played,
          r.wins,
          r.losses,
          r.setsWon,
          r.setsLost,
          r.setRatioLabel,
          r.finalized ? "확정" : "잠정",
        ]);
      }
    }
    downloadCsv(
      `AGOT_조별순위_${activeCompetition?.name || "전체"}.csv`,
      [
        "조",
        "순위",
        "선수/팀",
        "경기",
        "승",
        "패",
        "세트 득",
        "세트 실",
        "세트 득실률",
        "상태",
      ],
      csvRows,
    );
  }

  const report = finalReportQuery.data;

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>순위 및 입상자 관리</h1>
          <p>승수, 동률자 간 성적, 본선 결과를 기준으로 순위와 입상자를 관리합니다.</p>
        </div>
        <div className="agot-header-actions agot-no-print">
          <button
            type="button"
            className="agot-btn"
            onClick={handleExportCsv}
            disabled={!groupStandings.length}
          >
            순위 CSV
          </button>
          <button
            type="button"
            className="agot-btn"
            onClick={() => window.print()}
          >
            인쇄
          </button>
        </div>
      </div>

      <PendingApiBanner
        endpoint="GET·PUT /api/v1/competitions/{id}/awards"
        description="조별 순위 조회·자동 산출 및 조 확정(POST /groups/{id}/finalize)은 연동되어 있으며, 종목별 입상자 수동 확정 전용 API는 백엔드 추가 예정입니다."
      />

      {feedback && (
        <div className="agot-notice-box" role="status" style={{ marginBottom: 14 }}>
          {feedback}
        </div>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <QueryState
        pending={tournamentsQuery.isPending}
        error={tournamentsQuery.error}
        retry={() => tournamentsQuery.refetch()}
      >
        <TournamentCompetitionBar
          tournaments={tournaments}
          activeTournament={activeTournament}
          onSelectTournament={selectTournament}
          competitions={competitions}
          activeCompetition={activeCompetition}
          onSelectCompetition={selectCompetition}
        />

        <section className="agot-card">
          <div className="agot-card-header">
            <h2>조별리그 순위 기준</h2>
          </div>
          <div className="agot-notice-box" style={{ marginTop: 0 }}>
            승수 → 동률자 간 승수 → 동률자 간 세트 득실률 → 세트별 점수가 모두 입력된 경우
            동률자 간 점수 득실률. 미해결 동률은 운영자 확정이 필요합니다.
          </div>
        </section>

        {groupStandings.length === 0 ? (
          <section className="agot-card">
            <div className="agot-notice-box" style={{ marginTop: 0 }}>
              편성된 조가 없습니다. <strong>조 편성 및 대진표</strong> 화면에서 조 편성을
              먼저 진행해주세요.
            </div>
          </section>
        ) : (
          groupStandings.map((g) => (
            <section className="agot-card" key={g.groupId}>
              <div className="agot-card-header">
                <h2>
                  {g.groupName} 순위 ({g.finalized ? "확정" : "잠정"})
                </h2>
                {isAdmin && (
                  <button
                    type="button"
                    className={`agot-btn sm agot-no-print ${
                      g.finalized ? "" : "primary"
                    }`}
                    disabled={busyGroupId === g.groupId}
                    onClick={() =>
                      void handleFinalizeGroup(
                        g.groupId,
                        g.groupName,
                        g.finalized,
                      )
                    }
                  >
                    {g.finalized ? "확정 해제" : "조 순위 확정"}
                  </button>
                )}
              </div>

              <div className="agot-table-wrap">
                <table className="agot-table">
                  <thead>
                    <tr>
                      <th>순위</th>
                      <th>선수 / 팀</th>
                      <th>경기</th>
                      <th>승</th>
                      <th>패</th>
                      <th>세트 득</th>
                      <th>세트 실</th>
                      <th>세트 득실률</th>
                      <th>상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((row) => (
                      <tr key={row.userId}>
                        <td>{row.rank}</td>
                        <td>
                          <strong>{row.name}</strong>
                        </td>
                        <td>{row.played}</td>
                        <td>{row.wins}</td>
                        <td>{row.losses}</td>
                        <td>{row.setsWon}</td>
                        <td>{row.setsLost}</td>
                        <td>{row.setRatioLabel}</td>
                        <td>
                          <span
                            className={`agot-pill ${
                              row.finalized ? "teal" : ""
                            }`}
                          >
                            {row.finalized ? "확정" : "잠정"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))
        )}

        {/* 최종 입상자 섹션 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>
              <span className="inline-flex items-center gap-2">
                <Trophy size={16} /> 최종 입상자 현황
              </span>
            </h2>
          </div>

          <div className="agot-select-grid3">
            <div className="agot-group-box">
              <div className="agot-group-box-head">
                <span className="agot-pill teal">우승 (1위)</span>
              </div>
              <strong style={{ fontSize: 16 }}>
                {report?.champion?.name || "본선 완료 후 결정"}
              </strong>
            </div>
            <div className="agot-group-box">
              <div className="agot-group-box-head">
                <span className="agot-pill blue">준우승 (2위)</span>
              </div>
              <strong style={{ fontSize: 16 }}>
                {report?.runnerUp?.name || "본선 완료 후 결정"}
              </strong>
            </div>
            <div className="agot-group-box">
              <div className="agot-group-box-head">
                <span className="agot-pill amber">공동 3위</span>
              </div>
              <strong style={{ fontSize: 16 }}>
                {report?.thirdPlace?.length
                  ? report.thirdPlace.map((p) => p.name).join(", ")
                  : "본선 완료 후 결정"}
              </strong>
            </div>
          </div>
        </section>
      </QueryState>
    </div>
  );
}
