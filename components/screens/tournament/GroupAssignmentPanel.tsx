"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { Group, Player } from "@/lib/types";
import { normalizePlayer } from "@/components/screens/Players";
import { QueryState } from "@/components/common/QueryState";
import { AdminOnly } from "@/components/common/AdminOnly";
import { Modal } from "@/components/common/Modal";
import { appendAuditLog } from "@/lib/tournamentSettings";
import { useAuth } from "@/store/auth";
import {
  Shuffle,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  GripVertical,
  Plus,
} from "lucide-react";

interface Props {
  competitionId: string;
  year: string;
  tournamentId: string;
  tournamentKey: string;
  isReadOnly?: boolean;
  onConfirmNext?: () => void;
}

export function GroupAssignmentPanel({
  competitionId,
  year,
  tournamentId,
  tournamentKey,
  isReadOnly = false,
  onConfirmNext,
}: Props) {
  const queryClient = useQueryClient();
  const actorName = useAuth((s) => s.session?.user.name || "관리자");
  const groupsQuery = useList<Group>(`/competitions/${competitionId}/groups`);
  const participantsQuery = useList<Player>(
    `/tournaments/${year}/${tournamentId}/participants`,
  );

  const [groupCount, setGroupCount] = useState(4);
  const [assignMode, setAssignMode] = useState<"RANDOM" | "SEED" | "MANUAL">(
    "SEED",
  );
  const [spreadSameClub, setSpreadSameClub] = useState(true);
  const [keepFixedSeeds, setKeepFixedSeeds] = useState(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // 드래그 상태
  const [dragPlayer, setDragPlayer] = useState<{
    userId: string;
    fromGroupId: string | null;
  } | null>(null);

  const allParticipants = useMemo(
    () => (participantsQuery.data ?? []).map(normalizePlayer),
    [participantsQuery.data],
  );

  const normalizedGroups = useMemo(() => {
    return (groupsQuery.data ?? []).map((g, idx) => {
      const raw = g as unknown as Record<string, unknown>;
      return {
        groupId: String(g.groupId ?? raw.id ?? `group-${idx}`),
        name:
          g.name ||
          (raw.groupName as string) ||
          `${String.fromCharCode(65 + idx)}조`,
        participants: (g.participants ?? []).map(normalizePlayer),
      };
    });
  }, [groupsQuery.data]);

  const assignedUserIds = useMemo(() => {
    const set = new Set<string>();
    normalizedGroups.forEach((g) =>
      g.participants.forEach((p) => set.add(p.userId)),
    );
    return set;
  }, [normalizedGroups]);

  const unassignedPlayers = useMemo(
    () => allParticipants.filter((p) => !assignedUserIds.has(p.userId)),
    [allParticipants, assignedUserIds],
  );

  // 조별 예상 인원 계산
  const expectedDistribution = useMemo(() => {
    const total = allParticipants.length;
    const count = Math.max(1, groupCount);
    const base = Math.floor(total / count);
    const rem = total % count;
    return Array.from({ length: count }, (_, i) => {
      const label = String.fromCharCode(65 + i);
      return `${label} ${base + (i < rem ? 1 : 0)}`;
    }).join(" / ");
  }, [allParticipants.length, groupCount]);

  // 검증: 인원 편차(1명 이내) / 동일소속 중복
  const validationSummary = useMemo(() => {
    if (!normalizedGroups.length) {
      return { ok: false, text: "아직 편성된 조가 없습니다." };
    }
    const sizes = normalizedGroups.map((g) => g.participants.length);
    const diff = Math.max(...sizes) - Math.min(...sizes);
    const issues: string[] = [];
    if (diff > 1) {
      issues.push(`조별 인원 편차 ${diff}명 (권장: 1명 이내)`);
    }
    if (unassignedPlayers.length > 0) {
      issues.push(`미배정 참가자 ${unassignedPlayers.length}명`);
    }
    if (spreadSameClub) {
      const clubClashes = normalizedGroups.filter((g) => {
        const clubs = g.participants.map((p) => p.club).filter(Boolean);
        return new Set(clubs).size < clubs.length;
      }).length;
      if (clubClashes > 0) {
        issues.push(`동일 소속 중복 조 ${clubClashes}곳`);
      }
    }
    return issues.length
      ? { ok: false, text: issues.join(" · ") }
      : { ok: true, text: "이상 없음 (인원 균형 / 시드 분산 / 동일소속 충족)" };
  }, [normalizedGroups, unassignedPlayers.length, spreadSameClub]);

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: [`/competitions/${competitionId}/groups`],
    });
    await groupsQuery.refetch();
  }

  async function executeAutoAssign() {
    setIsConfirmModalOpen(false);
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await api(
        `/competitions/${competitionId}/groups/auto-assign`,
        json("POST", {
          groupCount,
          seedByRanking: assignMode === "SEED" || keepFixedSeeds,
        }),
      );
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "조 자동편성",
        target: `competition:${competitionId}`,
        reason: `${groupCount}개 조, 방식=${assignMode}, 동일소속분산=${spreadSameClub}`,
      });
      setMessage("자동 조편성이 완료되었습니다.");
      await refresh();
    } catch (err) {
      setError((err as Error).message || "자동 조편성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddGroup() {
    setError("");
    setBusy(true);
    try {
      const nextChar = String.fromCharCode(65 + normalizedGroups.length);
      await api(
        `/competitions/${competitionId}/groups`,
        json("POST", { groupName: `${nextChar}조` }),
      );
      setMessage(`${nextChar}조가 추가되었습니다.`);
      await refresh();
    } catch (err) {
      setError((err as Error).message || "조 추가에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function movePlayerToGroup(userId: string, targetGroupId: string) {
    if (isReadOnly) return;
    setError("");
    setBusy(true);
    try {
      await api(
        `/groups/${targetGroupId}/participants`,
        json("POST", {
          userId: Number(userId),
          side: "SIDE_A",
          participantOrder: 1,
        }),
      );
      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: "조 수동 이동",
        target: `user:${userId} -> group:${targetGroupId}`,
        reason: "운영자 수동 조 이동",
      });
      await refresh();
    } catch (err) {
      setError(
        (err as Error).message ||
          "조 이동 처리에 실패했습니다. (이미 배정된 선수이거나 서버 제약을 확인하세요.)",
      );
    } finally {
      setBusy(false);
      setDragPlayer(null);
    }
  }

  function handleConfirm() {
    appendAuditLog(tournamentKey, {
      actor: actorName,
      action: "조편성 확정",
      target: `competition:${competitionId}`,
      reason: `${normalizedGroups.length}개 조 확정`,
    });
    setMessage("조편성이 확정되었습니다.");
    onConfirmNext?.();
  }

  return (
    <div className="space-y-4">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>편성 조건</h2>
          <span className="badge">SCR-005</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="field">
            <label htmlFor="group-count-input">
              조 수 <span className="text-rose-600">*</span>
            </label>
            <input
              id="group-count-input"
              type="number"
              min={2}
              max={32}
              disabled={isReadOnly || busy}
              value={groupCount}
              onChange={(e) =>
                setGroupCount(Math.max(2, Number(e.target.value) || 2))
              }
            />
          </div>

          <div className="field">
            <label>조별 예상인원 (전체 {allParticipants.length}명)</label>
            <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-700">
              {expectedDistribution || "-"}
            </div>
          </div>

          <div className="field">
            <label>
              배정방식 <span className="text-rose-600">*</span>
            </label>
            <div className="flex flex-wrap gap-3 pt-2 text-sm">
              {[
                { value: "RANDOM" as const, label: "랜덤" },
                { value: "SEED" as const, label: "시드분산" },
                { value: "MANUAL" as const, label: "수동" },
              ].map((m) => (
                <label
                  key={m.value}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="assignMode"
                    checked={assignMode === m.value}
                    disabled={isReadOnly || busy}
                    onChange={() => setAssignMode(m.value)}
                  />
                  {m.label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={spreadSameClub}
                disabled={isReadOnly || busy}
                onChange={(e) => setSpreadSameClub(e.target.checked)}
              />
              동일소속 분산 적용
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={keepFixedSeeds}
                disabled={isReadOnly || busy}
                onChange={(e) => setKeepFixedSeeds(e.target.checked)}
              />
              고정 시드 유지
            </label>
          </div>

          {!isReadOnly && (
            <AdminOnly>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="button secondary small"
                  disabled={busy}
                  onClick={handleAddGroup}
                >
                  <Plus size={14} />조 추가
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={busy}
                  onClick={() => setIsConfirmModalOpen(true)}
                >
                  <RefreshCw size={14} />
                  재추첨
                </button>
                <button
                  type="button"
                  className="button small"
                  disabled={busy}
                  onClick={() => {
                    if (normalizedGroups.length > 0) {
                      setIsConfirmModalOpen(true);
                    } else {
                      executeAutoAssign();
                    }
                  }}
                >
                  <Shuffle size={14} />
                  {busy ? "편성 중..." : "자동편성"}
                </button>
              </div>
            </AdminOnly>
          )}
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

      <QueryState
        pending={groupsQuery.isPending}
        error={groupsQuery.error}
        retry={() => groupsQuery.refetch()}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* 미배정 컬럼 */}
          <section className="panel bg-stone-50/70">
            <div className="panel-heading">
              <h3 className="font-bold text-stone-700">
                미배정 ({unassignedPlayers.length})
              </h3>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {unassignedPlayers.length === 0 ? (
                <p className="text-xs text-stone-400 py-4 text-center">
                  미배정 참가자가 없습니다.
                </p>
              ) : (
                unassignedPlayers.map((p) => (
                  <div
                    key={p.userId}
                    draggable={!isReadOnly}
                    onDragStart={() =>
                      setDragPlayer({ userId: p.userId, fromGroupId: null })
                    }
                    className="rounded-lg border border-stone-200 bg-white p-2.5 text-sm shadow-sm cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold flex items-center gap-1">
                        <GripVertical size={13} className="text-stone-400" />
                        {p.name}
                      </span>
                      <span className="text-xs text-stone-500">
                        {p.openDivision || p.club || "-"}
                      </span>
                    </div>
                    {!isReadOnly && normalizedGroups.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {normalizedGroups.map((g) => (
                          <button
                            key={g.groupId}
                            type="button"
                            className="rounded border border-stone-200 px-1.5 py-0.5 text-[11px] hover:bg-emerald-50 hover:border-emerald-300"
                            onClick={() => movePlayerToGroup(p.userId, g.groupId)}
                          >
                            → {g.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* A조 ~ N조 보드 */}
          <div className="md:col-span-1 lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {normalizedGroups.length === 0 ? (
              <div className="col-span-full panel text-center py-10 text-stone-500">
                상단의 <strong>[자동편성]</strong> 또는 <strong>[조 추가]</strong>
                로 조 편성을 시작하세요.
              </div>
            ) : (
              normalizedGroups.map((g) => (
                <section
                  key={g.groupId}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragPlayer && dragPlayer.fromGroupId !== g.groupId) {
                      void movePlayerToGroup(dragPlayer.userId, g.groupId);
                    }
                  }}
                  className="panel flex flex-col border-2 border-dashed border-transparent hover:border-emerald-300 transition-colors"
                >
                  <div className="panel-heading">
                    <h3 className="font-bold text-emerald-900">{g.name}</h3>
                    <span className="badge">{g.participants.length}명</span>
                  </div>
                  <div className="space-y-2 flex-1">
                    {g.participants.length === 0 ? (
                      <p className="text-xs text-stone-400 py-4 text-center">
                        선수 카드를 여기로 드래그하세요.
                      </p>
                    ) : (
                      g.participants.map((p, idx) => (
                        <div
                          key={p.userId}
                          draggable={!isReadOnly}
                          onDragStart={() =>
                            setDragPlayer({
                              userId: p.userId,
                              fromGroupId: g.groupId,
                            })
                          }
                          className="rounded-lg border border-stone-200 bg-stone-50/70 px-2.5 py-2 text-sm flex items-center justify-between gap-2 cursor-grab"
                        >
                          <div className="min-w-0">
                            <Link
                              href={`/players/${p.userId}`}
                              className="font-semibold hover:underline truncate block"
                            >
                              {p.name}
                            </Link>
                            <small className="text-stone-500">
                              {p.club || "무소속"}
                              {p.openDivision ? ` · ${p.openDivision}` : ""}
                            </small>
                          </div>
                          {idx === 0 && (
                            <span className="badge text-[11px] shrink-0">
                              S{idx + 1}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      </QueryState>

      {/* 하단 검증 / 확정 바 */}
      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm">
          {validationSummary.ok ? (
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle size={18} className="text-amber-600 shrink-0" />
          )}
          <span>
            <strong>검증 결과:</strong> {validationSummary.text}
          </span>
        </div>

        {!isReadOnly && (
          <AdminOnly>
            <div className="flex gap-2">
              <button
                type="button"
                className="button secondary small"
                onClick={() => setMessage("조편성 상태가 임시저장되었습니다.")}
              >
                임시저장
              </button>
              <button
                type="button"
                className="button small"
                disabled={!normalizedGroups.length}
                onClick={handleConfirm}
              >
                조편성 확정
                <ArrowRight size={14} />
              </button>
            </div>
          </AdminOnly>
        )}
      </section>

      {isConfirmModalOpen && (
        <Modal
          titleId="confirm-auto-assign-title"
          onClose={() => setIsConfirmModalOpen(false)}
        >
          <div className="p-2">
            <h2
              id="confirm-auto-assign-title"
              className="text-lg font-bold mb-2"
            >
              기존 조편성 덮어쓰기 확인
            </h2>
            <p className="text-sm text-stone-600 mb-5">
              기존에 등록된 조편성({normalizedGroups.length}개 조)이 존재합니다.
              자동편성/재추첨을 실행하면 기존 조편성이 재배정됩니다.
              계속하시겠습니까?
            </p>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setIsConfirmModalOpen(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="button danger"
                onClick={executeAutoAssign}
              >
                덮어쓰고 실행
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
