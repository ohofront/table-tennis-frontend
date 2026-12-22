"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Match } from "@/lib/types";
import { names } from "@/lib/format";
import { StatusBadge } from "@/components/common/StatusBadge";
import { downloadCsv, printCurrentView } from "@/lib/export";
import { getLiveMatchMeta } from "@/lib/tournamentSettings";
import {
  ArrowUp,
  ArrowDown,
  Printer,
  Download,
  AlertTriangle,
  GripVertical,
} from "lucide-react";

interface Props {
  matches: Match[];
  tournamentKey: string;
  tournamentName: string;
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

function playerIdsOf(m: Match): string[] {
  return [...(m.sideA ?? []), ...(m.sideB ?? [])].map((p) => String(p.userId));
}

export function MatchOrderPanel({
  matches,
  tournamentKey,
  tournamentName,
  isReadOnly = false,
}: Props) {
  const [roundFilter, setRoundFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [playerKeyword, setPlayerKeyword] = useState("");
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const liveMeta = useMemo(
    () => getLiveMatchMeta(tournamentKey),
    [tournamentKey],
  );

  useEffect(() => {
    setOrderedIds(matches.map((m) => String(m.matchId)));
  }, [matches]);

  const orderedMatches = useMemo(() => {
    const byId = new Map(matches.map((m) => [String(m.matchId), m]));
    const result: Match[] = [];
    orderedIds.forEach((id) => {
      const m = byId.get(id);
      if (m) result.push(m);
    });
    matches.forEach((m) => {
      if (!orderedIds.includes(String(m.matchId))) result.push(m);
    });
    return result;
  }, [matches, orderedIds]);

  const rounds = useMemo(
    () => [...new Set(matches.map((m) => String(m.matchRound || "예선")))],
    [matches],
  );

  const effectiveStatus = (m: Match) =>
    liveMeta[String(m.matchId)]?.statusOverride ?? m.status;

  const filtered = useMemo(() => {
    return orderedMatches.filter((m) => {
      const st = liveMeta[String(m.matchId)]?.statusOverride ?? m.status;
      if (roundFilter && String(m.matchRound) !== roundFilter) return false;
      if (statusFilter && st !== statusFilter) return false;
      if (playerKeyword.trim()) {
        const q = playerKeyword.trim().toLowerCase();
        const text = `${names(m.sideA)} ${names(m.sideB)}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [orderedMatches, roundFilter, statusFilter, playerKeyword, liveMeta]);

  // 연속 경기(동일 선수) 및 탁 충돌 감지
  const warningsByMatchId = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (let i = 1; i < filtered.length; i++) {
      const prev = filtered[i - 1];
      const curr = filtered[i];
      const prevIds = new Set(playerIdsOf(prev));
      const overlap = playerIdsOf(curr).filter((id) => prevIds.has(id));
      if (overlap.length > 0) {
        map[curr.matchId] = [
          ...(map[curr.matchId] ?? []),
          "동일 선수 연속 경기 (휴식시간 확인)",
        ];
      }
      if (
        prev.courtNumber &&
        curr.courtNumber &&
        prev.courtNumber === curr.courtNumber &&
        formatTime(prev.scheduledAt) === formatTime(curr.scheduledAt)
      ) {
        map[curr.matchId] = [
          ...(map[curr.matchId] ?? []),
          `동일 시간대 ${curr.courtNumber}번 탁 충돌`,
        ];
      }
    }
    return map;
  }, [filtered]);

  function canReorder(m: Match) {
    if (isReadOnly) return false;
    const st = effectiveStatus(m);
    return st !== "IN_PROGRESS" && st !== "COMPLETED";
  }

  function swapOrder(idA: string, idB: string) {
    setOrderedIds((prev) => {
      const next = [...prev];
      const i = next.indexOf(idA);
      const j = next.indexOf(idB);
      if (i === -1 || j === -1) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function handleExportCsv() {
    downloadCsv(
      `${tournamentName}_경기순서.csv`,
      ["순서", "경기번호", "구분", "선수1", "선수2", "예정시간", "탁", "상태"],
      filtered.map((m, idx) => [
        idx + 1,
        `M-${String(m.matchId).padStart(2, "0")}`,
        m.matchRound,
        names(m.sideA),
        names(m.sideB),
        formatTime(m.scheduledAt),
        m.courtNumber ?? "-",
        effectiveStatus(m),
      ]),
    );
  }

  return (
    <div className="space-y-4">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>조회 조건</h2>
          <span className="badge">SCR-007</span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <div className="field">
              <label htmlFor="order-round-filter">조 / 라운드</label>
              <select
                id="order-round-filter"
                value={roundFilter}
                onChange={(e) => setRoundFilter(e.target.value)}
              >
                <option value="">전체</option>
                {rounds.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="order-status-filter">상태</label>
              <select
                id="order-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">전체</option>
                <option value="SCHEDULED">대기</option>
                <option value="CALLED">호출</option>
                <option value="IN_PROGRESS">진행</option>
                <option value="COMPLETED">완료</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="order-player-search">선수 검색</label>
              <input
                id="order-player-search"
                placeholder="이름 입력..."
                value={playerKeyword}
                onChange={(e) => setPlayerKeyword(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="button secondary small"
              onClick={printCurrentView}
            >
              <Printer size={14} />
              인쇄
            </button>
            <button
              type="button"
              className="button secondary small"
              onClick={handleExportCsv}
            >
              <Download size={14} />
              엑셀 저장
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <h2>경기순서 ({filtered.length}경기)</h2>
          <span className="text-xs text-stone-500">
            진행·완료된 경기는 순서 변경이 제한됩니다.
          </span>
        </div>

        {filtered.length === 0 ? (
          <p className="empty">조회된 경기가 없습니다.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-24">순서</th>
                  <th>경기번호</th>
                  <th>구분</th>
                  <th>선수 1</th>
                  <th>선수 2</th>
                  <th>예정시간</th>
                  <th>탁</th>
                  <th>상태</th>
                  <th>작업</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m, idx) => {
                  const locked = !canReorder(m);
                  const warnings = warningsByMatchId[m.matchId] ?? [];
                  const st = effectiveStatus(m);
                  return (
                    <tr
                      key={m.matchId}
                      draggable={!locked}
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (
                          dragIndex !== null &&
                          dragIndex !== idx &&
                          canReorder(filtered[dragIndex]) &&
                          canReorder(m)
                        ) {
                          swapOrder(
                            String(filtered[dragIndex].matchId),
                            String(m.matchId),
                          );
                        }
                        setDragIndex(null);
                      }}
                      className={warnings.length ? "bg-amber-50/70" : ""}
                    >
                      <td>
                        <div className="flex items-center gap-1">
                          <GripVertical
                            size={14}
                            className={
                              locked ? "text-stone-300" : "text-stone-500"
                            }
                          />
                          <span className="font-semibold w-5">{idx + 1}</span>
                          {!locked && (
                            <div className="flex gap-0.5">
                              <button
                                type="button"
                                className="rounded border border-stone-200 p-0.5 hover:bg-stone-100"
                                aria-label="위로 이동"
                                disabled={
                                  idx === 0 || !canReorder(filtered[idx - 1])
                                }
                                onClick={() =>
                                  swapOrder(
                                    String(m.matchId),
                                    String(filtered[idx - 1].matchId),
                                  )
                                }
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                className="rounded border border-stone-200 p-0.5 hover:bg-stone-100"
                                aria-label="아래로 이동"
                                disabled={
                                  idx === filtered.length - 1 ||
                                  !canReorder(filtered[idx + 1])
                                }
                                onClick={() =>
                                  swapOrder(
                                    String(m.matchId),
                                    String(filtered[idx + 1].matchId),
                                  )
                                }
                              >
                                <ArrowDown size={12} />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="font-mono font-semibold">
                        M-{String(m.matchId).padStart(2, "0")}
                      </td>
                      <td>{m.matchRound}</td>
                      <td className="font-medium">{names(m.sideA)}</td>
                      <td className="font-medium">{names(m.sideB)}</td>
                      <td>{formatTime(m.scheduledAt)}</td>
                      <td>{m.courtNumber ? `${m.courtNumber}탁` : "-"}</td>
                      <td>
                        <div className="flex flex-col gap-1">
                          <StatusBadge status={st} />
                          {warnings.map((w) => (
                            <span
                              key={w}
                              className="inline-flex items-center gap-1 text-[11px] text-amber-800"
                            >
                              <AlertTriangle size={11} />
                              {w}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="flex gap-2 text-xs">
                          <Link
                            className="text-link font-semibold"
                            href={`/matches/${m.matchId}/sets`}
                          >
                            결과입력
                          </Link>
                          <Link
                            className="text-stone-500 hover:underline"
                            href={`/matches/${m.matchId}`}
                          >
                            상세
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
