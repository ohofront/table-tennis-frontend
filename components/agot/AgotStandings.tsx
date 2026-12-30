"use client";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { useApi, useList } from "@/hooks/useApi";
import { api, json, queryString } from "@/lib/api";
import type { Match } from "@/lib/types";
import { useActiveTournament } from "@/store/agot";
import {
  downloadCsv,
  normalizeAgotMatch,
  type CompetitionAwardsResponse,
  type DrawResponse,
  type EntryResponse,
  type StandingsResponse,
} from "@/lib/agotData";
import {
  applyHeadToHeadTieBreaker,
  buildCompetitionParticipants,
  deriveKnockoutAwards,
} from "@/lib/standings";
import { TournamentCompetitionBar } from "@/components/agot/TournamentCompetitionBar";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { useAuth } from "@/store/auth";

export function AgotStandings() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  const {
    tournamentsQuery,
    tournaments,
    activeTournament,
    selectTournament,
    competitions,
    activeCompetition,
    selectCompetition,
  } = useActiveTournament(true);

  const compId = activeCompetition?.competitionId ?? "";
  const standingsPath = compId ? `/competitions/${compId}/standings` : "";
  const standingsQuery = useApi<StandingsResponse>(
    standingsPath,
    Boolean(compId),
  );

  const awardsPath = compId ? `/competitions/${compId}/awards` : "";
  const awardsQuery = useApi<CompetitionAwardsResponse>(
    awardsPath,
    Boolean(compId),
  );

  const drawPath = compId ? `/competitions/${compId}/draw` : "";
  const drawQuery = useApi<DrawResponse>(drawPath, Boolean(compId));

  const entriesQuery = useList<EntryResponse>(
    compId ? `/competitions/${compId}/entries` : "",
    Boolean(compId),
  );

  const groupMatchesPath = compId
    ? `/competitions/${compId}/matches${queryString({
        stage: "GROUP",
        size: 200,
        sort: "matchOrder,asc",
      })}`
    : "";
  const groupMatchesQuery = useList<Match>(groupMatchesPath, Boolean(compId));

  const [busyGroupId, setBusyGroupId] = useState<number | null>(null);
  const [isAwardModalOpen, setIsAwardModalOpen] = useState(false);
  const [unconfirmingAwards, setUnconfirmingAwards] = useState(false);
  const [explicitlyClearedCompIds, setExplicitlyClearedCompIds] = useState<
    Record<string, boolean>
  >({});
  const [firstId, setFirstId] = useState<string>("");
  const [secondId, setSecondId] = useState<string>("");
  const [thirdAId, setThirdAId] = useState<string>("");
  const [thirdBId, setThirdBId] = useState<string>("");
  const [savingAwards, setSavingAwards] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setIsAwardModalOpen(false);
    setError("");
  }, [compId]);

  const groupMatches = useMemo(
    () =>
      (groupMatchesQuery.data ?? []).map((m, idx) =>
        normalizeAgotMatch(m, idx, activeCompetition?.bestOf || 5),
      ),
    [groupMatchesQuery.data, activeCompetition?.bestOf],
  );

  const groupStandings = useMemo(
    () =>
      applyHeadToHeadTieBreaker(
        standingsQuery.data?.groups ?? [],
        groupMatches,
      ),
    [standingsQuery.data?.groups, groupMatches],
  );
  const awardsData = awardsQuery.data;
  const awardItems = useMemo(
    () => awardsData?.awards ?? [],
    [awardsData?.awards],
  );
  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);

  const derivedKnockoutAwards = useMemo(
    () => deriveKnockoutAwards(drawQuery.data?.knockout ?? [], entries),
    [drawQuery.data?.knockout, entries],
  );

  const participantEntries = useMemo(
    () =>
      buildCompetitionParticipants({
        draw: drawQuery.data,
        standingsGroups: groupStandings,
        entries,
        isTeam: activeCompetition?.isTeam,
      }),
    [drawQuery.data, groupStandings, entries, activeCompetition?.isTeam],
  );

  const hasSavedAwards = awardItems.length > 0;
  const isExplicitlyCleared = Boolean(
    compId && explicitlyClearedCompIds[compId],
  );
  const isAwardsConfirmed = Boolean(awardsData?.confirmed);

  const effectiveAwards = useMemo(() => {
    if (hasSavedAwards) return awardItems;
    if (isExplicitlyCleared) return [];
    return derivedKnockoutAwards;
  }, [
    hasSavedAwards,
    awardItems,
    isExplicitlyCleared,
    derivedKnockoutAwards,
  ]);

  useEffect(() => {
    if (!isAwardModalOpen) return;
    const p1 = effectiveAwards.find((a) => a.place === 1);
    const p2 = effectiveAwards.find((a) => a.place === 2);
    const p3s = effectiveAwards.filter((a) => a.place === 3);
    setFirstId(p1 && p1.entryId > 0 ? String(p1.entryId) : "");
    setSecondId(p2 && p2.entryId > 0 ? String(p2.entryId) : "");
    setThirdAId(p3s[0] && p3s[0].entryId > 0 ? String(p3s[0].entryId) : "");
    setThirdBId(p3s[1] && p3s[1].entryId > 0 ? String(p3s[1].entryId) : "");
  }, [isAwardModalOpen, effectiveAwards]);

  async function handleUnconfirmAwards() {
    if (!compId) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 입상자 확정을 해제할 수 있습니다.");
      return;
    }
    setUnconfirmingAwards(true);
    setError("");
    setFeedback("");
    try {
      const currentAwards = effectiveAwards
        .filter((a) => a.entryId > 0)
        .map((a) => ({ place: a.place, entryId: a.entryId }));
      await api(
        `/competitions/${compId}/awards`,
        json("PUT", {
          awards: currentAwards,
          confirmed: false,
        }),
      );
      await queryClient.invalidateQueries();
      setFeedback(
        "종목 입상자 확정이 해제되었습니다. '입상자 지정 / 확정' 버튼에서 입상 예정자를 수정할 수 있습니다.",
      );
    } catch (err) {
      setError(
        (err as Error).message || "입상자 확정 해제 처리에 실패했습니다.",
      );
    } finally {
      setUnconfirmingAwards(false);
    }
  }

  async function handleFinalizeGroup(
    groupId: number,
    groupName: string,
    finalized: boolean,
  ) {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 조 순위를 확정할 수 있습니다.");
      return;
    }
    setBusyGroupId(groupId);
    setError("");
    setFeedback("");
    try {
      if (finalized) {
        await api(
          `/groups/${groupId}/unfinalize`,
          json("POST", { reason: "운영자 순위 재검토" }),
        );
        setFeedback(`${groupName} 순위 확정이 해제되었습니다.`);
      } else {
        await api(`/groups/${groupId}/finalize`, json("POST"));
        setFeedback(`${groupName} 순위가 최종 확정되었습니다.`);
      }
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "조 순위 확정 처리에 실패했습니다.");
    } finally {
      setBusyGroupId(null);
    }
  }

  async function handleSaveAwards(e: React.FormEvent) {
    e.preventDefault();
    if (!compId || !isAdmin || isAwardsConfirmed) return;
    const picks: { place: number; entryId: number }[] = [];
    if (firstId) picks.push({ place: 1, entryId: Number(firstId) });
    if (secondId) picks.push({ place: 2, entryId: Number(secondId) });
    if (thirdAId) picks.push({ place: 3, entryId: Number(thirdAId) });
    if (thirdBId && thirdBId !== thirdAId) {
      picks.push({ place: 3, entryId: Number(thirdBId) });
    }

    const usedIds = picks.map((p) => p.entryId);
    if (new Set(usedIds).size !== usedIds.length) {
      setError("서로 다른 입상 순위에 동일한 참가팀을 중복 지정할 수 없습니다.");
      return;
    }

    setSavingAwards(true);
    setError("");
    setFeedback("");
    try {
      const nextConfirmed = picks.length > 0;
      await api(
        `/competitions/${compId}/awards`,
        json("PUT", {
          awards: picks,
          confirmed: nextConfirmed,
        }),
      );
      setExplicitlyClearedCompIds((prev) => {
        if (!nextConfirmed) {
          return { ...prev, [compId]: true };
        }
        const next = { ...prev };
        delete next[compId];
        return next;
      });
      await queryClient.invalidateQueries();
      setFeedback(
        nextConfirmed
          ? "입상자 내역이 저장 및 확정되었습니다."
          : "입상자 정보가 미확정 상태로 저장되었습니다.",
      );
      setIsAwardModalOpen(false);
    } catch (err) {
      setError((err as Error).message || "입상자 저장에 실패했습니다.");
    } finally {
      setSavingAwards(false);
    }
  }

  function handleExportCsv() {
    const csvRows: (string | number)[][] = [];
    for (const g of groupStandings) {
      for (const r of g.rows) {
        const ratioLabel =
          r.setRatioDisplay ??
          (r.setRatio != null ? r.setRatio.toFixed(2) : "0.00");
        const isConfirmed = r.status === "CONFIRMED" || g.finalized;
        csvRows.push([
          g.groupName,
          r.rank,
          r.displayName,
          r.played,
          r.wins,
          r.losses,
          r.setsWon,
          r.setsLost,
          ratioLabel,
          isConfirmed ? "확정" : "잠정",
        ]);
      }
    }
    downloadCsv(
      `AGOT_조별순위_${activeCompetition?.name || "전체"}.csv`,
      [
        "조",
        "순위",
        "선수/팀",
        "경기",
        "승",
        "패",
        "세트 득",
        "세트 실",
        "세트 득실률",
        "상태",
      ],
      csvRows,
    );
  }

  const champion = effectiveAwards.find((a) => a.place === 1);
  const runnerUp = effectiveAwards.find((a) => a.place === 2);
  const thirds = effectiveAwards.filter((a) => a.place === 3);
  const canUnconfirmAwards = isAwardsConfirmed;

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>순위 및 입상자 관리</h1>
          <p>승수, 동률자 간 성적, 본선 결과를 기준으로 순위와 입상자를 관리합니다.</p>
        </div>
        <div className="agot-header-actions agot-no-print">
          <button
            type="button"
            className="agot-btn"
            onClick={handleExportCsv}
            disabled={!groupStandings.length}
          >
            순위 CSV
          </button>
          <button
            type="button"
            className="agot-btn"
            onClick={() => window.print()}
          >
            인쇄
          </button>
        </div>
      </div>

      {feedback && (
        <div className="agot-notice-box" role="status" style={{ marginBottom: 14 }}>
          {feedback}
        </div>
      )}
      {error && !isAwardModalOpen && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <QueryState
        pending={tournamentsQuery.isPending}
        error={tournamentsQuery.error}
        retry={() => tournamentsQuery.refetch()}
      >
        <TournamentCompetitionBar
          tournaments={tournaments}
          activeTournament={activeTournament}
          onSelectTournament={selectTournament}
          competitions={competitions}
          activeCompetition={activeCompetition}
          onSelectCompetition={selectCompetition}
        />

        <section className="agot-card">
          <div className="agot-card-header">
            <h2>조별리그 순위 기준</h2>
          </div>
          <div className="agot-notice-box" style={{ marginTop: 0 }}>
            승수 → 동률자 간 승수 → 동률자 간 세트 득실률 → 세트별 점수가 모두 입력된 경우
            동률자 간 점수 득실률 (승·패·세트 득실·세트 득실률이 모두 같은 경우 맞대결 승리 팀 우위 적용).
            미해결 동률은 운영자 확정이 필요합니다.
          </div>
        </section>

        {standingsQuery.isPending && Boolean(compId) ? (
          <div className="empty">조별 순위를 불러오는 중입니다…</div>
        ) : groupStandings.length === 0 ? (
          <section className="agot-card">
            <div className="agot-notice-box" style={{ marginTop: 0 }}>
              편성된 조가 없습니다. <strong>조 편성 및 대진표</strong> 화면에서 조 편성을
              먼저 진행해주세요.
            </div>
          </section>
        ) : (
          groupStandings.map((g) => (
            <section className="agot-card" key={g.groupId}>
              <div className="agot-card-header">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2>
                    {g.groupName} 순위 ({g.finalized ? "확정" : "잠정"})
                  </h2>
                  {g.tieUnresolved && (
                    <span className="agot-pill amber">동률 확인 필요</span>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    className={`agot-btn sm agot-no-print ${
                      g.finalized ? "" : "primary"
                    }`}
                    disabled={busyGroupId === g.groupId}
                    onClick={() =>
                      void handleFinalizeGroup(
                        g.groupId,
                        g.groupName,
                        g.finalized,
                      )
                    }
                  >
                    {g.finalized ? "확정 해제" : "조 순위 확정"}
                  </button>
                )}
              </div>

              <div className="agot-table-wrap">
                <table className="agot-table">
                  <thead>
                    <tr>
                      <th>순위</th>
                      <th>선수 / 팀</th>
                      <th>경기</th>
                      <th>승</th>
                      <th>패</th>
                      <th>세트 득</th>
                      <th>세트 실</th>
                      <th>세트 득실률</th>
                      <th>상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((row) => {
                      const ratioLabel =
                        row.setRatioDisplay ??
                        (row.setRatio != null
                          ? row.setRatio.toFixed(2)
                          : row.setsWon > 0 && row.setsLost === 0
                            ? "∞"
                            : "0.00");
                      const isConfirmed =
                        row.status === "CONFIRMED" || g.finalized;
                      return (
                        <tr key={row.entryId}>
                          <td>{row.rank}</td>
                          <td>
                            <strong>{row.displayName}</strong>
                          </td>
                          <td>{row.played}</td>
                          <td>{row.wins}</td>
                          <td>{row.losses}</td>
                          <td>{row.setsWon}</td>
                          <td>{row.setsLost}</td>
                          <td>{ratioLabel}</td>
                          <td>
                            <span
                              className={`agot-pill ${
                                isConfirmed ? "teal" : ""
                              }`}
                            >
                              {isConfirmed ? "확정" : "잠정"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))
        )}

        {/* 최종 입상자 섹션 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <div className="flex items-center gap-2">
              <h2>
                <span className="inline-flex items-center gap-2">
                  <Trophy size={16} /> 종목 입상자 관리
                </span>
              </h2>
              {isAwardsConfirmed ? (
                <span className="agot-pill teal">입상자 확정됨</span>
              ) : (
                <span className="agot-pill amber">미확정</span>
              )}
            </div>
            {isAdmin && activeCompetition && (
              <div className="flex items-center gap-2 agot-no-print">
                <button
                  type="button"
                  className="agot-btn sm"
                  disabled={!canUnconfirmAwards || unconfirmingAwards}
                  onClick={() => void handleUnconfirmAwards()}
                >
                  {unconfirmingAwards ? "해제 중…" : "확정 해제"}
                </button>
                <button
                  type="button"
                  className="agot-btn primary sm"
                  onClick={() => {
                    setError("");
                    setIsAwardModalOpen(true);
                  }}
                >
                  입상자 지정 / 확정
                </button>
              </div>
            )}
          </div>

          <div className="agot-select-grid3">
            <div className="agot-group-box">
              <div className="agot-group-box-head">
                <span className="agot-pill teal">우승 (1위)</span>
              </div>
              <strong style={{ fontSize: 16 }}>
                {champion?.displayName || "미확정"}
              </strong>
              {champion?.clubLabel && (
                <span className="agot-table-sub">{champion.clubLabel}</span>
              )}
            </div>
            <div className="agot-group-box">
              <div className="agot-group-box-head">
                <span className="agot-pill blue">준우승 (2위)</span>
              </div>
              <strong style={{ fontSize: 16 }}>
                {runnerUp?.displayName || "미확정"}
              </strong>
              {runnerUp?.clubLabel && (
                <span className="agot-table-sub">{runnerUp.clubLabel}</span>
              )}
            </div>
            <div className="agot-group-box">
              <div className="agot-group-box-head">
                <span className="agot-pill amber">공동 3위</span>
              </div>
              <strong style={{ fontSize: 16 }}>
                {thirds.length
                  ? thirds.map((p) => p.displayName).join(", ")
                  : "미확정"}
              </strong>
            </div>
          </div>
        </section>
      </QueryState>

      {/* 입상자 지정/확정 모달 */}
      {isAwardModalOpen && (
        <Modal
          titleId="agot-awards-modal-title"
          wide
          onClose={() => setIsAwardModalOpen(false)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-awards-modal-title">
              입상자 지정 / 확정 — {activeCompetition?.name}
            </h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              onClick={() => setIsAwardModalOpen(false)}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSaveAwards}>
            {isAwardsConfirmed && (
              <div
                className="agot-notice-box"
                style={{ marginTop: 0, marginBottom: 14 }}
              >
                현재 입상자가 확정된 상태입니다. 입상 예정자를 수정하려면 먼저{" "}
                <strong>확정 해제</strong> 버튼을 눌러 미확정 상태로 변경해주세요.
              </div>
            )}
            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="award-1st">우승 (1위)</label>
                <select
                  id="award-1st"
                  value={firstId}
                  disabled={isAwardsConfirmed}
                  onChange={(e) => setFirstId(e.target.value)}
                >
                  <option value="">미확정</option>
                  {participantEntries.map((en) => (
                    <option key={en.entryId} value={en.entryId}>
                      {en.clubLabel
                        ? `${en.displayName} (${en.clubLabel})`
                        : en.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="award-2nd">준우승 (2위)</label>
                <select
                  id="award-2nd"
                  value={secondId}
                  disabled={isAwardsConfirmed}
                  onChange={(e) => setSecondId(e.target.value)}
                >
                  <option value="">미확정</option>
                  {participantEntries.map((en) => (
                    <option key={en.entryId} value={en.entryId}>
                      {en.clubLabel
                        ? `${en.displayName} (${en.clubLabel})`
                        : en.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="award-3rd-a">공동 3위 (1)</label>
                <select
                  id="award-3rd-a"
                  value={thirdAId}
                  disabled={isAwardsConfirmed}
                  onChange={(e) => setThirdAId(e.target.value)}
                >
                  <option value="">미확정</option>
                  {participantEntries.map((en) => (
                    <option key={en.entryId} value={en.entryId}>
                      {en.clubLabel
                        ? `${en.displayName} (${en.clubLabel})`
                        : en.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="award-3rd-b">공동 3위 (2)</label>
                <select
                  id="award-3rd-b"
                  value={thirdBId}
                  disabled={isAwardsConfirmed}
                  onChange={(e) => setThirdBId(e.target.value)}
                >
                  <option value="">미확정</option>
                  {participantEntries.map((en) => (
                    <option key={en.entryId} value={en.entryId}>
                      {en.clubLabel
                        ? `${en.displayName} (${en.clubLabel})`
                        : en.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}

            <div className="agot-modal-footer">
              <button
                type="button"
                className="agot-btn"
                onClick={() => setIsAwardModalOpen(false)}
              >
                취소
              </button>
              <button
                type="submit"
                className="agot-btn primary"
                disabled={savingAwards || isAwardsConfirmed}
              >
                {savingAwards ? "저장 중…" : "입상자 확정 저장"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
