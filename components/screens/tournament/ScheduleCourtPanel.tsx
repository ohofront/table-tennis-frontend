"use client";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, json } from "@/lib/api";
import type { Match } from "@/lib/types";
import { names } from "@/lib/format";
import { AdminOnly } from "@/components/common/AdminOnly";
import {
  getLiveMatchMeta,
  getTournamentRules,
  updateLiveMatchMeta,
} from "@/lib/tournamentSettings";
import {
  Wand2,
  Save,
  AlertTriangle,
  CheckCircle2,
  Edit3,
} from "lucide-react";

interface Props {
  matches: Match[];
  tournamentKey: string;
  tournamentDate: string;
  isReadOnly?: boolean;
}

interface DraftRow {
  matchId: string;
  time: string; // HH:MM
  courtNumber: number;
  referee: string;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function extractTime(iso?: string): string {
  if (!iso) return "09:00";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "09:00";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function ScheduleCourtPanel({
  matches,
  tournamentKey,
  tournamentDate,
  isReadOnly = false,
}: Props) {
  const queryClient = useQueryClient();
  const rules = useMemo(
    () => getTournamentRules(tournamentKey),
    [tournamentKey],
  );

  const [startTime, setStartTime] = useState("09:00");
  const [avgMinutes, setAvgMinutes] = useState(20);
  const [courtCount, setCourtCount] = useState(rules.courtCount || 8);
  const [minRestMinutes, setMinRestMinutes] = useState(20);
  const [autoReferee, setAutoReferee] = useState(true);

  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCourt, setBulkCourt] = useState(1);
  const [bulkTime, setBulkTime] = useState("09:00");
  const [showBulkBar, setShowBulkBar] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const live = getLiveMatchMeta(tournamentKey);
    setDrafts(
      matches.map((m, idx) => ({
        matchId: String(m.matchId),
        time: extractTime(m.scheduledAt),
        courtNumber: m.courtNumber || (idx % Math.max(1, courtCount)) + 1,
        referee: live[String(m.matchId)]?.referee || `심판 ${String((idx % 4) + 1).padStart(2, "0")}`,
      })),
    );
  }, [matches, tournamentKey, courtCount]);

  // 충돌 검증: 동시간대 동일 탁 / 동일 선수 중복 / 최소 휴식시간 미달
  const conflicts = useMemo(() => {
    const map: Record<string, string[]> = {};
    const matchById = new Map(matches.map((m) => [String(m.matchId), m]));

    for (let i = 0; i < drafts.length; i++) {
      for (let j = i + 1; j < drafts.length; j++) {
        const a = drafts[i];
        const b = drafts[j];
        const minA = toMinutes(a.time);
        const minB = toMinutes(b.time);
        const gap = Math.abs(minA - minB);

        if (a.courtNumber === b.courtNumber && gap < avgMinutes) {
          map[a.matchId] = [
            ...(map[a.matchId] ?? []),
            `${a.courtNumber}탁 시간 중복`,
          ];
          map[b.matchId] = [
            ...(map[b.matchId] ?? []),
            `${b.courtNumber}탁 시간 중복`,
          ];
        }

        const ma = matchById.get(a.matchId);
        const mb = matchById.get(b.matchId);
        if (ma && mb) {
          const playersA = new Set(
            [...(ma.sideA ?? []), ...(ma.sideB ?? [])].map((p) =>
              String(p.userId),
            ),
          );
          const overlap = [...(mb.sideA ?? []), ...(mb.sideB ?? [])].some((p) =>
            playersA.has(String(p.userId)),
          );
          if (overlap) {
            if (gap < avgMinutes) {
              map[a.matchId] = [
                ...(map[a.matchId] ?? []),
                "동일 선수 동시간 배정",
              ];
              map[b.matchId] = [
                ...(map[b.matchId] ?? []),
                "동일 선수 동시간 배정",
              ];
            } else if (gap < avgMinutes + minRestMinutes) {
              map[b.matchId] = [
                ...(map[b.matchId] ?? []),
                `휴식시간 부족(${gap - avgMinutes}분)`,
              ];
            }
          }
        }
      }
    }
    return map;
  }, [drafts, matches, avgMinutes, minRestMinutes]);

  const conflictCount = Object.keys(conflicts).length;

  function handleAutoAssign() {
    const baseMin = toMinutes(startTime);
    const tables = Math.max(1, courtCount);
    const next: DraftRow[] = drafts.map((row, idx) => {
      const slot = Math.floor(idx / tables);
      const court = (idx % tables) + 1;
      return {
        ...row,
        time: fromMinutes(baseMin + slot * avgMinutes),
        courtNumber: court,
        referee: autoReferee
          ? `심판 ${String((idx % tables) + 1).padStart(2, "0")}`
          : row.referee,
      };
    });
    setDrafts(next);
    setMessage("경기 시간과 탁 번호가 순차 자동배정되었습니다. [저장]을 눌러 반영하세요.");
  }

  function handleBulkApply() {
    if (!selectedIds.length) return;
    setDrafts((prev) =>
      prev.map((d) =>
        selectedIds.includes(d.matchId)
          ? { ...d, time: bulkTime, courtNumber: bulkCourt }
          : d,
      ),
    );
    setShowBulkBar(false);
    setMessage(`선택한 ${selectedIds.length}경기의 일정/탁이 일괄 수정되었습니다.`);
  }

  async function handleSaveAll() {
    setError("");
    setMessage("");
    if (conflictCount > 0) {
      setError(
        `탁 중복 또는 선수 중복 충돌이 ${conflictCount}건 있습니다. 충돌을 해소한 뒤 저장해주세요.`,
      );
      return;
    }
    setBusy(true);
    try {
      const baseDate = tournamentDate?.slice(0, 10) || new Date().toISOString().slice(0, 10);
      for (const row of drafts) {
        const m = matches.find((item) => String(item.matchId) === row.matchId);
        if (!m) continue;
        const isoDate = new Date(`${baseDate}T${row.time}:00`).toISOString();
        updateLiveMatchMeta(tournamentKey, row.matchId, {
          referee: row.referee,
        });
        await api(
          `/matches/${m.matchId}`,
          json("PUT", {
            competitionId: Number(m.competitionId),
            matchRound: Number(m.matchRound) || 1,
            courtNumber: row.courtNumber,
            scheduledAt: isoDate,
            location: m.venue || undefined,
            notes: m.notes || undefined,
            participants: [
              ...(m.sideA ?? []).map((p, i) => ({
                userId: Number(p.userId),
                side: "SIDE_A",
                participantOrder: i + 1,
              })),
              ...(m.sideB ?? []).map((p, i) => ({
                userId: Number(p.userId),
                side: "SIDE_B",
                participantOrder: i + 1,
              })),
            ],
          }),
        );
      }
      setMessage("경기 일정과 탁 배정이 저장되었습니다.");
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "일정 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>자동배정 조건</h2>
          <span className="badge">SCR-008</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <div className="field">
            <label htmlFor="sched-start">경기 시작시간 *</label>
            <input
              id="sched-start"
              type="time"
              disabled={isReadOnly}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sched-avg">평균 경기시간(분) *</label>
            <input
              id="sched-avg"
              type="number"
              min={5}
              max={120}
              disabled={isReadOnly}
              value={avgMinutes}
              onChange={(e) => setAvgMinutes(Number(e.target.value) || 20)}
            />
          </div>
          <div className="field">
            <label htmlFor="sched-courts">사용 탁 수 *</label>
            <input
              id="sched-courts"
              type="number"
              min={1}
              max={64}
              disabled={isReadOnly}
              value={courtCount}
              onChange={(e) => setCourtCount(Number(e.target.value) || 1)}
            />
          </div>
          <div className="field">
            <label htmlFor="sched-rest">최소 휴식시간(분)</label>
            <input
              id="sched-rest"
              type="number"
              min={0}
              max={120}
              disabled={isReadOnly}
              value={minRestMinutes}
              onChange={(e) => setMinRestMinutes(Number(e.target.value) || 0)}
            />
          </div>
          <div className="field">
            <label>심판 자동배정</label>
            <label className="flex items-center gap-1.5 pt-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={autoReferee}
                onChange={(e) => setAutoReferee(e.target.checked)}
              />
              가능 인원 순환
            </label>
          </div>
        </div>

        {!isReadOnly && (
          <AdminOnly>
            <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-stone-100 pt-3">
              <button
                type="button"
                className="button secondary small"
                disabled={!selectedIds.length}
                onClick={() => setShowBulkBar((v) => !v)}
              >
                <Edit3 size={14} />
                일괄수정 ({selectedIds.length})
              </button>
              <button
                type="button"
                className="button small"
                disabled={!drafts.length}
                onClick={handleAutoAssign}
              >
                <Wand2 size={14} />
                자동배정
              </button>
            </div>
          </AdminOnly>
        )}

        {showBulkBar && (
          <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="field">
              <label>일괄 변경 시간</label>
              <input
                type="time"
                value={bulkTime}
                onChange={(e) => setBulkTime(e.target.value)}
              />
            </div>
            <div className="field">
              <label>일괄 변경 탁</label>
              <select
                value={bulkCourt}
                onChange={(e) => setBulkCourt(Number(e.target.value))}
              >
                {Array.from({ length: courtCount }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    {c}번 탁
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="button small"
              onClick={handleBulkApply}
            >
              선택 행 적용
            </button>
          </div>
        )}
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

      <section className="panel">
        <div className="panel-heading">
          <h2>배정 결과 ({drafts.length}경기)</h2>
        </div>

        {drafts.length === 0 ? (
          <p className="empty">배정할 경기가 없습니다. 먼저 대진표를 생성하세요.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-10">
                    <input
                      type="checkbox"
                      aria-label="전체 선택"
                      checked={
                        drafts.length > 0 &&
                        selectedIds.length === drafts.length
                      }
                      onChange={() =>
                        setSelectedIds(
                          selectedIds.length === drafts.length
                            ? []
                            : drafts.map((d) => d.matchId),
                        )
                      }
                    />
                  </th>
                  <th>경기번호</th>
                  <th>대진</th>
                  <th>예정시간</th>
                  <th>탁번호</th>
                  <th>심판</th>
                  <th>충돌</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((row) => {
                  const m = matches.find(
                    (item) => String(item.matchId) === row.matchId,
                  );
                  const rowConflicts = conflicts[row.matchId] ?? [];
                  return (
                    <tr
                      key={row.matchId}
                      className={rowConflicts.length ? "bg-rose-50" : ""}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(row.matchId)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(row.matchId)
                                ? prev.filter((x) => x !== row.matchId)
                                : [...prev, row.matchId],
                            )
                          }
                        />
                      </td>
                      <td className="font-mono font-semibold">
                        M-{row.matchId.padStart(2, "0")}
                      </td>
                      <td>
                        {m ? `${names(m.sideA)} vs ${names(m.sideB)}` : "-"}
                      </td>
                      <td>
                        <input
                          type="time"
                          disabled={isReadOnly}
                          value={row.time}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.matchId === row.matchId
                                  ? { ...d, time: e.target.value }
                                  : d,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <select
                          disabled={isReadOnly}
                          value={row.courtNumber}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.matchId === row.matchId
                                  ? {
                                      ...d,
                                      courtNumber: Number(e.target.value),
                                    }
                                  : d,
                              ),
                            )
                          }
                        >
                          {Array.from(
                            { length: Math.max(courtCount, row.courtNumber) },
                            (_, i) => i + 1,
                          ).map((c) => (
                            <option key={c} value={c}>
                              {c}탁
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          disabled={isReadOnly}
                          value={row.referee}
                          className="w-28"
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.matchId === row.matchId
                                  ? { ...d, referee: e.target.value }
                                  : d,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        {rowConflicts.length === 0 ? (
                          <span className="text-emerald-700 text-xs">-</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                            <AlertTriangle size={13} />
                            {rowConflicts[0]}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm">
          {conflictCount === 0 ? (
            <>
              <CheckCircle2 size={18} className="text-emerald-600" />
              <span>
                <strong>검증:</strong> 탁 중복 / 선수 중복 / 휴식시간 —{" "}
                <strong className="text-emerald-700">충돌 없음</strong>
              </span>
            </>
          ) : (
            <>
              <AlertTriangle size={18} className="text-rose-600" />
              <span className="text-rose-700">
                <strong>충돌 {conflictCount}건 발견</strong> — 강조 표시된 행의
                시간/탁을 조정해주세요.
              </span>
            </>
          )}
        </div>

        {!isReadOnly && (
          <AdminOnly>
            <button
              type="button"
              className="button small"
              disabled={busy || !drafts.length || conflictCount > 0}
              onClick={handleSaveAll}
            >
              <Save size={14} />
              {busy ? "저장 중..." : "충돌검사 후 저장"}
            </button>
          </AdminOnly>
        )}
      </section>
    </div>
  );
}
