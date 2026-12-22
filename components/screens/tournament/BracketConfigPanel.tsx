"use client";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { CompetitionType, Group, Match, Player } from "@/lib/types";
import { normalizePlayer } from "@/components/screens/Players";
import { AdminOnly } from "@/components/common/AdminOnly";
import { Modal } from "@/components/common/Modal";
import { appendAuditLog } from "@/lib/tournamentSettings";
import { useAuth } from "@/store/auth";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  GitBranch,
  RefreshCw,
} from "lucide-react";

interface Props {
  competitionId: string;
  year: string;
  tournamentId: string;
  tournamentKey: string;
  existingMatches: Match[];
  isReadOnly?: boolean;
  onGenerated?: () => void;
}

function nextPowerOfTwo(n: number) {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

export function BracketConfigPanel({
  competitionId,
  year,
  tournamentId,
  tournamentKey,
  existingMatches,
  isReadOnly = false,
  onGenerated,
}: Props) {
  const queryClient = useQueryClient();
  const actorName = useAuth((s) => s.session?.user.name || "관리자");
  const groupsQuery = useList<Group>(`/competitions/${competitionId}/groups`);
  const participantsQuery = useList<Player>(
    `/tournaments/${year}/${tournamentId}/participants`,
  );

  const [bracketType, setBracketType] =
    useState<CompetitionType>("GROUP_STAGE");
  const [leagueOrder, setLeagueOrder] = useState("ROUND_ROBIN_AUTO");
  const [knockoutSize, setKnockoutSize] = useState(16);
  const [qualifyPerGroup, setQualifyPerGroup] = useState(4);
  const [seedPlacement, setSeedPlacement] = useState("SPREAD_GROUP_WINNERS");
  const [byePolicy, setByePolicy] = useState("AUTO");
  const [showPreview, setShowPreview] = useState(true);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenReason, setRegenReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const participants = useMemo(
    () => (participantsQuery.data ?? []).map(normalizePlayer),
    [participantsQuery.data],
  );
  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
  const hasCompleted = existingMatches.some((m) => m.status === "COMPLETED");

  // 핵심 업무 규칙: 풀리그 경기수 = n(n-1)/2, 토너먼트 슬롯 = 2의 거듭제곱 & BYE 자동 산정
  const previewStats = useMemo(() => {
    const totalPlayers = participants.length || 0;
    const groupCount = groups.length || 4;
    const avgPerGroup =
      groups.length > 0
        ? Math.round(
            groups.reduce((acc, g) => acc + (g.participants?.length ?? 0), 0) /
              groups.length,
          )
        : Math.ceil(totalPlayers / groupCount);

    let leagueMatches = 0;
    if (bracketType === "ROUND_ROBIN") {
      leagueMatches = Math.floor((totalPlayers * (totalPlayers - 1)) / 2);
    } else if (bracketType === "GROUP_STAGE") {
      if (groups.length > 0) {
        leagueMatches = groups.reduce((sum, g) => {
          const n = g.participants?.length ?? 0;
          return sum + Math.floor((n * (n - 1)) / 2);
        }, 0);
      } else {
        leagueMatches =
          groupCount * Math.floor((avgPerGroup * (avgPerGroup - 1)) / 2);
      }
    }

    const qualifiers =
      bracketType === "ROUND_ROBIN"
        ? 0
        : bracketType === "SINGLE_ELIMINATION"
          ? totalPlayers
          : Math.min(groupCount * qualifyPerGroup, knockoutSize);

    const slots = qualifiers >= 2 ? nextPowerOfTwo(qualifiers) : 0;
    const byeCount = slots > qualifiers ? slots - qualifiers : 0;
    const tournamentMatches = slots >= 2 ? slots - 1 : 0;

    return {
      groupSummary:
        bracketType === "SINGLE_ELIMINATION"
          ? "조별리그 없음"
          : bracketType === "ROUND_ROBIN"
            ? `풀리그 ${totalPlayers}명`
            : `${groupCount}개조 × 약 ${avgPerGroup}명`,
      leagueMatches,
      qualifiers,
      slots,
      byeCount,
      tournamentMatches,
      totalMatches: leagueMatches + tournamentMatches,
    };
  }, [bracketType, groups, knockoutSize, participants.length, qualifyPerGroup]);

  async function runGenerate(isRegenerate: boolean) {
    setConfirmRegen(false);
    setError("");
    setMessage("");
    if (participants.length < 2) {
      setError("대진표를 생성하려면 최소 2명 이상의 참가자가 필요합니다.");
      return;
    }
    setBusy(true);
    try {
      // 시드 배열 구성: 각 시드는 [userId] (단식 기준)
      const seeds: number[][] = participants
        .map((p) => [Number(p.userId)])
        .filter((arr) => Number.isFinite(arr[0]) && arr[0] > 0);

      await api(
        `/competitions/${competitionId}/bracket/generate`,
        json("POST", { seeds }),
      );

      appendAuditLog(tournamentKey, {
        actor: actorName,
        action: isRegenerate ? "대진표 재생성" : "대진표 생성",
        target: `competition:${competitionId}`,
        reason:
          regenReason.trim() ||
          `유형=${bracketType}, 참가자=${seeds.length}명, BYE=${previewStats.byeCount}`,
      });
      setRegenReason("");
      setMessage("대진표와 경기번호가 생성되었습니다.");
      await queryClient.invalidateQueries({
        queryKey: [`/competitions/${competitionId}/matches`],
      });
      await queryClient.invalidateQueries({
        queryKey: [`/competitions/${competitionId}/bracket`],
      });
      onGenerated?.();
    } catch (err) {
      setError((err as Error).message || "대진표 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>대진 유형 및 생성 옵션</h2>
          <span className="badge">SCR-006</span>
        </div>

        <div className="form-grid">
          <div className="field">
            <label>
              대진 유형 <span className="text-rose-600">*</span>
            </label>
            <div className="flex flex-wrap gap-3 pt-2 text-sm">
              {[
                { value: "ROUND_ROBIN" as const, label: "풀리그" },
                { value: "SINGLE_ELIMINATION" as const, label: "토너먼트" },
                {
                  value: "GROUP_STAGE" as const,
                  label: "조별리그 후 토너먼트",
                },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="bracketType"
                    disabled={isReadOnly}
                    checked={bracketType === opt.value}
                    onChange={() => setBracketType(opt.value)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="league-order">리그 경기순서</label>
            <select
              id="league-order"
              disabled={isReadOnly || bracketType === "SINGLE_ELIMINATION"}
              value={leagueOrder}
              onChange={(e) => setLeagueOrder(e.target.value)}
            >
              <option value="ROUND_ROBIN_AUTO">라운드로빈 자동</option>
              <option value="SEED_FIRST">시드 우선 배정</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="knockout-size">토너먼트 진출 규모</label>
            <select
              id="knockout-size"
              disabled={isReadOnly || bracketType === "ROUND_ROBIN"}
              value={knockoutSize}
              onChange={(e) => setKnockoutSize(Number(e.target.value))}
            >
              <option value={4}>4강</option>
              <option value={8}>8강</option>
              <option value={16}>16강</option>
              <option value={32}>32강</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="qualify-per-group">조별 진출규칙</label>
            <select
              id="qualify-per-group"
              disabled={isReadOnly || bracketType !== "GROUP_STAGE"}
              value={qualifyPerGroup}
              onChange={(e) => setQualifyPerGroup(Number(e.target.value))}
            >
              <option value={1}>각 조 상위 1명</option>
              <option value={2}>각 조 상위 2명</option>
              <option value={3}>각 조 상위 3명</option>
              <option value={4}>각 조 상위 4명</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="seed-placement">시드 배치</label>
            <select
              id="seed-placement"
              disabled={isReadOnly}
              value={seedPlacement}
              onChange={(e) => setSeedPlacement(e.target.value)}
            >
              <option value="SPREAD_GROUP_WINNERS">조 1위 상호 분산</option>
              <option value="RANKING_ORDER">랭킹 순 배치</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="bye-policy">BYE 처리</label>
            <select
              id="bye-policy"
              disabled={isReadOnly}
              value={byePolicy}
              onChange={(e) => setByePolicy(e.target.value)}
            >
              <option value="AUTO">자동 배정 (2의 거듭제곱 슬롯)</option>
              <option value="MANUAL">수동 지정</option>
            </select>
          </div>
        </div>
      </section>

      {showPreview && (
        <section className="panel">
          <div className="panel-heading">
            <h2>생성 미리보기</h2>
            <span className="text-xs text-stone-500">
              풀리그 공식: n(n-1)/2 · 토너먼트 슬롯: 2의 거듭제곱 자동 확장
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
              <p className="text-xs text-stone-500">조별리그</p>
              <strong className="text-base">{previewStats.groupSummary}</strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
              <p className="text-xs text-stone-500">리그 예상 경기수</p>
              <strong className="text-base">
                {previewStats.leagueMatches} 경기
              </strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
              <p className="text-xs text-stone-500">토너먼트 진출자</p>
              <strong className="text-base">
                {previewStats.qualifiers}명
                {previewStats.byeCount > 0 && (
                  <small className="ml-1 text-emerald-700">
                    (BYE {previewStats.byeCount})
                  </small>
                )}
              </strong>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
              <p className="text-xs text-stone-500">토너먼트</p>
              <strong className="text-base">
                {previewStats.slots >= 2
                  ? `${previewStats.slots}강 ~ 결승`
                  : "-"}
              </strong>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-xs text-emerald-800">총 경기수</p>
              <strong className="text-base text-emerald-900">
                {previewStats.totalMatches} 경기
              </strong>
            </div>
          </div>
        </section>
      )}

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

      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm text-amber-800">
          <AlertTriangle size={16} className="shrink-0" />
          <span>
            대진 재생성 시 기존 일정/결과가 삭제될 수 있습니다.
            {hasCompleted && " (완료된 경기가 있어 관리자 승인 사유가 필요합니다.)"}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="button secondary small"
            onClick={() => setShowPreview((v) => !v)}
          >
            <Eye size={14} />
            미리보기
          </button>
          {!isReadOnly && (
            <AdminOnly>
              <button
                type="button"
                className="button small"
                disabled={busy}
                onClick={() => {
                  if (existingMatches.length > 0) {
                    setConfirmRegen(true);
                  } else {
                    void runGenerate(false);
                  }
                }}
              >
                <GitBranch size={14} />
                {busy ? "생성 중..." : "대진 생성"}
              </button>
              {existingMatches.length > 0 && (
                <button
                  type="button"
                  className="button danger small"
                  disabled={busy}
                  onClick={() => setConfirmRegen(true)}
                >
                  <RefreshCw size={14} />
                  재생성
                </button>
              )}
            </AdminOnly>
          )}
        </div>
      </section>

      {confirmRegen && (
        <Modal
          titleId="confirm-regen-bracket"
          onClose={() => setConfirmRegen(false)}
        >
          <div className="p-2 space-y-4">
            <h2 id="confirm-regen-bracket" className="text-lg font-bold">
              대진표 재생성 확인
            </h2>
            <p className="text-sm text-stone-600">
              이미 생성된 경기({existingMatches.length}건)가 있습니다. 재생성하면
              기존 대진 및 일정이 초기화될 수 있습니다.
            </p>
            <div className="field">
              <label htmlFor="regen-reason">
                재생성 사유 {hasCompleted ? "(필수)" : "(선택)"}
              </label>
              <input
                id="regen-reason"
                placeholder="예: 참가자 변경으로 인한 대진 재추첨"
                value={regenReason}
                onChange={(e) => setRegenReason(e.target.value)}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setConfirmRegen(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="button danger"
                disabled={hasCompleted && !regenReason.trim()}
                onClick={() => void runGenerate(true)}
              >
                확인 및 재생성
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
