"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { api, json } from "@/lib/api";
import type { Match, Status } from "@/lib/types";
import { names } from "@/lib/format";
import { AdminOnly } from "@/components/common/AdminOnly";
import {
  appendAuditLog,
  getLiveMatchMeta,
  getTournamentRules,
  updateLiveMatchMeta,
  type LiveMatchMeta,
} from "@/lib/tournamentSettings";
import { useAuth } from "@/store/auth";
import {
  RefreshCw,
  Bell,
  Play,
  CheckCircle2,
  ClipboardEdit,
  Eye,
} from "lucide-react";

interface Props {
  matches: Match[];
  tournamentKey: string;
  onRefresh: () => void;
  isReadOnly?: boolean;
}

function formatTime(iso?: string) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

const STATUS_STYLE: Record<
  string,
  { headerBg: string; label: string; badge: string }
> = {
  IN_PROGRESS: {
    headerBg: "bg-emerald-100 text-emerald-950 border-emerald-200",
    label: "진행",
    badge: "bg-emerald-600 text-white",
  },
  CALLED: {
    headerBg: "bg-amber-100 text-amber-950 border-amber-200",
    label: "호출",
    badge: "bg-amber-600 text-white",
  },
  SCHEDULED: {
    headerBg: "bg-stone-100 text-stone-800 border-stone-200",
    label: "대기",
    badge: "bg-stone-500 text-white",
  },
  COMPLETED: {
    headerBg: "bg-sky-100 text-sky-950 border-sky-200",
    label: "완료",
    badge: "bg-sky-600 text-white",
  },
};

export function LiveCourtBoard({
  matches,
  tournamentKey,
  onRefresh,
  isReadOnly = false,
}: Props) {
  const queryClient = useQueryClient();
  const actorName = useAuth((s) => s.session?.user.name || "운영자");
  const rules = useMemo(
    () => getTournamentRules(tournamentKey),
    [tournamentKey],
  );

  const [courtFilter, setCourtFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [liveMeta, setLiveMeta] = useState<Record<string, LiveMatchMeta>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLiveMeta(getLiveMatchMeta(tournamentKey));
  }, [tournamentKey]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      onRefresh();
    }, 10000);
    return () => clearInterval(timer);
  }, [autoRefresh, onRefresh]);

  const courtNumbers = useMemo(() => {
    const maxAssigned = matches.reduce(
      (max, m) => Math.max(max, m.courtNumber ?? 0),
      0,
    );
    const total = Math.max(rules.courtCount || 4, maxAssigned, 4);
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [matches, rules.courtCount]);

  function getStatus(m: Match): Status {
    if (m.status === "COMPLETED" || m.status === "WALKOVER") return "COMPLETED";
    return liveMeta[String(m.matchId)]?.statusOverride ?? m.status;
  }

  // 탁별 현재 경기 + 다음 경기 매핑
  const courtCards = useMemo(() => {
    const resolveStatus = (m: Match): Status => {
      if (m.status === "COMPLETED" || m.status === "WALKOVER") return "COMPLETED";
      return liveMeta[String(m.matchId)]?.statusOverride ?? m.status;
    };
    return courtNumbers
      .filter((c) => !courtFilter || String(c) === courtFilter)
      .map((courtNo) => {
        const assigned = matches
          .filter((m, idx) => (m.courtNumber ?? (idx % courtNumbers.length) + 1) === courtNo)
          .sort((a, b) =>
            (a.scheduledAt || "").localeCompare(b.scheduledAt || ""),
          );
        // 우선순위: 진행 > 호출 > 대기 > 최근 완료
        const current =
          assigned.find((m) => resolveStatus(m) === "IN_PROGRESS") ??
          assigned.find((m) => resolveStatus(m) === "CALLED") ??
          assigned.find((m) => resolveStatus(m) === "SCHEDULED") ??
          assigned[assigned.length - 1] ??
          null;

        const nextMatch =
          current
            ? assigned.find(
                (m) =>
                  m.matchId !== current.matchId &&
                  resolveStatus(m) === "SCHEDULED",
              ) ?? null
            : null;

        return { courtNo, current, nextMatch };
      })
      .filter((card) => {
        if (!statusFilter) return true;
        if (!card.current) return false;
        return resolveStatus(card.current) === statusFilter;
      });
  }, [courtNumbers, courtFilter, statusFilter, matches, liveMeta]);

  function handleCallPlayers(m: Match, isRecall = false) {
    const now = formatTime(new Date().toISOString());
    const next = updateLiveMatchMeta(tournamentKey, String(m.matchId), {
      calledAt: now,
      statusOverride: "CALLED",
    });
    setLiveMeta({ ...next });
    appendAuditLog(tournamentKey, {
      actor: actorName,
      action: isRecall ? "선수 재호출" : "선수 호출",
      target: `M-${m.matchId} (${names(m.sideA)} vs ${names(m.sideB)})`,
      reason: `${now} 호출`,
    });
    setNotice(
      `[M-${m.matchId}] ${names(m.sideA)} vs ${names(m.sideB)} 선수를 ${isRecall ? "재" : ""}호출했습니다 (${now}).`,
    );
  }

  function handleStartMatch(m: Match) {
    const now = formatTime(new Date().toISOString());
    const next = updateLiveMatchMeta(tournamentKey, String(m.matchId), {
      startedAt: now,
      statusOverride: "IN_PROGRESS",
    });
    setLiveMeta({ ...next });
    appendAuditLog(tournamentKey, {
      actor: actorName,
      action: "경기 시작",
      target: `M-${m.matchId}`,
      reason: `${now} 시작`,
    });
    setNotice(`[M-${m.matchId}] 경기가 시작되었습니다.`);
  }

  async function handleFinishMatch(m: Match) {
    setError("");
    setNotice("");
    const targetWins = Math.floor((m.bestOf || 5) / 2) + 1;
    if (m.sideAWins < targetWins && m.sideBWins < targetWins) {
      setError(
        `[M-${m.matchId}] 완료 전 세트 점수 및 승자가 확정되어야 합니다. [결과입력] 화면에서 점수를 입력해주세요.`,
      );
      return;
    }
    setBusyId(String(m.matchId));
    try {
      await api(`/matches/${m.matchId}/finalize`, json("POST"));
      const next = updateLiveMatchMeta(tournamentKey, String(m.matchId), {
        statusOverride: "COMPLETED",
      });
      setLiveMeta({ ...next });
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "경기 종료 확정",
        target: `M-${m.matchId}`,
        reason: `스코어 ${m.sideAWins}:${m.sideBWins}`,
      });
      setNotice(`[M-${m.matchId}] 경기가 완료 처리되었습니다.`);
      await queryClient.invalidateQueries();
      onRefresh();
    } catch (err) {
      setError((err as Error).message || "경기 종료 처리에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>현황 필터</h2>
          <span className="badge">SCR-009</span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <div className="field">
              <label htmlFor="live-court-filter">탁번호</label>
              <select
                id="live-court-filter"
                value={courtFilter}
                onChange={(e) => setCourtFilter(e.target.value)}
              >
                <option value="">전체 탁</option>
                {courtNumbers.map((c) => (
                  <option key={c} value={String(c)}>
                    {c}번 탁
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="live-status-filter">상태</label>
              <select
                id="live-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">전체 상태</option>
                <option value="SCHEDULED">대기</option>
                <option value="CALLED">호출</option>
                <option value="IN_PROGRESS">진행</option>
                <option value="COMPLETED">완료</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
              자동 새로고침 (10초)
            </label>
            <button
              type="button"
              className="button secondary small"
              onClick={onRefresh}
            >
              <RefreshCw size={14} />
              새로고침
            </button>
          </div>
        </div>
      </section>

      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-center gap-2"
        >
          <CheckCircle2 size={16} />
          {notice}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {courtCards.map(({ courtNo, current, nextMatch }) => {
          const st = current ? getStatus(current) : "SCHEDULED";
          const style = STATUS_STYLE[st] ?? STATUS_STYLE.SCHEDULED;
          const meta = current ? liveMeta[String(current.matchId)] : undefined;

          return (
            <section
              key={courtNo}
              className="rounded-xl border border-stone-200 bg-white shadow-sm overflow-hidden flex flex-col"
            >
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between font-bold text-sm ${style.headerBg}`}
              >
                <span>
                  탁 {courtNo} · {current ? style.label : "배정 없음"}
                </span>
                {current && (
                  <span className="font-mono text-xs opacity-80">
                    M-{String(current.matchId).padStart(2, "0")}
                  </span>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                {!current ? (
                  <p className="text-xs text-stone-400 text-center py-6">
                    배정된 경기가 없습니다.
                  </p>
                ) : (
                  <>
                    <div className="text-center space-y-1">
                      <p className="text-xs text-stone-500">
                        {current.matchRound}
                      </p>
                      <p className="font-bold text-base">
                        {names(current.sideA)}{" "}
                        <span className="text-stone-400 font-normal">vs</span>{" "}
                        {names(current.sideB)}
                      </p>
                      {st === "IN_PROGRESS" && (
                        <p className="text-sm font-semibold text-emerald-700">
                          세트 {current.sideAWins} : {current.sideBWins}
                        </p>
                      )}
                      {st === "CALLED" && (
                        <p className="text-xs text-amber-800">
                          예정 {formatTime(current.scheduledAt)} / 호출{" "}
                          {meta?.calledAt || "-"}
                        </p>
                      )}
                      {st === "SCHEDULED" && (
                        <p className="text-xs text-stone-500">
                          예정 {formatTime(current.scheduledAt)}
                        </p>
                      )}
                      {st === "COMPLETED" && (
                        <p className="text-sm font-bold text-sky-800">
                          최종 {current.sideAWins} : {current.sideBWins}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      {!isReadOnly && (
                        <AdminOnly>
                          {st === "SCHEDULED" && (
                            <button
                              type="button"
                              className="button small"
                              onClick={() => handleCallPlayers(current, false)}
                            >
                              <Bell size={13} />
                              선수호출
                            </button>
                          )}
                          {st === "CALLED" && (
                            <>
                              <button
                                type="button"
                                className="button secondary small"
                                onClick={() => handleCallPlayers(current, true)}
                              >
                                재호출
                              </button>
                              <button
                                type="button"
                                className="button small"
                                onClick={() => handleStartMatch(current)}
                              >
                                <Play size={13} />
                                경기시작
                              </button>
                            </>
                          )}
                          {st === "IN_PROGRESS" && (
                            <>
                              <Link
                                className="button secondary small"
                                href={`/matches/${current.matchId}/sets`}
                              >
                                <ClipboardEdit size={13} />
                                결과입력
                              </Link>
                              <button
                                type="button"
                                className="button small"
                                disabled={busyId === String(current.matchId)}
                                onClick={() => void handleFinishMatch(current)}
                              >
                                경기종료
                              </button>
                            </>
                          )}
                        </AdminOnly>
                      )}
                      {st === "COMPLETED" && (
                        <Link
                          className="button secondary small"
                          href={`/matches/${current.matchId}`}
                        >
                          <Eye size={13} />
                          결과상세
                        </Link>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="border-t border-stone-100 bg-stone-50 px-4 py-2 text-xs text-stone-500 text-center">
                {nextMatch
                  ? `다음 경기: M-${String(nextMatch.matchId).padStart(2, "0")} (${names(nextMatch.sideA)} vs ${names(nextMatch.sideB)})`
                  : "다음 대기 경기 없음"}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
