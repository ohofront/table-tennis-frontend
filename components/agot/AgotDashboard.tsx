"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { Users, Trophy, CheckCircle2, TrendingUp, Plus } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { list } from "@/lib/api";
import type { Match, Player } from "@/lib/types";
import { useActiveTournament } from "@/store/agot";
import { normalizeAgotParticipant } from "@/lib/agotData";
import { QueryState } from "@/components/common/QueryState";

export function AgotDashboard() {
  const {
    tournamentsQuery,
    activeTournament,
    competitions,
    selectCompetition,
  } = useActiveTournament(true);

  const usersQuery = useList<Player>("/users");
  const participantsPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants`
    : "";
  const participantsQuery = useList<Record<string, unknown>>(
    participantsPath,
    Boolean(activeTournament),
  );

  const compMatchesQueries = useQueries({
    queries: competitions.map((c) => ({
      queryKey: [`/competitions/${c.competitionId}/matches`],
      queryFn: ({ signal }: { signal?: AbortSignal }) =>
        list<Match>(`/competitions/${c.competitionId}/matches`, signal),
      enabled: Boolean(c.competitionId),
    })),
  });

  const participants = useMemo(
    () => (participantsQuery.data ?? []).map((p) => normalizeAgotParticipant(p)),
    [participantsQuery.data],
  );

  const compRows = useMemo(() => {
    return competitions.map((c, idx) => {
      const matches = compMatchesQueries[idx]?.data ?? [];
      const nonBye = matches.filter(
        (m) => String((m as unknown as Record<string, unknown>).isBye ?? "N") !== "Y",
      );
      const total = nonBye.length;
      const completed = nonBye.filter((m) => m.status === "COMPLETED").length;
      const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
      const assignedEntries = participants.filter(
        (p) => !p.divisionField || p.divisionField === c.name,
      ).length;
      const statusLabel =
        total > 0 && completed === total
          ? "완료"
          : completed > 0 || c.status === "IN_PROGRESS"
            ? "진행"
            : "준비";
      return {
        ...c,
        entryCount: assignedEntries,
        totalMatches: total,
        completedMatches: completed,
        progressRate: rate,
        statusLabel,
      };
    });
  }, [competitions, compMatchesQueries, participants]);

  const totals = useMemo(() => {
    const sumTotal = compRows.reduce((acc, r) => acc + r.totalMatches, 0);
    const sumCompleted = compRows.reduce((acc, r) => acc + r.completedMatches, 0);
    const totalMatches = sumTotal || activeTournament?.totalMatches || 0;
    const completedMatches =
      sumTotal > 0 ? sumCompleted : activeTournament?.completedMatches || 0;
    const progressRate =
      totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;
    const drawsGenerated = compRows.filter((r) => r.totalMatches > 0).length;
    return {
      memberCount: usersQuery.data?.length ?? 0,
      entryCount:
        participants.length || activeTournament?.currentParticipants || 0,
      competitionCount: competitions.length,
      totalMatches,
      completedMatches,
      progressRate,
      drawsGenerated,
    };
  }, [
    compRows,
    activeTournament,
    usersQuery.data,
    participants.length,
    competitions.length,
  ]);

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>대시보드</h1>
          <p>대회 준비부터 경기 결과까지 한눈에 확인하세요.</p>
        </div>
        <div className="agot-header-actions">
          <Link href="/tournaments?new=1" className="agot-btn primary">
            <Plus size={16} /> 신규 대회
          </Link>
        </div>
      </div>

      <QueryState
        pending={tournamentsQuery.isPending}
        error={tournamentsQuery.error}
        retry={() => tournamentsQuery.refetch()}
      >
        {/* 현재 선택 대회 배너 */}
        <section className="agot-hero-banner">
          {activeTournament ? (
            <>
              <div>
                <div className="agot-hero-eyebrow">현재 선택 대회</div>
                <h2>{activeTournament.name}</h2>
                <div className="agot-hero-sub">
                  {[
                    activeTournament.startDate,
                    activeTournament.venue !== "-" ? activeTournament.venue : "",
                    activeTournament.region,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <div className="agot-hero-actions">
                <Link href="/tournaments" className="agot-btn white">
                  대회 전환
                </Link>
                <Link href="/match-records" className="agot-btn white">
                  경기 진행
                </Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="agot-hero-eyebrow">현재 선택 대회 없음</div>
                <h2>등록된 대회가 없습니다</h2>
                <div className="agot-hero-sub">
                  신규 대회를 등록하고 종목별 참가자와 대진표를 구성하세요.
                </div>
              </div>
              <div className="agot-hero-actions">
                <Link href="/tournaments?new=1" className="agot-btn white">
                  + 신규 대회 등록
                </Link>
              </div>
            </>
          )}
        </section>

        {/* 상단 요약 카드 4개 */}
        <div className="agot-stat-grid">
          <div className="agot-stat-card">
            <div className="agot-stat-top">
              <span>등록 회원</span>
              <span className="agot-stat-icon">
                <Users size={15} />
              </span>
            </div>
            <div className="agot-stat-value">{totals.memberCount}명</div>
            <div className="agot-stat-sub">전체 회원 및 선수</div>
          </div>

          <div className="agot-stat-card">
            <div className="agot-stat-top">
              <span>대회 참가</span>
              <span className="agot-stat-icon">
                <Trophy size={15} />
              </span>
            </div>
            <div className="agot-stat-value">{totals.entryCount}팀</div>
            <div className="agot-stat-sub">{totals.competitionCount}개 종목</div>
          </div>

          <div className="agot-stat-card">
            <div className="agot-stat-top">
              <span>경기 완료</span>
              <span className="agot-stat-icon">
                <CheckCircle2 size={15} />
              </span>
            </div>
            <div className="agot-stat-value">
              {totals.completedMatches} / {totals.totalMatches}
            </div>
            <div className="agot-stat-sub">등록된 경기 기준</div>
          </div>

          <div className="agot-stat-card">
            <div className="agot-stat-top">
              <span>진행률</span>
              <span className="agot-stat-icon">
                <TrendingUp size={15} />
              </span>
            </div>
            <div className="agot-stat-value">{totals.progressRate}%</div>
            <div className="agot-stat-sub">전체 경기 완료율</div>
          </div>
        </div>

        {/* 중앙 2열: 종목별 운영 현황 & 운영 진행 현황 */}
        <div className="agot-two-col">
          <section className="agot-card">
            <div className="agot-card-header">
              <h2>종목별 운영 현황</h2>
              <Link href="/entries" className="agot-btn sm">
                종목 관리
              </Link>
            </div>
            {compRows.length === 0 ? (
              <div className="agot-notice-box">
                아직 추가된 운영 종목이 없습니다.{" "}
                <Link href="/entries" className="text-link">
                  <strong>종목별 참가 등록</strong>
                </Link>
                에서 운영 종목을 추가하세요.
              </div>
            ) : (
              <div className="agot-table-wrap">
                <table className="agot-table">
                  <thead>
                    <tr>
                      <th>종목</th>
                      <th>참가</th>
                      <th>경기</th>
                      <th>진행률</th>
                      <th>상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compRows.map((row) => (
                      <tr key={row.competitionId}>
                        <td>
                          <Link
                            href="/match-records"
                            onClick={() => selectCompetition(row.competitionId)}
                          >
                            <strong>{row.name}</strong>
                            <span className="agot-table-sub">
                              {row.categoryLabel}
                            </span>
                          </Link>
                        </td>
                        <td>{row.entryCount}팀</td>
                        <td>
                          {row.completedMatches} / {row.totalMatches}
                        </td>
                        <td>{row.progressRate}%</td>
                        <td>
                          <span
                            className={`agot-pill ${
                              row.statusLabel === "완료"
                                ? "blue"
                                : row.statusLabel === "진행"
                                  ? "teal"
                                  : "amber"
                            }`}
                          >
                            {row.statusLabel}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="agot-card">
            <div className="agot-card-header">
              <h2>운영 진행 현황</h2>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>전체 경기 진행률</span>
              <span>{totals.progressRate}%</span>
            </div>
            <div className="agot-progress-track">
              <div
                className="agot-progress-bar"
                style={{ width: `${Math.min(100, totals.progressRate)}%` }}
              />
            </div>
            <div className="agot-kv-list">
              <div className="agot-kv-row">
                <span>회원 등록</span>
                <strong>{totals.memberCount}건</strong>
              </div>
              <div className="agot-kv-row">
                <span>종목별 참가 등록</span>
                <strong>{totals.entryCount}건</strong>
              </div>
              <div className="agot-kv-row">
                <span>대진표 생성</span>
                <strong>{totals.drawsGenerated}건</strong>
              </div>
              <div className="agot-kv-row">
                <span>결과 등록 완료</span>
                <strong>{totals.completedMatches}건</strong>
              </div>
            </div>
          </section>
        </div>

        {/* 하단: 대회 운영 순서 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>대회 운영 순서</h2>
          </div>
          <div className="agot-steps-grid">
            <Link href="/players" className="agot-step-box">
              <span className="agot-step-num">1</span>
              <span>회원 등록</span>
            </Link>
            <Link href="/entries" className="agot-step-box">
              <span className="agot-step-num">2</span>
              <span>참가 등록</span>
            </Link>
            <Link href="/draws" className="agot-step-box">
              <span className="agot-step-num">3</span>
              <span>대진표 생성</span>
            </Link>
            <Link href="/match-records" className="agot-step-box">
              <span className="agot-step-num">4</span>
              <span>경기 기록</span>
            </Link>
            <Link href="/standings" className="agot-step-box">
              <span className="agot-step-num">5</span>
              <span>순위 · 입상</span>
            </Link>
          </div>
        </section>
      </QueryState>
    </div>
  );
}
