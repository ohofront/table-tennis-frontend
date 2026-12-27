"use client";
import Link from "next/link";
import { Users, Trophy, CheckCircle2, TrendingUp, Plus } from "lucide-react";
import { useApi, useList } from "@/hooks/useApi";
import { useActiveTournament } from "@/store/agot";
import {
  eventTypeToCategoryLabel,
  type MemberResponse,
  type TournamentSummaryResponse,
} from "@/lib/agotData";
import { QueryState } from "@/components/common/QueryState";

export function AgotDashboard() {
  const {
    tournamentsQuery,
    activeTournament,
    selectCompetition,
  } = useActiveTournament(false);

  const summaryPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/summary`
    : "";
  const summaryQuery = useApi<TournamentSummaryResponse>(
    summaryPath,
    Boolean(activeTournament),
  );

  // 대회가 아직 없을 때도 전체 회원 수를 표시하기 위한 보조 조회
  const membersFallbackQuery = useList<MemberResponse>(
    "/members?size=200",
    !activeTournament,
  );

  const summary = summaryQuery.data;
  const memberCount =
    summary?.memberCount ?? membersFallbackQuery.data?.length ?? 0;
  const entryCount =
    summary?.entryCount ?? activeTournament?.currentParticipants ?? 0;
  const competitionCount =
    summary?.competitionCount ?? activeTournament?.competitionCount ?? 0;
  const totalMatches =
    summary?.totalMatches ?? activeTournament?.totalMatches ?? 0;
  const completedMatches =
    summary?.completedMatches ?? activeTournament?.completedMatches ?? 0;
  const progressRate =
    summary?.progressRate != null
      ? Math.round(summary.progressRate * 10) / 10
      : activeTournament?.progressRate ?? 0;

  const compRows = summary?.competitions ?? [];
  const pipeline = summary?.pipeline ?? {
    memberRegistered: memberCount,
    entriesRegistered: entryCount,
    drawsGenerated: compRows.filter((c) => c.totalMatches > 0).length,
    resultsCompleted: completedMatches,
  };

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
        pending={
          tournamentsQuery.isPending ||
          (Boolean(activeTournament) && summaryQuery.isPending)
        }
        error={tournamentsQuery.error || summaryQuery.error}
        retry={() => {
          void tournamentsQuery.refetch();
          if (activeTournament) void summaryQuery.refetch();
        }}
      >
        {/* 현재 선택 대회 배너 */}
        <section className="agot-hero-banner">
          {activeTournament ? (
            <>
              <div>
                <div className="agot-hero-eyebrow">현재 선택 대회</div>
                <h2><Link href="/tournaments">{summary?.tournamentName || activeTournament.name}</Link></h2>
                <div className="agot-hero-sub">
                  {[
                    summary?.startDate || activeTournament.startDate,
                    (summary?.location || activeTournament.venue) !== "-"
                      ? summary?.location || activeTournament.venue
                      : "",
                    summary?.region || activeTournament.region,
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
          <Link href="/players" className="agot-stat-card">
            <div className="agot-stat-top">
              <span>등록 회원</span>
              <span className="agot-stat-icon">
                <Users size={15} />
              </span>
            </div>
            <div className="agot-stat-value">{memberCount}명</div>
            <div className="agot-stat-sub">전체 회원 및 선수</div>
          </Link>

          <Link href="/entries" className="agot-stat-card">
            <div className="agot-stat-top">
              <span>대회 참가</span>
              <span className="agot-stat-icon">
                <Trophy size={15} />
              </span>
            </div>
            <div className="agot-stat-value">{entryCount}팀</div>
            <div className="agot-stat-sub">{competitionCount}개 종목</div>
          </Link>

          <Link href="/match-records" className="agot-stat-card">
            <div className="agot-stat-top">
              <span>경기 완료</span>
              <span className="agot-stat-icon">
                <CheckCircle2 size={15} />
              </span>
            </div>
            <div className="agot-stat-value">
              {completedMatches} / {totalMatches}
            </div>
            <div className="agot-stat-sub">등록된 경기 기준</div>
          </Link>

          <Link href="/match-records" className="agot-stat-card">
            <div className="agot-stat-top">
              <span>진행률</span>
              <span className="agot-stat-icon">
                <TrendingUp size={15} />
              </span>
            </div>
            <div className="agot-stat-value">{progressRate}%</div>
            <div className="agot-stat-sub">전체 경기 완료율</div>
          </Link>
        </div>

        {/* 중앙 2열: 종목별 운영 현황 & 운영 진행 현황 */}
        <div className="agot-two-col">
          <section className="agot-card">
            <div className="agot-card-header">
              <h2><Link href="/entries">종목별 운영 현황</Link></h2>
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
                    {compRows.map((row) => {
                      const rate = Math.round((row.progressRate ?? 0) * 10) / 10;
                      const statusLabel =
                        row.status === "COMPLETED" ||
                        (row.totalMatches > 0 &&
                          row.completedMatches === row.totalMatches)
                          ? "완료"
                          : row.status === "IN_PROGRESS" ||
                              row.completedMatches > 0
                            ? "진행"
                            : "준비";
                      return (
                        <tr key={row.competitionId}>
                          <td>
                            <Link
                              href="/match-records"
                              onClick={() =>
                                selectCompetition(String(row.competitionId))
                              }
                            >
                              <strong>{row.competitionName}</strong>
                              <span className="agot-table-sub">
                                {eventTypeToCategoryLabel(
                                  row.eventType,
                                  undefined,
                                  row.competitionName,
                                )}
                              </span>
                            </Link>
                          </td>
                          <td>{row.entryCount}팀</td>
                          <td>
                            {row.completedMatches} / {row.totalMatches}
                          </td>
                          <td>{rate}%</td>
                          <td>
                            <span
                              className={`agot-pill ${
                                statusLabel === "완료"
                                  ? "blue"
                                  : statusLabel === "진행"
                                    ? "teal"
                                    : "amber"
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="agot-card">
            <div className="agot-card-header">
              <h2><Link href="/match-records">운영 진행 현황</Link></h2>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>전체 경기 진행률</span>
              <span>{progressRate}%</span>
            </div>
            <div className="agot-progress-track">
              <div
                className="agot-progress-bar"
                style={{ width: `${Math.min(100, progressRate)}%` }}
              />
            </div>
            <div className="agot-kv-list">
              <Link href="/players" className="agot-kv-row">
                <span>회원 등록</span>
                <strong>{pipeline.memberRegistered}건</strong>
              </Link>
              <Link href="/entries" className="agot-kv-row">
                <span>종목별 참가 등록</span>
                <strong>{pipeline.entriesRegistered}건</strong>
              </Link>
              <Link href="/draws" className="agot-kv-row">
                <span>대진표 생성</span>
                <strong>{pipeline.drawsGenerated}건</strong>
              </Link>
              <Link href="/match-records" className="agot-kv-row">
                <span>결과 등록 완료</span>
                <strong>{pipeline.resultsCompleted}건</strong>
              </Link>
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
