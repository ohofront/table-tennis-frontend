"use client";
import { useEffect, useState } from "react";
import {
  DEFAULT_TOURNAMENT_RULES,
  getTournamentRules,
  saveTournamentRules,
} from "@/lib/tournamentSettings";
import type { TournamentRules } from "@/lib/types";
import { AdminOnly } from "@/components/common/AdminOnly";
import {
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  AlertTriangle,
  CheckCircle2,
  GripVertical,
} from "lucide-react";

const TIE_DESCRIPTIONS: Record<string, string> = {
  승자승: "동률 선수 간 맞대결 결과",
  세트득실: "득세트 - 실세트",
  점수득실: "득점 - 실점",
  "관리자 결정": "사유 입력 후 수동 확정",
};

export function RulesConfigPanel({
  tournamentKey,
  hasCompletedMatches = false,
  isReadOnly = false,
}: {
  tournamentKey: string;
  hasCompletedMatches?: boolean;
  isReadOnly?: boolean;
}) {
  const [rules, setRules] = useState<TournamentRules>(DEFAULT_TOURNAMENT_RULES);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    setRules(getTournamentRules(tournamentKey));
  }, [tournamentKey]);

  function moveTieRule(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= rules.tieBreakOrder.length) return;
    const next = [...rules.tieBreakOrder];
    [next[index], next[target]] = [next[target], next[index]];
    setRules({ ...rules, tieBreakOrder: next });
  }

  function handleDrop(targetIdx: number) {
    if (dragIdx === null || dragIdx === targetIdx) return;
    const next = [...rules.tieBreakOrder];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setRules({ ...rules, tieBreakOrder: next });
    setDragIdx(null);
  }

  function handleResetDefault() {
    setRules({ ...DEFAULT_TOURNAMENT_RULES, courtCount: rules.courtCount });
    setSavedNotice("표준 기본 규칙으로 초기화되었습니다. 저장 버튼을 눌러 확정하세요.");
  }

  function handleSave() {
    saveTournamentRules(tournamentKey, rules);
    setSavedNotice(
      hasCompletedMatches
        ? "규칙이 저장되었습니다. 이미 완료된 경기가 있으므로 조별 순위 탭에서 [순위 재계산]을 실행해주세요."
        : "경기 규칙이 저장되었습니다.",
    );
  }

  return (
    <div className="space-y-5">
      {hasCompletedMatches && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>
            이미 완료된 경기 결과가 존재합니다. 규칙(승점·동률 기준 등)을
            변경하면 조별 순위가 달라질 수 있으므로 저장 후{" "}
            <strong>조별 순위 재계산</strong>이 필요합니다.
          </span>
        </div>
      )}

      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>세트 규칙</h2>
          <span className="badge">SCR-004</span>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="rule-best-of">
              경기 세트 <span className="text-rose-600">*</span>
            </label>
            <select
              id="rule-best-of"
              disabled={isReadOnly}
              value={rules.bestOf}
              onChange={(e) =>
                setRules({
                  ...rules,
                  bestOf: Number(e.target.value) as 3 | 5 | 7,
                })
              }
            >
              <option value={3}>3전 2선승</option>
              <option value={5}>5전 3선승</option>
              <option value={7}>7전 4선승</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="rule-target-score">
              세트 목표점수 <span className="text-rose-600">*</span>
            </label>
            <input
              id="rule-target-score"
              type="number"
              min={5}
              max={31}
              disabled={isReadOnly}
              value={rules.targetScore}
              onChange={(e) =>
                setRules({ ...rules, targetScore: Number(e.target.value) || 11 })
              }
            />
          </div>

          <div className="field">
            <label>
              듀스 적용 <span className="text-rose-600">*</span>
            </label>
            <label className="flex items-center gap-2 pt-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={rules.deuceEnabled}
                onChange={(e) =>
                  setRules({ ...rules, deuceEnabled: e.target.checked })
                }
              />
              {rules.targetScore - 1}:{rules.targetScore - 1} 이후 2점 차 승리
            </label>
          </div>

          <div className="field">
            <label htmlFor="rule-timeout">타임아웃</label>
            <select
              id="rule-timeout"
              disabled={isReadOnly}
              value={rules.timeoutCount}
              onChange={(e) =>
                setRules({ ...rules, timeoutCount: Number(e.target.value) })
              }
            >
              <option value={0}>없음</option>
              <option value={1}>1회</option>
              <option value={2}>2회</option>
            </select>
          </div>
        </div>
      </section>

      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>순위 / 승점 규칙</h2>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="rule-win-pts">
              승리 승점 <span className="text-rose-600">*</span>
            </label>
            <input
              id="rule-win-pts"
              type="number"
              min={0}
              disabled={isReadOnly}
              value={rules.winPoints}
              onChange={(e) =>
                setRules({ ...rules, winPoints: Number(e.target.value) })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="rule-loss-pts">
              패배 승점 <span className="text-rose-600">*</span>
            </label>
            <input
              id="rule-loss-pts"
              type="number"
              min={0}
              disabled={isReadOnly}
              value={rules.lossPoints}
              onChange={(e) =>
                setRules({ ...rules, lossPoints: Number(e.target.value) })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="rule-wo-pts">기권패 승점</label>
            <input
              id="rule-wo-pts"
              type="number"
              min={0}
              disabled={isReadOnly}
              value={rules.walkoverLossPoints}
              onChange={(e) =>
                setRules({
                  ...rules,
                  walkoverLossPoints: Number(e.target.value),
                })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="rule-forfeit-pts">몰수패 승점</label>
            <input
              id="rule-forfeit-pts"
              type="number"
              min={0}
              disabled={isReadOnly}
              value={rules.forfeitLossPoints}
              onChange={(e) =>
                setRules({
                  ...rules,
                  forfeitLossPoints: Number(e.target.value),
                })
              }
            />
          </div>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            disabled={isReadOnly}
            checked={rules.includeWalkoverInStats}
            onChange={(e) =>
              setRules({ ...rules, includeWalkoverInStats: e.target.checked })
            }
          />
          기권/몰수(WO/RET/DSQ) 경기를 개인 누적 통계에 포함
        </label>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <h2>동률 처리 우선순위 (드래그 또는 버튼으로 순서 변경)</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-16">순서</th>
                <th>기준</th>
                <th>설명</th>
                <th className="w-28">조정</th>
              </tr>
            </thead>
            <tbody>
              {rules.tieBreakOrder.map((item, idx) => (
                <tr
                  key={item}
                  draggable={!isReadOnly}
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(idx)}
                  className={dragIdx === idx ? "bg-emerald-50" : ""}
                >
                  <td className="font-bold">
                    <span className="inline-flex items-center gap-1">
                      <GripVertical size={14} className="text-stone-400" />
                      {idx + 1}
                    </span>
                  </td>
                  <td className="font-semibold">{item}</td>
                  <td className="text-stone-600">
                    {TIE_DESCRIPTIONS[item] ?? ""}
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="button secondary small"
                        aria-label={`${item} 위로 이동`}
                        disabled={isReadOnly || idx === 0}
                        onClick={() => moveTieRule(idx, -1)}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        aria-label={`${item} 아래로 이동`}
                        disabled={
                          isReadOnly || idx === rules.tieBreakOrder.length - 1
                        }
                        onClick={() => moveTieRule(idx, 1)}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {savedNotice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-center gap-2"
        >
          <CheckCircle2 size={16} />
          {savedNotice}
        </p>
      )}

      {!isReadOnly && (
        <AdminOnly>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="button secondary"
              onClick={handleResetDefault}
            >
              <RotateCcw size={15} />
              기본값 적용
            </button>
            <button type="button" className="button" onClick={handleSave}>
              <Save size={15} />
              규칙 저장
            </button>
          </div>
        </AdminOnly>
      )}
    </div>
  );
}
