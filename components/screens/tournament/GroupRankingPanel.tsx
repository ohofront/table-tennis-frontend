"use client";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApi, useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { Group, GroupRankingRow } from "@/lib/types";
import { QueryState } from "@/components/common/QueryState";
import { AdminOnly } from "@/components/common/AdminOnly";
import { Modal } from "@/components/common/Modal";
import { appendAuditLog, getTournamentRules } from "@/lib/tournamentSettings";
import { useAuth } from "@/store/auth";
import {
  RefreshCw,
  CheckCircle2,
  Lock,
  Unlock,
  ArrowRight,
  AlertCircle,
} from "lucide-react";

interface Props {
  competitionId: string;
  tournamentKey: string;
  isReadOnly?: boolean;
  onAdvanceToBracket?: () => void;
}

function normalizeRankingRows(raw: unknown): {
  rows: GroupRankingRow[];
  finalized: boolean;
  completedMatches?: number;
  totalMatches?: number;
  tieBreakNote?: string;
} {
  if (!raw) return { rows: [], finalized: false };
  const obj = raw as Record<string, unknown>;
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(obj.rankings)
      ? obj.rankings
      : Array.isArray(obj.standings)
        ? obj.standings
        : Array.isArray(obj.content)
          ? obj.content
          : [];

  const rows: GroupRankingRow[] = list.map((item, idx) => {
    const r = item as Record<string, unknown>;
    const wins = Number(r.wins ?? r.winCount ?? 0);
    const losses = Number(r.losses ?? r.lossCount ?? 0);
    const setsWon = Number(r.setsWon ?? r.wonSets ?? 0);
    const setsLost = Number(r.setsLost ?? r.lostSets ?? 0);
    const pointsWon = Number(r.pointsWon ?? r.wonPoints ?? 0);
    const pointsLost = Number(r.pointsLost ?? r.lostPoints ?? 0);
    return {
      rank: Number(r.rank ?? r.groupRank ?? idx + 1),
      userId: String(r.userId ?? r.participantId ?? idx),
      name: String(r.name ?? r.realName ?? r.userName ?? "선수"),
      club: String(r.club ?? r.clubName ?? ""),
      wins,
      losses,
      points: Number(r.points ?? r.matchPoints ?? wins * 2 + losses),
      setsWon,
      setsLost,
      setDiff: Number(r.setDiff ?? setsWon - setsLost),
      pointsWon,
      pointsLost,
      pointDiff: Number(r.pointDiff ?? pointsWon - pointsLost),
      qualified:
        typeof r.qualified === "boolean" ? r.qualified : idx < 4,
      tieBreakReason: r.tieBreakReason ? String(r.tieBreakReason) : undefined,
    };
  });

  return {
    rows,
    finalized: Boolean(obj.finalized ?? obj.isFinalized),
    completedMatches:
      typeof obj.completedMatches === "number"
        ? obj.completedMatches
        : undefined,
    totalMatches:
      typeof obj.totalMatches === "number" ? obj.totalMatches : undefined,
    tieBreakNote: obj.tieBreakNote ? String(obj.tieBreakNote) : undefined,
  };
}

export function GroupRankingPanel({
  competitionId,
  tournamentKey,
  isReadOnly = false,
  onAdvanceToBracket,
}: Props) {
  const queryClient = useQueryClient();
  const actorName = useAuth((s) => s.session?.user.name || "관리자");
  const rules = useMemo(
    () => getTournamentRules(tournamentKey),
    [tournamentKey],
  );

  const groupsQuery = useList<Group>(`/competitions/${competitionId}/groups`);
  const groups = useMemo(
    () =>
      (groupsQuery.data ?? []).map((g, idx) => {
        const raw = g as unknown as Record<string, unknown>;
        return {
          groupId: String(g.groupId ?? raw.id ?? ""),
          name:
            g.name ||
            (raw.groupName as string) ||
            `${String.fromCharCode(65 + idx)}조`,
        };
      }),
    [groupsQuery.data],
  );

  const [selectedGroupId, setSelectedGroupId] = useState("");
  const activeGroupId = selectedGroupId || groups[0]?.groupId || "";
  const activeGroupName =
    groups.find((g) => g.groupId === activeGroupId)?.name || "조";

  const rankingQuery = useApi<unknown>(
    `/groups/${activeGroupId}/ranking`,
    Boolean(activeGroupId),
  );

  const parsed = useMemo(
    () => normalizeRankingRows(rankingQuery.data),
    [rankingQuery.data],
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [showUnfinalizeModal, setShowUnfinalizeModal] = useState(false);
  const [tieBreakNote, setTieBreakNote] = useState("");
  const [unfinalizeReason, setUnfinalizeReason] = useState("");
  const [manualRanks, setManualRanks] = useState<Record<string, number>>({});

  useEffect(() => {
    const initial: Record<string, number> = {};
    parsed.rows.forEach((r) => {
      initial[r.userId] = r.rank;
    });
    setManualRanks(initial);
  }, [parsed.rows]);

  // 동률 대상 감지
  const tiedPairs = useMemo(() => {
    const pairs: { players: string; criteria: string; decision: string }[] = [];
    for (let i = 1; i < parsed.rows.length; i++) {
      const prev = parsed.rows[i - 1];
      const curr = parsed.rows[i];
      if (prev.points === curr.points) {
        pairs.push({
          players: `${prev.name} / ${curr.name}`,
          criteria: rules.tieBreakOrder.slice(0, 2).join(" → "),
          decision: curr.tieBreakReason || `${prev.name} 우선`,
        });
      }
    }
    return pairs;
  }, [parsed.rows, rules.tieBreakOrder]);

  async function refreshRanking() {
    await queryClient.invalidateQueries({
      queryKey: [`/groups/${activeGroupId}/ranking`],
    });
    await rankingQuery.refetch();
  }

  async function handleRecalculate() {
    if (!activeGroupId) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await api(`/groups/${activeGroupId}/ranking/recalculate`, json("POST"));
      setMessage(`${activeGroupName} 순위가 최신 경기 결과로 재계산되었습니다.`);
      await refreshRanking();
    } catch (err) {
      setError((err as Error).message || "순위 재계산에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalize() {
    if (!activeGroupId) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const manualOrder = parsed.rows.map((r) => ({
        userId: Number(r.userId),
        rank: manualRanks[r.userId] ?? r.rank,
      }));
      await api(
        `/groups/${activeGroupId}/finalize`,
        json("POST", {
          manualOrder: manualOrder.filter((m) => Number.isFinite(m.userId)),
          tieBreakNote: tieBreakNote.trim() || undefined,
        }),
      );
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "조별 순위 확정",
        target: `${activeGroupName} (group:${activeGroupId})`,
        reason: tieBreakNote.trim() || "자동 순위 기준 확정",
      });
      setShowFinalizeModal(false);
      setTieBreakNote("");
      setMessage(`${activeGroupName} 순위가 확정되었습니다.`);
      await refreshRanking();
    } catch (err) {
      setError((err as Error).message || "순위 확정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnfinalize() {
    if (!activeGroupId || !unfinalizeReason.trim()) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await api(
        `/groups/${activeGroupId}/unfinalize`,
        json("POST", { reason: unfinalizeReason.trim() }),
      );
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "조별 순위 확정 해제",
        target: `${activeGroupName} (group:${activeGroupId})`,
        reason: unfinalizeReason.trim(),
      });
      setShowUnfinalizeModal(false);
      setUnfinalizeReason("");
      setMessage(`${activeGroupName} 순위 확정이 해제되었습니다.`);
      await refreshRanking();
    } catch (err) {
      setError((err as Error).message || "확정 해제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>조 선택 / 산정 상태</h2>
          <span className="badge">SCR-011</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="field">
            <label htmlFor="rank-group-select">조 선택 *</label>
            <select
              id="rank-group-select"
              value={activeGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
            >
              {groups.length === 0 && <option value="">등록된 조 없음</option>}
              {groups.map((g) => (
                <option key={g.groupId} value={g.groupId}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>완료 경기</label>
            <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold">
              {parsed.completedMatches !== undefined &&
              parsed.totalMatches !== undefined
                ? `${parsed.completedMatches} / ${parsed.totalMatches}`
                : `${parsed.rows.length}명 산정`}
            </div>
          </div>

          <div className="field">
            <label>순위 상태</label>
            <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold">
              {parsed.finalized ? (
                <span className="text-emerald-700">순위 확정 완료 (Lock)</span>
              ) : (
                <span className="text-amber-700">계산 완료 / 미확정</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            {!isReadOnly && (
              <AdminOnly>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={busy || !activeGroupId || parsed.finalized}
                  onClick={handleRecalculate}
                >
                  <RefreshCw size={14} />
                  순위 재계산
                </button>
                {parsed.finalized ? (
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy}
                    onClick={() => setShowUnfinalizeModal(true)}
                  >
                    <Unlock size={14} />
                    확정 해제
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button small"
                    disabled={busy || !activeGroupId || !parsed.rows.length}
                    onClick={() => setShowFinalizeModal(true)}
                  >
                    <Lock size={14} />
                    순위 확정
                  </button>
                )}
              </AdminOnly>
            )}
          </div>
        </div>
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
          <h2>{activeGroupName} 순위</h2>
          {onAdvanceToBracket && (
            <button
              type="button"
              className="button secondary small"
              onClick={onAdvanceToBracket}
            >
              토너먼트 진출 반영 확인
              <ArrowRight size={14} />
            </button>
          )}
        </div>

        <QueryState
          pending={groupsQuery.isPending || rankingQuery.isPending}
          error={groupsQuery.error || rankingQuery.error}
          empty={!parsed.rows.length}
          retry={() => void refreshRanking()}
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>순위</th>
                  <th>선수</th>
                  <th>승</th>
                  <th>패</th>
                  <th>승점</th>
                  <th>세트득실</th>
                  <th>점수득실</th>
                  <th>진출</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map((r) => (
                  <tr key={r.userId}>
                    <td>
                      <span className={`rank rank-${r.rank}`}>{r.rank}</span>
                    </td>
                    <td>
                      <strong>{r.name}</strong>
                      {r.club && (
                        <small className="ml-1.5 text-stone-500">
                          {r.club}
                        </small>
                      )}
                    </td>
                    <td>{r.wins}</td>
                    <td>{r.losses}</td>
                    <td className="font-bold">{r.points}</td>
                    <td
                      className={
                        r.setDiff >= 0
                          ? "text-emerald-700 font-semibold"
                          : "text-rose-600"
                      }
                    >
                      {r.setDiff > 0 ? `+${r.setDiff}` : r.setDiff}
                    </td>
                    <td
                      className={
                        r.pointDiff >= 0
                          ? "text-emerald-700 font-semibold"
                          : "text-rose-600"
                      }
                    >
                      {r.pointDiff > 0 ? `+${r.pointDiff}` : r.pointDiff}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          r.qualified ? "status-IN_PROGRESS" : "status-CANCELLED"
                        }`}
                      >
                        {r.qualified ? "진출" : "탈락"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
      </section>

      {/* 동률 판정 로그 */}
      <section className="panel">
        <div className="panel-heading">
          <h2>동률 판정 로그</h2>
          <span className="text-xs text-stone-500">
            적용 우선순위: {rules.tieBreakOrder.join(" → ")}
          </span>
        </div>
        {tiedPairs.length === 0 && !parsed.tieBreakNote ? (
          <p className="text-sm text-stone-500 py-2">
            동률 판정 내역이 없습니다.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>대상</th>
                  <th>적용 기준</th>
                  <th>판정</th>
                </tr>
              </thead>
              <tbody>
                {tiedPairs.map((pair) => (
                  <tr key={pair.players}>
                    <td className="font-semibold">{pair.players}</td>
                    <td>{pair.criteria}</td>
                    <td className="text-emerald-800 font-medium">
                      {pair.decision}
                    </td>
                  </tr>
                ))}
                {parsed.tieBreakNote && (
                  <tr>
                    <td className="font-semibold">관리자 수동 판정 메모</td>
                    <td>관리자 결정</td>
                    <td>{parsed.tieBreakNote}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showFinalizeModal && (
        <Modal
          titleId="finalize-group-ranking"
          onClose={() => setShowFinalizeModal(false)}
        >
          <div className="p-2 space-y-4">
            <h2 id="finalize-group-ranking" className="text-lg font-bold">
              {activeGroupName} 순위 확정
            </h2>
            <p className="text-sm text-stone-600">
              규칙으로 동률이 해소되지 않은 경우 아래에서 수동 순위와 사유를
              입력한 뒤 확정할 수 있습니다.
            </p>
            <div className="max-h-56 overflow-y-auto space-y-2 border border-stone-200 rounded-lg p-3">
              {parsed.rows.map((r) => (
                <div
                  key={r.userId}
                  className="flex items-center justify-between text-sm"
                >
                  <span>
                    {r.name} (승점 {r.points}, 세트득실 {r.setDiff})
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={parsed.rows.length}
                    className="w-16 text-center"
                    value={manualRanks[r.userId] ?? r.rank}
                    onChange={(e) =>
                      setManualRanks((prev) => ({
                        ...prev,
                        [r.userId]: Number(e.target.value) || r.rank,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="field">
              <label htmlFor="tie-break-note">
                동률 수동 결정 사유 (동률 수동 변경 시 필수)
              </label>
              <input
                id="tie-break-note"
                placeholder="예: 3자 동률 추첨 결과 반영"
                value={tieBreakNote}
                onChange={(e) => setTieBreakNote(e.target.value)}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setShowFinalizeModal(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={handleFinalize}
              >
                순위 확정
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showUnfinalizeModal && (
        <Modal
          titleId="unfinalize-group-ranking"
          onClose={() => setShowUnfinalizeModal(false)}
        >
          <div className="p-2 space-y-4">
            <h2
              id="unfinalize-group-ranking"
              className="text-lg font-bold flex items-center gap-2"
            >
              <AlertCircle size={18} className="text-amber-600" />
              순위 확정 해제
            </h2>
            <p className="text-sm text-stone-600">
              확정 해제 시 감사로그에 변경 사유가 기록됩니다.
            </p>
            <div className="field">
              <label htmlFor="unfinalize-reason">해제 사유 (필수)</label>
              <input
                id="unfinalize-reason"
                placeholder="예: 경기 점수 오기입 정정"
                value={unfinalizeReason}
                onChange={(e) => setUnfinalizeReason(e.target.value)}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setShowUnfinalizeModal(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="button danger"
                disabled={busy || !unfinalizeReason.trim()}
                onClick={handleUnfinalize}
              >
                확정 해제
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
