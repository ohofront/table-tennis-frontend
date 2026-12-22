"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useApi, useList } from "@/hooks/useApi";
import type {
  Tournament,
  Group,
  Match,
  MatchFormat,
  Competition,
} from "@/lib/types";
import { QueryState } from "@/components/common/QueryState";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  RegistrationBadge,
  CapacityBar,
} from "@/components/common/RegistrationBadge";
import { AdminOnly } from "@/components/common/AdminOnly";
import { TournamentBracket } from "@/components/match/TournamentBracket";
import { Modal } from "@/components/common/Modal";
import { normalizePlayer } from "@/components/screens/Players";
import { TournamentBasicForm } from "@/components/screens/tournament/TournamentBasicForm";
import { ParticipantsManager } from "@/components/screens/tournament/ParticipantsManager";
import { RulesConfigPanel } from "@/components/screens/tournament/RulesConfigPanel";
import { GroupAssignmentPanel } from "@/components/screens/tournament/GroupAssignmentPanel";
import { BracketConfigPanel } from "@/components/screens/tournament/BracketConfigPanel";
import { MatchOrderPanel } from "@/components/screens/tournament/MatchOrderPanel";
import { ScheduleCourtPanel } from "@/components/screens/tournament/ScheduleCourtPanel";
import { LiveCourtBoard } from "@/components/screens/tournament/LiveCourtBoard";
import { GroupRankingPanel } from "@/components/screens/tournament/GroupRankingPanel";
import { FinalReportPanel } from "@/components/screens/tournament/FinalReportPanel";
import { api, json } from "@/lib/api";
import { date } from "@/lib/format";
import {
  Plus,
  Copy,
  CheckCircle2,
  Shuffle,
  Search,
  Users,
  Activity,
  Trophy,
  CalendarDays,
  Trash2,
} from "lucide-react";

function normalizeTournament(t: Tournament) {
  const raw = t as unknown as Record<string, unknown>;
  return {
    ...t,
    year: t.year || (raw.tournamentYear as number) || new Date().getFullYear(),
    tournamentId: String(t.tournamentId ?? raw.id ?? ""),
    name: t.name || (raw.tournamentName as string) || "대회",
    venue: t.venue || (raw.location as string) || "-",
    eventInfo: (raw.eventInfo as string) || "",
    currentParticipants:
      t.currentParticipants ?? (raw.currentParticipants as number) ?? 0,
    capacity: t.capacity ?? (raw.capacity as number),
    registrationStart:
      t.registrationStart ?? (raw.registrationStart as string),
    registrationEnd: t.registrationEnd ?? (raw.registrationEnd as string),
    isClosed: t.isClosed ?? (raw.isClosed as string),
    totalMatches: Number(raw.totalMatches ?? 0),
    completedMatches: Number(raw.completedMatches ?? 0),
  };
}

/**
 * SCR-001 대회 목록 / 대시보드
 */
export function Tournaments() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const data = useList<Tournament>("/tournaments");
  const normalized = useMemo(
    () => (data.data ?? []).map(normalizeTournament),
    [data.data],
  );

  const filtered = useMemo(() => {
    return normalized.filter((t) => {
      if (status && t.status !== status) return false;
      if (
        keyword.trim() &&
        !t.name.toLowerCase().includes(keyword.trim().toLowerCase()) &&
        !t.venue.toLowerCase().includes(keyword.trim().toLowerCase())
      ) {
        return false;
      }
      const start = t.startDate?.slice(0, 10) || "";
      if (fromDate && start && start < fromDate) return false;
      if (toDate && start && start > toDate) return false;
      return true;
    });
  }, [normalized, status, keyword, fromDate, toDate]);

  // 운영 현황 요약 (SCR-001)
  const summary = useMemo(() => {
    const totalParticipants = filtered.reduce(
      (sum, t) => sum + (t.currentParticipants || 0),
      0,
    );
    const totalMatches = filtered.reduce((sum, t) => sum + t.totalMatches, 0);
    const completedMatches = filtered.reduce(
      (sum, t) => sum + t.completedMatches,
      0,
    );
    const progressRate =
      totalMatches > 0
        ? ((completedMatches / totalMatches) * 100).toFixed(1)
        : "0.0";
    const activeCount = filtered.filter((t) => t.status === "IN_PROGRESS").length;
    return {
      totalParticipants,
      totalMatches,
      completedMatches,
      progressRate,
      currentStatus:
        activeCount > 0
          ? `진행 중 (${activeCount}개)`
          : filtered.length > 0
            ? "준비 / 완료"
            : "-",
    };
  }, [filtered]);

  async function handleCopyTournament(t: ReturnType<typeof normalizeTournament>) {
    setErrorMsg("");
    setFeedback("");
    setBusyId(t.tournamentId);
    try {
      await api(
        "/tournaments",
        json("POST", {
          tournamentYear: t.year,
          tournamentName: `${t.name} (복사)`,
          location: t.venue,
          startDate: t.startDate?.slice(0, 10),
          endDate: t.endDate?.slice(0, 10),
          eventInfo: t.eventInfo || undefined,
          capacity: t.capacity || undefined,
          isClosed: "N",
        }),
      );
      setFeedback(`'${t.name}' 대회를 복사하여 신규 대회를 생성했습니다.`);
      await queryClient.invalidateQueries({ queryKey: ["/tournaments"] });
    } catch (err) {
      setErrorMsg((err as Error).message || "대회 복사에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleFinalizeTournament(
    t: ReturnType<typeof normalizeTournament>,
  ) {
    if (
      !window.confirm(
        `'${t.name}' 대회를 종료 처리할까요? 종료 후에는 조회 전용으로 전환됩니다.`,
      )
    )
      return;
    setErrorMsg("");
    setFeedback("");
    setBusyId(t.tournamentId);
    try {
      await api(`/tournaments/${t.year}/${t.tournamentId}/finalize`, json("POST"));
      setFeedback(`'${t.name}' 대회가 종료 처리되었습니다.`);
      await queryClient.invalidateQueries({ queryKey: ["/tournaments"] });
    } catch (err) {
      setErrorMsg((err as Error).message || "대회 종료 처리에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteTournament(
    t: ReturnType<typeof normalizeTournament>,
  ) {
    if (t.status === "IN_PROGRESS") {
      setErrorMsg(
        "진행 중인 대회는 삭제할 수 없습니다. 종료 또는 취소 처리 후 삭제해주세요.",
      );
      return;
    }
    if (!window.confirm(`'${t.name}' 대회를 삭제하시겠습니까?`)) return;
    setErrorMsg("");
    setFeedback("");
    setBusyId(t.tournamentId);
    try {
      await api(`/tournaments/${t.year}/${t.tournamentId}`, json("DELETE"));
      setFeedback(`'${t.name}' 대회가 삭제되었습니다.`);
      await queryClient.invalidateQueries({ queryKey: ["/tournaments"] });
    } catch (err) {
      setErrorMsg((err as Error).message || "대회 삭제에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">대회운영 &gt; 대회 목록 / 대시보드 (SCR-001)</p>
          <h1>대회 목록 / 대시보드</h1>
          <p>대회를 조회하고 신규 대회를 등록하며 진행상태를 한눈에 확인합니다.</p>
        </div>
        <AdminOnly>
          <Link className="button" href="/tournaments/new">
            <Plus size={16} />
            신규 대회
          </Link>
        </AdminOnly>
      </div>

      {/* 검색 조건 */}
      <section className="panel form-panel mb-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="field">
            <label htmlFor="t-search-name">대회명 / 장소</label>
            <input
              id="t-search-name"
              placeholder="예: 2026 AGOT OPEN"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <div className="field md:col-span-2">
            <label>기간 (대회 시작일 기준)</label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="조회 시작일"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <span className="text-stone-400">~</span>
              <input
                type="date"
                aria-label="조회 종료일"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="t-search-status">상태</label>
            <div className="flex gap-2">
              <select
                id="t-search-status"
                aria-label="대회 상태"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="flex-1"
              >
                <option value="">전체</option>
                <option value="SCHEDULED">준비 (예정)</option>
                <option value="IN_PROGRESS">진행 중</option>
                <option value="COMPLETED">종료</option>
                <option value="CANCELLED">취소</option>
              </select>
              <button
                type="button"
                className="button secondary small"
                onClick={() => void data.refetch()}
              >
                <Search size={14} />
                조회
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 운영 현황 요약 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        {[
          {
            label: "참가자",
            value: `${summary.totalParticipants} 명`,
            icon: Users,
          },
          {
            label: "전체 경기",
            value: `${summary.totalMatches} 경기`,
            icon: CalendarDays,
          },
          {
            label: "완료 경기",
            value: `${summary.completedMatches} 경기`,
            icon: CheckCircle2,
          },
          {
            label: "진행률",
            value: `${summary.progressRate}%`,
            icon: Activity,
          },
          {
            label: "현재 상태",
            value: summary.currentStatus,
            icon: Trophy,
          },
        ].map(({ label, value, icon: Icon }) => (
          <div className="metric" key={label}>
            <span className="metric-icon">
              <Icon size={19} />
            </span>
            <div>
              <p>{label}</p>
              <strong className="text-lg">{value}</strong>
            </div>
          </div>
        ))}
      </div>

      {errorMsg && (
        <p role="alert" className="alert mb-4">
          {errorMsg}
        </p>
      )}
      {feedback && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {feedback}
        </p>
      )}

      {/* 대회 목록 테이블 */}
      <section className="panel">
        <div className="panel-heading">
          <h2>대회 목록 ({filtered.length}건)</h2>
          <span className="text-xs text-stone-500">
            종료된 대회는 조회 전용으로 처리됩니다.
          </span>
        </div>

        <QueryState
          pending={data.isPending}
          error={data.error}
          empty={!filtered.length}
          retry={() => data.refetch()}
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>대회명</th>
                  <th>일시</th>
                  <th>장소</th>
                  <th>종목 / 방식</th>
                  <th>참가자</th>
                  <th>진행률</th>
                  <th>상태</th>
                  <th>관리</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
                  const pct =
                    t.totalMatches > 0
                      ? `${((t.completedMatches / t.totalMatches) * 100).toFixed(1)}%`
                      : t.status === "COMPLETED"
                        ? "100%"
                        : "0%";
                  const isEnded = t.status === "COMPLETED";
                  return (
                    <tr key={`${t.year}-${t.tournamentId}`}>
                      <td>
                        <Link
                          href={`/tournaments/${t.year}/${t.tournamentId}`}
                          className="font-bold text-emerald-900 hover:underline"
                        >
                          {t.name}
                        </Link>
                        <div className="mt-1">
                          <RegistrationBadge
                            registrationStart={t.registrationStart}
                            registrationEnd={t.registrationEnd}
                            isClosed={t.isClosed}
                          />
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        {date(t.startDate)}
                        {t.endDate && t.endDate !== t.startDate
                          ? ` ~ ${date(t.endDate)}`
                          : ""}
                      </td>
                      <td>{t.venue}</td>
                      <td>{t.eventInfo || "조별리그+토너먼트"}</td>
                      <td>
                        {t.currentParticipants}명
                        {t.capacity ? ` / ${t.capacity}명` : ""}
                      </td>
                      <td className="font-semibold">{pct}</td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() =>
                              router.push(
                                `/tournaments/${t.year}/${t.tournamentId}`,
                              )
                            }
                          >
                            {isEnded ? "조회 >" : "운영 >"}
                          </button>
                          <AdminOnly>
                            <button
                              type="button"
                              title="대회 복사"
                              className="button secondary small"
                              disabled={busyId === t.tournamentId}
                              onClick={() => void handleCopyTournament(t)}
                            >
                              <Copy size={13} />
                            </button>
                            {!isEnded && (
                              <button
                                type="button"
                                title="대회 종료"
                                className="button secondary small"
                                disabled={busyId === t.tournamentId}
                                onClick={() => void handleFinalizeTournament(t)}
                              >
                                종료
                              </button>
                            )}
                            <button
                              type="button"
                              title="대회 삭제"
                              className="button danger small"
                              disabled={
                                busyId === t.tournamentId ||
                                t.status === "IN_PROGRESS"
                              }
                              onClick={() => void handleDeleteTournament(t)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </AdminOnly>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </QueryState>
      </section>
    </>
  );
}

type OpTabId =
  | "basic"
  | "participants"
  | "rules"
  | "groups"
  | "bracket-config"
  | "match-order"
  | "schedule"
  | "live"
  | "group-ranking"
  | "bracket"
  | "final-report";

const OPERATION_STAGES: {
  stage: string;
  tabs: { id: OpTabId; label: string; scr: string }[];
}[] = [
  {
    stage: "1. 경기준비",
    tabs: [
      { id: "basic", label: "기본정보", scr: "SCR-002" },
      { id: "participants", label: "참가자 / 팀", scr: "SCR-003" },
      { id: "rules", label: "경기 규칙", scr: "SCR-004" },
    ],
  },
  {
    stage: "2. 대진표 작성",
    tabs: [
      { id: "groups", label: "조 편성 / 시드", scr: "SCR-005" },
      { id: "bracket-config", label: "대진표 생성", scr: "SCR-006" },
      { id: "match-order", label: "경기순서 조회", scr: "SCR-007" },
      { id: "schedule", label: "일정 · 탁 배정", scr: "SCR-008" },
    ],
  },
  {
    stage: "3. 경기진행",
    tabs: [{ id: "live", label: "진행 현황판", scr: "SCR-009" }],
  },
  {
    stage: "4. 결과 / 순위",
    tabs: [
      { id: "group-ranking", label: "조별 순위", scr: "SCR-011" },
      { id: "bracket", label: "토너먼트 대진", scr: "SCR-012" },
      { id: "final-report", label: "최종 결과 / 통계", scr: "SCR-014" },
    ],
  },
];

/**
 * 대회 상세 운영 허브 (SCR-002 ~ SCR-014 통합 워크플로우)
 */
export function TournamentDetail({ year, id }: { year: string; id: string }) {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as OpTabId) || "basic";
  const [tab, setTab] = useState<OpTabId>(initialTab);
  const [competition, setCompetition] = useState("");

  const tournament = useApi<Tournament>(`/tournaments/${year}/${id}`);
  const compList = useList<Competition>(
    `/tournaments/${year}/${id}/competitions`,
  );

  const normalizedT = tournament.data
    ? normalizeTournament(tournament.data)
    : null;
  const tournamentKey = `${year}-${id}`;
  const isReadOnly = normalizedT?.status === "COMPLETED";

  const availableCompetitions = useMemo(() => {
    if (tournament.data?.competitions?.length) {
      return tournament.data.competitions;
    }
    if (compList.data?.length) {
      return compList.data.map((c) => {
        const raw = c as unknown as Record<string, unknown>;
        return {
          ...c,
          competitionId: String(c.competitionId ?? raw.id ?? ""),
          name: c.name || (raw.competitionName as string) || "경기 단계",
          matchFormat:
            c.matchFormat || (raw.matchFormat as MatchFormat) || "SINGLES",
          bestOf: c.bestOf || 5,
        };
      });
    }
    return [];
  }, [tournament.data, compList.data]);

  const selectedCompId =
    competition || availableCompetitions[0]?.competitionId || "";

  const matchesQuery = useList<Match>(
    `/competitions/${selectedCompId}/matches`,
    Boolean(selectedCompId),
  );
  const matches = matchesQuery.data ?? [];
  const hasMatches = matches.length > 0;
  const hasCompletedMatches = matches.some((m) => m.status === "COMPLETED");

  const activeTabMeta = OPERATION_STAGES.flatMap((s) => s.tabs).find(
    (t) => t.id === tab,
  );

  const needsCompetition = [
    "groups",
    "bracket-config",
    "match-order",
    "schedule",
    "live",
    "group-ranking",
    "bracket",
  ].includes(tab);

  return (
    <QueryState
      pending={tournament.isPending}
      error={tournament.error}
      retry={() => tournament.refetch()}
    >
      {normalizedT && (
        <div className="space-y-5">
          {/* 브레드크럼 및 헤더 */}
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                대회운영 &gt; 현재대회: {normalizedT.name} &gt;{" "}
                {activeTabMeta?.label} ({activeTabMeta?.scr})
              </p>
              <h1>{normalizedT.name}</h1>
              <p>
                {date(normalizedT.startDate)} ~ {date(normalizedT.endDate)} ·{" "}
                {normalizedT.venue}
                {isReadOnly && " · [종료 대회 - 조회 전용]"}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={normalizedT.status} />
                <RegistrationBadge
                  registrationStart={normalizedT.registrationStart}
                  registrationEnd={normalizedT.registrationEnd}
                  isClosed={normalizedT.isClosed}
                />
              </div>
              {Boolean(normalizedT.capacity) && (
                <div className="w-48">
                  <CapacityBar
                    current={normalizedT.currentParticipants}
                    capacity={normalizedT.capacity!}
                  />
                </div>
              )}
            </div>
          </div>

          {/* 4대 업무단계 운영 네비게이션 */}
          <nav
            className="panel p-3 space-y-2"
            aria-label="대회 운영 단계 메뉴"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {OPERATION_STAGES.map((group) => (
                <div
                  key={group.stage}
                  className="rounded-lg border border-stone-200 bg-stone-50/60 p-2"
                >
                  <p className="text-[11px] font-bold text-stone-500 px-1 mb-1.5">
                    {group.stage}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {group.tabs.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={tab === item.id}
                        onClick={() => setTab(item.id)}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          tab === item.id
                            ? "bg-emerald-700 text-white shadow-sm"
                            : "bg-white text-stone-700 border border-stone-200 hover:bg-emerald-50"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </nav>

          {/* 경기 단계 선택 바 (대진/진행/순위 탭 공통) */}
          {needsCompetition && (
            <div className="panel py-3 px-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <label
                  htmlFor="competition-select"
                  className="text-sm font-bold text-stone-700"
                >
                  경기 단계
                </label>
                <select
                  id="competition-select"
                  value={selectedCompId}
                  onChange={(e) => setCompetition(e.target.value)}
                >
                  {availableCompetitions.length === 0 && (
                    <option value="">등록된 경기 단계 없음</option>
                  )}
                  {availableCompetitions.map((c) => (
                    <option key={c.competitionId} value={c.competitionId}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-xs text-stone-500">
                전체 경기 {matches.length}건 · 완료{" "}
                {matches.filter((m) => m.status === "COMPLETED").length}건
              </div>
            </div>
          )}

          {/* 각 업무 화면 렌더링 */}
          {tab === "basic" && (
            <TournamentBasicForm
              mode="edit"
              initial={tournament.data}
              year={year}
              tournamentId={id}
              hasExistingMatches={hasMatches}
              onSavedNext={() => setTab("participants")}
            />
          )}

          {tab === "participants" && (
            <ParticipantsManager
              year={year}
              tournamentId={id}
              hasMatches={hasMatches}
              isReadOnly={isReadOnly}
            />
          )}

          {tab === "rules" && (
            <RulesConfigPanel
              tournamentKey={tournamentKey}
              hasCompletedMatches={hasCompletedMatches}
              isReadOnly={isReadOnly}
            />
          )}

          {needsCompetition && !selectedCompId && (
            <section className="panel text-center py-10 text-stone-500">
              등록된 경기 단계(Competition)가 없습니다. 기본정보에서 대회를
              설정하거나 경기 단계를 먼저 등록해주세요.
            </section>
          )}

          {tab === "groups" && selectedCompId && (
            <GroupAssignmentPanel
              competitionId={selectedCompId}
              year={year}
              tournamentId={id}
              tournamentKey={tournamentKey}
              isReadOnly={isReadOnly}
              onConfirmNext={() => setTab("bracket-config")}
            />
          )}

          {tab === "bracket-config" && selectedCompId && (
            <BracketConfigPanel
              competitionId={selectedCompId}
              year={year}
              tournamentId={id}
              tournamentKey={tournamentKey}
              existingMatches={matches}
              isReadOnly={isReadOnly}
              onGenerated={() => {
                void matchesQuery.refetch();
                setTab("match-order");
              }}
            />
          )}

          {tab === "match-order" && selectedCompId && (
            <QueryState
              pending={matchesQuery.isPending}
              error={matchesQuery.error}
              retry={() => matchesQuery.refetch()}
            >
              <MatchOrderPanel
                matches={matches}
                tournamentKey={tournamentKey}
                tournamentName={normalizedT.name}
                isReadOnly={isReadOnly}
              />
            </QueryState>
          )}

          {tab === "schedule" && selectedCompId && (
            <QueryState
              pending={matchesQuery.isPending}
              error={matchesQuery.error}
              retry={() => matchesQuery.refetch()}
            >
              <ScheduleCourtPanel
                matches={matches}
                tournamentKey={tournamentKey}
                tournamentDate={normalizedT.startDate}
                isReadOnly={isReadOnly}
              />
            </QueryState>
          )}

          {tab === "live" && selectedCompId && (
            <QueryState
              pending={matchesQuery.isPending}
              error={matchesQuery.error}
              retry={() => matchesQuery.refetch()}
            >
              <LiveCourtBoard
                matches={matches}
                tournamentKey={tournamentKey}
                onRefresh={() => void matchesQuery.refetch()}
                isReadOnly={isReadOnly}
              />
            </QueryState>
          )}

          {tab === "group-ranking" && selectedCompId && (
            <GroupRankingPanel
              competitionId={selectedCompId}
              tournamentKey={tournamentKey}
              isReadOnly={isReadOnly}
              onAdvanceToBracket={() => setTab("bracket")}
            />
          )}

          {tab === "bracket" && selectedCompId && (
            <section className="panel">
              <div className="panel-heading">
                <h2>토너먼트 대진 / 결과</h2>
                <span className="badge">SCR-012</span>
              </div>
              <QueryState
                pending={matchesQuery.isPending}
                error={matchesQuery.error}
                empty={!matches.length}
                retry={() => matchesQuery.refetch()}
              >
                <TournamentBracket matches={matches} />
              </QueryState>
            </section>
          )}

          {tab === "final-report" && (
            <FinalReportPanel
              year={year}
              tournamentId={id}
              tournamentName={normalizedT.name}
              tournamentKey={tournamentKey}
              matches={matches}
              isCompletedTournament={isReadOnly}
            />
          )}
        </div>
      )}
    </QueryState>
  );
}

/**
 * 하위 호환용 독립 조편성/대진표 뷰 (/competitions/[competitionId]/groups)
 */
export function CompetitionView({
  id,
  bracket = false,
}: {
  id: string;
  bracket?: boolean;
}) {
  const queryClient = useQueryClient();
  const groups = useList<Group>(`/competitions/${id}/groups`, !bracket);
  const matches = useList<Match>(`/competitions/${id}/matches`, bracket);

  const [groupCount, setGroupCount] = useState(4);
  const [seedByRanking, setSeedByRanking] = useState(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function executeAutoAssign() {
    setIsConfirmModalOpen(false);
    setError("");
    setSuccess("");
    setIsSubmitting(true);
    try {
      await api(
        `/competitions/${id}/groups/auto-assign`,
        json("POST", { groupCount, seedByRanking }),
      );
      setSuccess("자동 조편성이 성공적으로 완료되었습니다.");
      queryClient.invalidateQueries({
        queryKey: [`/competitions/${id}/groups`],
      });
    } catch (err) {
      setError((err as Error).message || "자동 조편성에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (bracket)
    return (
      <section className="panel">
        <QueryState
          pending={matches.isPending}
          error={matches.error}
          empty={!matches.data?.length}
          retry={() => matches.refetch()}
        >
          <TournamentBracket matches={matches.data ?? []} />
        </QueryState>
      </section>
    );

  const existingGroups = groups.data ?? [];

  return (
    <>
      <div className="flex justify-between items-center mb-4 flex-wrap gap-3 p-4 bg-stone-50 rounded-lg border border-stone-200">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <label
              htmlFor="group-count-select"
              className="text-sm font-semibold text-stone-700"
            >
              조 개수
            </label>
            <select
              id="group-count-select"
              value={groupCount}
              onChange={(e) => setGroupCount(Number(e.target.value))}
              className="py-1 px-2 text-sm w-24"
              disabled={isSubmitting}
            >
              {[2, 3, 4, 5, 6, 8, 10, 12, 16].map((n) => (
                <option key={n} value={n}>
                  {n}개 조
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-1.5 text-sm font-medium text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={seedByRanking}
              onChange={(e) => setSeedByRanking(e.target.checked)}
              disabled={isSubmitting}
              className="rounded"
            />
            랭킹 기준 시드 배정
          </label>
        </div>

        <button
          type="button"
          className="button primary small flex items-center gap-1.5"
          onClick={() => {
            if (existingGroups.length > 0) {
              setIsConfirmModalOpen(true);
            } else {
              void executeAutoAssign();
            }
          }}
          disabled={isSubmitting}
        >
          <Shuffle size={14} />
          {isSubmitting ? "조편성 중..." : "자동 조편성 실행"}
        </button>
      </div>

      {error && <p className="error mb-4">{error}</p>}
      {success && (
        <p className="success mb-4 text-emerald-700 bg-emerald-50 p-3 rounded">
          {success}
        </p>
      )}

      <QueryState
        pending={groups.isPending}
        error={groups.error}
        empty={!existingGroups.length}
        retry={() => groups.refetch()}
      >
        <div className="tournament-grid">
          {existingGroups.map((g) => {
            const rawGroup = g as unknown as Record<string, unknown>;
            const groupName = g.name || (rawGroup.groupName as string) || "조";
            const groupId = g.groupId || (rawGroup.id as string) || groupName;
            const participants = (g.participants ?? []).map(normalizePlayer);
            return (
              <section className="panel form-panel" key={groupId}>
                <h2>{groupName}</h2>
                {participants.length === 0 ? (
                  <p className="text-stone-400 text-xs py-2">
                    배정된 선수가 없습니다.
                  </p>
                ) : (
                  participants.map((p) => (
                    <Link
                      className="match-row"
                      href={`/players/${p.userId}`}
                      key={p.userId}
                    >
                      {p.name}
                      <small>{p.club || "무소속"}</small>
                    </Link>
                  ))
                )}
              </section>
            );
          })}
        </div>
      </QueryState>

      {isConfirmModalOpen && (
        <Modal
          titleId="confirm-auto-assign-title"
          onClose={() => setIsConfirmModalOpen(false)}
        >
          <div className="p-6">
            <h2
              id="confirm-auto-assign-title"
              className="text-xl font-bold mb-2"
            >
              기존 조편성 덮어쓰기 확인
            </h2>
            <p className="text-sm text-stone-600 mb-6">
              기존에 등록된 조편성({existingGroups.length}개 조)이 존재합니다.
              <br />
              자동 조편성을 실행하면 기존 조편성이 모두 덮어써집니다. 계속
              진행하시겠습니까?
            </p>
            <div className="flex justify-end gap-2 pt-4 border-t border-stone-200">
              <button
                type="button"
                className="button secondary"
                onClick={() => setIsConfirmModalOpen(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="button primary bg-rose-600 hover:bg-rose-700 text-white"
                onClick={() => void executeAutoAssign()}
              >
                덮어쓰고 실행
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
