"use client";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { FinalReport, FinalReportEntry, Match } from "@/lib/types";
import { QueryState } from "@/components/common/QueryState";
import { AdminOnly } from "@/components/common/AdminOnly";
import { Modal } from "@/components/common/Modal";
import { downloadCsv, printCurrentView } from "@/lib/export";
import {
  appendAuditLog,
  getAuditActionLabel,
  getAuditLogs,
  getAuditTargetLabel,
} from "@/lib/tournamentSettings";
import { useAuth } from "@/store/auth";
import {
  Trophy,
  Lock,
  Unlock,
  Printer,
  Download,
  FileText,
  CheckCircle2,
} from "lucide-react";

interface Props {
  year: string;
  tournamentId: string;
  tournamentName: string;
  tournamentKey: string;
  matches: Match[];
  isCompletedTournament?: boolean;
}

function buildFallbackReport(matches: Match[]): FinalReport {
  const completed = matches.filter((m) => m.status === "COMPLETED");
  const cancelled = matches.filter((m) => m.status === "CANCELLED");

  const statsMap = new Map<
    string,
    {
      userId: string;
      name: string;
      club: string;
      wins: number;
      losses: number;
      setsWon: number;
      setsLost: number;
    }
  >();

  completed.forEach((m) => {
    const addSide = (
      side: Match["sideA"],
      won: boolean,
      sw: number,
      sl: number,
    ) => {
      (side ?? []).forEach((p) => {
        const key = String(p.userId);
        const cur = statsMap.get(key) ?? {
          userId: key,
          name: p.name,
          club: p.club || "무소속",
          wins: 0,
          losses: 0,
          setsWon: 0,
          setsLost: 0,
        };
        if (won) cur.wins += 1;
        else cur.losses += 1;
        cur.setsWon += sw;
        cur.setsLost += sl;
        statsMap.set(key, cur);
      });
    };
    const aWon = m.winnerSide === "A" || m.sideAWins > m.sideBWins;
    addSide(m.sideA, aWon, m.sideAWins, m.sideBWins);
    addSide(m.sideB, !aWon, m.sideBWins, m.sideAWins);
  });

  const standings: FinalReportEntry[] = [...statsMap.values()]
    .sort((a, b) => b.wins - a.wins || b.setsWon - b.setsLost - (a.setsWon - a.setsLost))
    .map((s, idx) => ({
      rank: idx === 3 ? 3 : idx + 1,
      userId: s.userId,
      name: s.name,
      club: s.club,
      resultLabel:
        idx === 0
          ? "우승"
          : idx === 1
            ? "준우승"
            : idx <= 3
              ? "4강"
              : `${idx + 1}위`,
      wins: s.wins,
      losses: s.losses,
      setsWon: s.setsWon,
      setsLost: s.setsLost,
      setDiff: s.setsWon - s.setsLost,
    }));

  const durations = completed
    .map((m) => m.durationSeconds)
    .filter((d): d is number => typeof d === "number" && d > 0);
  const avgSec = durations.length
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
    : undefined;

  const mostWinsPlayer = standings[0]
    ? { name: standings[0].name, wins: standings[0].wins }
    : null;
  const mostSetsSorted = [...standings].sort(
    (a, b) => (b.setsWon ?? 0) - (a.setsWon ?? 0),
  );
  const mostSetsPlayer = mostSetsSorted[0]
    ? { name: mostSetsSorted[0].name, sets: mostSetsSorted[0].setsWon ?? 0 }
    : null;

  return {
    finalized: false,
    champion: standings[0] ?? null,
    runnerUp: standings[1] ?? null,
    thirdPlace: standings.slice(2, 4),
    totalMatches: matches.length,
    completedMatches: completed.length,
    cancelledMatches: cancelled.length,
    averageDurationSeconds: avgSec,
    mostWins: mostWinsPlayer,
    mostSets: mostSetsPlayer,
    standings,
  };
}

function normalizeFinalReport(raw: unknown, matches: Match[]): FinalReport {
  const fallback = buildFallbackReport(matches);
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;
  const rawStandings = Array.isArray(obj.standings)
    ? obj.standings
    : Array.isArray(obj.rankings)
      ? obj.rankings
      : null;

  if (!rawStandings) {
    return {
      ...fallback,
      finalized: Boolean(obj.finalized ?? obj.isFinalized ?? fallback.finalized),
    };
  }

  const standings: FinalReportEntry[] = rawStandings.map((item, idx) => {
    const r = item as Record<string, unknown>;
    const wins = Number(r.wins ?? 0);
    const losses = Number(r.losses ?? 0);
    const setsWon = Number(r.setsWon ?? 0);
    const setsLost = Number(r.setsLost ?? 0);
    return {
      rank: Number(r.rank ?? idx + 1),
      userId: r.userId ? String(r.userId) : undefined,
      name: String(r.name ?? r.realName ?? r.playerName ?? "선수"),
      club: String(r.club ?? r.clubName ?? "무소속"),
      resultLabel: String(
        r.resultLabel ??
          (idx === 0 ? "우승" : idx === 1 ? "준우승" : idx <= 3 ? "4강" : `${idx + 1}위`),
      ),
      wins,
      losses,
      setsWon,
      setsLost,
      setDiff: Number(r.setDiff ?? setsWon - setsLost),
    };
  });

  return {
    finalized: Boolean(obj.finalized ?? obj.isFinalized),
    champion: (obj.champion as FinalReportEntry) ?? standings[0] ?? null,
    runnerUp: (obj.runnerUp as FinalReportEntry) ?? standings[1] ?? null,
    thirdPlace: Array.isArray(obj.thirdPlace)
      ? (obj.thirdPlace as FinalReportEntry[])
      : standings.slice(2, 4),
    totalMatches: Number(obj.totalMatches ?? fallback.totalMatches),
    completedMatches: Number(obj.completedMatches ?? fallback.completedMatches),
    cancelledMatches: Number(obj.cancelledMatches ?? fallback.cancelledMatches),
    averageDurationSeconds:
      typeof obj.averageDurationSeconds === "number"
        ? obj.averageDurationSeconds
        : fallback.averageDurationSeconds,
    mostWins: fallback.mostWins,
    mostSets: fallback.mostSets,
    standings,
  };
}

export function FinalReportPanel({
  year,
  tournamentId,
  tournamentName,
  tournamentKey,
  matches,
  isCompletedTournament = false,
}: Props) {
  const queryClient = useQueryClient();
  const actorName = useAuth((s) => s.session?.user.name || "관리자");
  const reportQuery = useApi<unknown>(
    `/tournaments/${year}/${tournamentId}/final-report`,
  );

  const report = useMemo(
    () => normalizeFinalReport(reportQuery.data, matches),
    [reportQuery.data, matches],
  );
  const isLocked = report.finalized || isCompletedTournament;

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showUnfinalize, setShowUnfinalize] = useState(false);
  const [unfinalizeReason, setUnfinalizeReason] = useState("");
  const auditLogs = getAuditLogs(tournamentKey);

  async function handleFinalizeTournament() {
    if (
      !window.confirm(
        "최종 결과를 확정하면 결과가 잠금(Lock) 처리됩니다. 계속하시겠습니까?",
      )
    )
      return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await api(`/tournaments/${year}/${tournamentId}/finalize`, json("POST"));
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "최종 결과 확정 (Lock)",
        target: `${tournamentName}`,
        reason: "대회 최종 결과 확정",
      });
      setMessage("대회 최종 결과가 확정(Lock)되었습니다.");
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "결과 확정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnfinalizeTournament() {
    if (!unfinalizeReason.trim()) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await api(
        `/tournaments/${year}/${tournamentId}/unfinalize`,
        json("POST", { reason: unfinalizeReason.trim() }),
      );
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "최종 결과 확정 해제",
        target: `${tournamentName}`,
        reason: unfinalizeReason.trim(),
      });
      setShowUnfinalize(false);
      setUnfinalizeReason("");
      setMessage("최종 결과 잠금이 해제되었습니다.");
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "확정 해제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function handleExportExcel() {
    downloadCsv(
      `${tournamentName}_최종결과.csv`,
      ["순위", "선수", "소속", "최종 성적", "승", "패", "세트득실"],
      report.standings.map((s) => [
        s.rank,
        s.name,
        s.club || "무소속",
        s.resultLabel || `${s.rank}위`,
        s.wins,
        s.losses,
        s.setDiff > 0 ? `+${s.setDiff}` : s.setDiff,
      ]),
    );
  }

  const avgMinLabel = report.averageDurationSeconds
    ? `${Math.floor(report.averageDurationSeconds / 60)}분 ${report.averageDurationSeconds % 60}초`
    : "-";

  return (
    <div className="space-y-5">
      {/* 입상 결과 */}
      <section className="panel">
        <div className="panel-heading">
          <h2 className="flex items-center gap-2">
            <Trophy size={18} className="text-amber-500" />
            입상 결과
          </h2>
          <span className="badge">SCR-014</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "우승", entry: report.champion, accent: "border-amber-300 bg-amber-50" },
            { label: "준우승", entry: report.runnerUp, accent: "border-stone-300 bg-stone-50" },
            { label: "공동 3위", entry: report.thirdPlace?.[0] ?? null, accent: "border-orange-200 bg-orange-50/50" },
            { label: "공동 3위", entry: report.thirdPlace?.[1] ?? null, accent: "border-orange-200 bg-orange-50/50" },
          ].map((slot, idx) => (
            <div
              key={`${slot.label}-${idx}`}
              className={`rounded-xl border p-4 text-center ${slot.accent}`}
            >
              <p className="text-xs font-semibold text-stone-500 mb-1">
                {slot.label}
              </p>
              <strong className="text-base">
                {slot.entry
                  ? `${slot.entry.name} / ${slot.entry.club || "무소속"}`
                  : "미확정"}
              </strong>
            </div>
          ))}
        </div>
      </section>

      {/* 대회 통계 */}
      <section className="panel">
        <div className="panel-heading">
          <h2>대회 통계</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            { label: "생성 경기", value: `${report.totalMatches}` },
            { label: "완료", value: `${report.completedMatches}` },
            { label: "취소", value: `${report.cancelledMatches}` },
            { label: "평균 경기시간", value: avgMinLabel },
            {
              label: "최다 승리",
              value: report.mostWins
                ? `${report.mostWins.name} ${report.mostWins.wins}승`
                : "-",
            },
            {
              label: "최다 세트",
              value: report.mostSets
                ? `${report.mostSets.name} ${report.mostSets.sets}세트`
                : "-",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-center"
            >
              <p className="text-xs text-stone-500">{stat.label}</p>
              <strong className="text-sm md:text-base">{stat.value}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* 최종 순위표 */}
      <section className="panel">
        <div className="panel-heading">
          <h2>최종 순위표</h2>
        </div>
        <QueryState
          pending={reportQuery.isPending && !matches.length}
          error={matches.length ? null : reportQuery.error}
          empty={!report.standings.length}
          retry={() => reportQuery.refetch()}
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>순위</th>
                  <th>선수</th>
                  <th>소속</th>
                  <th>최종 성적</th>
                  <th>승-패</th>
                  <th>세트득실</th>
                </tr>
              </thead>
              <tbody>
                {report.standings.map((s, idx) => (
                  <tr key={`${s.userId ?? s.name}-${idx}`}>
                    <td>
                      <span className={`rank rank-${s.rank}`}>{s.rank}</span>
                    </td>
                    <td className="font-semibold">{s.name}</td>
                    <td>{s.club || "무소속"}</td>
                    <td>
                      <span className="badge">{s.resultLabel || `${s.rank}위`}</span>
                    </td>
                    <td>
                      {s.wins}-{s.losses}
                    </td>
                    <td
                      className={
                        s.setDiff >= 0
                          ? "text-emerald-700 font-semibold"
                          : "text-rose-600"
                      }
                    >
                      {s.setDiff > 0 ? `+${s.setDiff}` : s.setDiff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
      </section>

      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-center gap-2"
        >
          <CheckCircle2 size={16} />
          {message}
        </p>
      )}

      {/* 종료 / 출력 바 */}
      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm">
          <span className="text-stone-500">상태:</span>{" "}
          {isLocked ? (
            <strong className="text-emerald-700">결과 확정 (Lock)</strong>
          ) : (
            <strong className="text-amber-700">결과 미확정</strong>
          )}
          <p className="text-xs text-stone-500 mt-0.5">
            최종 확정 후 결과는 잠금 처리되며 조회/출력은 계속 허용됩니다.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <AdminOnly>
            {isLocked ? (
              <button
                type="button"
                className="button secondary small"
                disabled={busy}
                onClick={() => setShowUnfinalize(true)}
              >
                <Unlock size={14} />
                잠금 해제
              </button>
            ) : (
              <button
                type="button"
                className="button small"
                disabled={busy}
                onClick={handleFinalizeTournament}
              >
                <Lock size={14} />
                결과 확정
              </button>
            )}
          </AdminOnly>
          <button
            type="button"
            className="button secondary small"
            onClick={printCurrentView}
          >
            <Printer size={14} />
            대진표 출력
          </button>
          <button
            type="button"
            className="button secondary small"
            onClick={printCurrentView}
          >
            <FileText size={14} />
            최종결과 PDF
          </button>
          <button
            type="button"
            className="button secondary small"
            onClick={handleExportExcel}
          >
            <Download size={14} />
            엑셀 저장
          </button>
        </div>
      </section>

      {/* 최근 감사로그 */}
      {auditLogs.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <h2>운영 변경 이력 (감사로그)</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>시각</th>
                  <th>작업자</th>
                  <th>작업</th>
                  <th>대상</th>
                  <th>사유</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 10).map((log) => (
                  <tr key={log.id}>
                    <td className="text-xs text-stone-500">
                      {new Date(log.timestamp).toLocaleString("ko-KR")}
                    </td>
                    <td>{log.actor}</td>
                    <td className="font-semibold">
                      {getAuditActionLabel(log.action)}
                    </td>
                    <td title={log.target || undefined}>
                      {getAuditTargetLabel(log.target, log.targetLabel)}
                    </td>
                    <td>{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showUnfinalize && (
        <Modal
          titleId="unfinalize-tournament-title"
          onClose={() => setShowUnfinalize(false)}
        >
          <div className="p-2 space-y-4">
            <h2 id="unfinalize-tournament-title" className="text-lg font-bold">
              최종 결과 잠금 해제
            </h2>
            <p className="text-sm text-stone-600">
              최종 확정 이후 결과 변경은 관리자 권한과 변경 사유를 요구하며
              감사로그에 기록됩니다.
            </p>
            <div className="field">
              <label htmlFor="tournament-unfinalize-reason">
                변경 사유 (필수)
              </label>
              <input
                id="tournament-unfinalize-reason"
                placeholder="예: 결승전 세트 점수 정정"
                value={unfinalizeReason}
                onChange={(e) => setUnfinalizeReason(e.target.value)}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setShowUnfinalize(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="button danger"
                disabled={busy || !unfinalizeReason.trim()}
                onClick={handleUnfinalizeTournament}
              >
                잠금 해제
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
