"use client";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  PlayCircle,
  CheckCircle2,
  Clock,
  TrendingUp,
} from "lucide-react";
import { useApi, useList } from "@/hooks/useApi";
import { api, json, queryString } from "@/lib/api";
import type { Match, MatchSet } from "@/lib/types";
import {
  MAX_MATCH_SETS,
  SET_MODE_OPTIONS,
  getSetModeOption,
  resolveSetMode,
  scoreMatch,
  setWinner,
  validateMatchSetWins,
  type SetModeCode,
} from "@/lib/scoring";
import { useActiveTournament, useAgotStore } from "@/store/agot";
import {
  downloadCsv,
  normalizeAgotMatch,
  type DrawResponse,
  type NormalizedAgotMatch,
  type SetPointItem,
} from "@/lib/agotData";
import { TournamentCompetitionBar } from "@/components/agot/TournamentCompetitionBar";
import { AgotPagination } from "@/components/common/AgotPagination";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { useClientPagination } from "@/hooks/usePagination";
import { useAuth } from "@/store/auth";

function resultSideLabel(name: string, isTeam = false) {
  if (isTeam) {
    return name.replace(/\s*\(.*\)\s*$/, "").trim() || name;
  }
  return name.replace(/(팀)\s*\(.*\)\s*$/, "$1");
}

export function AgotMatches() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  const {
    tournamentsQuery,
    tournaments,
    activeTournament,
    selectTournament,
    competitionsQuery,
    competitions,
    activeCompetition,
    selectCompetition,
  } = useActiveTournament(true);

  const compId = activeCompetition?.competitionId ?? "";
  const hydrateManualTeamDrafts = useAgotStore(
    (s) => s.hydrateManualTeamDrafts,
  );
  const storedSetMode = useAgotStore((s) =>
    compId ? s.setModeByCompetition[compId] : undefined,
  );
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");

  useEffect(() => {
    hydrateManualTeamDrafts();
  }, [hydrateManualTeamDrafts]);

  const drawQuery = useApi<DrawResponse>(
    `/competitions/${compId}/draw`,
    Boolean(compId),
  );

  // 전체 통계 계산용 전체 목록 조회 (size=200)
  const allMatchesPath = compId
    ? `/competitions/${compId}/matches${queryString({
        size: 200,
        sort: "matchOrder,asc",
      })}`
    : "";
  const matchesQuery = useList<Match>(allMatchesPath, Boolean(compId));

  const [editingMatch, setEditingMatch] = useState<NormalizedAgotMatch | null>(
    null,
  );
  const [resultSetMode, setResultSetMode] = useState<SetModeCode>("BO5");
  const [sideAWinsInput, setSideAWinsInput] = useState<string>("");
  const [sideBWinsInput, setSideBWinsInput] = useState<string>("");
  const [setRows, setSetRows] = useState<{ a: string; b: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [feedback, setFeedback] = useState("");

  const allMatches = useMemo(() => {
    const defaultBestOf =
      drawQuery.data?.settings?.bestOf || activeCompetition?.bestOf || 5;
    return (matchesQuery.data ?? []).map((m, idx) =>
      normalizeAgotMatch(m, idx, defaultBestOf),
    );
  }, [matchesQuery.data, drawQuery.data?.settings?.bestOf, activeCompetition]);

  const groupOptions = useMemo(() => {
    if (drawQuery.data?.groups?.length) {
      return drawQuery.data.groups.map((g) => ({
        groupId: String(g.groupId),
        groupName: g.groupName,
      }));
    }
    const seen = new Map<string, string>();
    for (const m of allMatches) {
      if (m.groupId && !seen.has(m.groupId)) {
        seen.set(m.groupId, m.groupName || `그룹 ${m.groupId}`);
      }
    }
    return Array.from(seen.entries()).map(([groupId, groupName]) => ({
      groupId,
      groupName,
    }));
  }, [drawQuery.data?.groups, allMatches]);

  const stats = useMemo(() => {
    const valid = allMatches.filter((m) => !m.isBye);
    const total = valid.length;
    const completed = valid.filter((m) => m.status === "COMPLETED").length;
    const pending = Math.max(0, total - completed);
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, rate };
  }, [allMatches]);

  const filteredMatches = useMemo(() => {
    return allMatches.filter((m) => {
      if (stageFilter === "PENDING" && m.status === "COMPLETED") return false;
      if (stageFilter === "COMPLETED" && m.status !== "COMPLETED") return false;
      if (stageFilter === "GROUP" && m.stage !== "GROUP") return false;
      if (stageFilter === "KNOCKOUT" && m.stage !== "KNOCKOUT") return false;
      if (groupFilter !== "ALL" && m.groupId !== groupFilter) return false;
      return true;
    });
  }, [allMatches, stageFilter, groupFilter]);

  const pagination = useClientPagination(filteredMatches, {
    resetKey: `${compId}|${stageFilter}|${groupFilter}`,
  });

  const isLoadingMatches =
    (Boolean(activeTournament) && competitionsQuery.isPending) ||
    (Boolean(compId) && (matchesQuery.isPending || drawQuery.isPending));
  const isRefreshingMatches =
    !isLoadingMatches &&
    Boolean(compId) &&
    (matchesQuery.isFetching || drawQuery.isFetching);

  function openResultModal(m: NormalizedAgotMatch) {
    setEditingMatch(m);
    setModalError("");
    const maxExistingSet = m.sets.reduce(
      (max, s) => Math.max(max, s.setNumber),
      0,
    );
    const effectiveBestOf = Math.max(m.bestOf || 5, maxExistingSet);
    const initialMode = resolveSetMode(
      effectiveBestOf,
      activeCompetition?.isTeam,
      storedSetMode,
      drawQuery.data?.settings?.bestOf === effectiveBestOf
        ? drawQuery.data.settings.playAllSets
        : undefined,
    );
    setResultSetMode(initialMode);
    const rowCount = Math.min(
      MAX_MATCH_SETS,
      Math.max(getSetModeOption(initialMode).bestOf, maxExistingSet),
    );
    setSideAWinsInput(
      m.status === "COMPLETED" || m.sideASets > 0 ? String(m.sideASets) : "",
    );
    setSideBWinsInput(
      m.status === "COMPLETED" || m.sideBSets > 0 ? String(m.sideBSets) : "",
    );
    setSetRows(
      Array.from({ length: rowCount }, (_, i) => {
        const found = m.sets.find((s) => s.setNumber === i + 1);
        return {
          a: found ? String(found.a) : "",
          b: found ? String(found.b) : "",
        };
      }),
    );
  }

  function updateScores(rows: typeof setRows) {
    setSetRows(rows);
    const winners = rows.map(({ a, b }) =>
      a && b ? setWinner(Number(a), Number(b)) : null,
    );
    setSideAWinsInput(String(winners.filter((winner) => winner === "A").length));
    setSideBWinsInput(String(winners.filter((winner) => winner === "B").length));
  }

  function handleResultSetModeChange(nextMode: SetModeCode) {
    setResultSetMode(nextMode);
    setModalError("");
    const nextRowCount = Math.min(
      MAX_MATCH_SETS,
      getSetModeOption(nextMode).bestOf,
    );
    const rows = Array.from(
      { length: nextRowCount },
      (_, i) => setRows[i] ?? { a: "", b: "" },
    );
    if (setRows.some(({ a, b }) => a || b)) updateScores(rows);
    else setSetRows(rows);
  }

  function handleResetResultForm() {
    setSetRows((rows) => rows.map(() => ({ a: "", b: "" })));
    setSideAWinsInput("");
    setSideBWinsInput("");
    setModalError("");
  }

  async function handleSaveResult(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMatch) return;
    if (!isAdmin) {
      setModalError("관리자(ADMIN) 로그인 후 경기 결과를 입력할 수 있습니다.");
      return;
    }

    const modeOption = getSetModeOption(resultSetMode);
    const bestOf = modeOption.bestOf;
    const isTeamSetMode = modeOption.isTeamSetMode;
    const aWins = Number(sideAWinsInput);
    const bWins = Number(sideBWinsInput);

    if (sideAWinsInput.trim() === "" || sideBWinsInput.trim() === "") {
      const winTarget = Math.floor(bestOf / 2) + 1;
      setModalError(
        isTeamSetMode
          ? `유효한 세트 승수를 입력해주세요 (${modeOption.label}: ${winTarget}선승 또는 총 ${bestOf}세트 합계).`
          : `유효한 세트 승수를 입력해주세요 (${bestOf}전 ${winTarget}선승 기준).`,
      );
      return;
    }

    const winsError = validateMatchSetWins(aWins, bWins, resultSetMode, {
      allowDraw: editingMatch.stage !== "KNOCKOUT",
    });
    if (winsError) {
      setModalError(winsError);
      return;
    }

    const filledForValidation: MatchSet[] = [];
    const payloadSets: SetPointItem[] = [];
    for (let i = 0; i < setRows.length; i++) {
      const ra = setRows[i].a.trim();
      const rb = setRows[i].b.trim();
      if (ra === "" && rb === "") continue;
      if (ra === "" || rb === "") {
        setModalError(`${i + 1}세트 점수를 양쪽 모두 입력해주세요.`);
        return;
      }
      const sa = Number(ra);
      const sb = Number(rb);
      filledForValidation.push({
        setNumber: i + 1,
        sideAScore: sa,
        sideBScore: sb,
      });
      payloadSets.push({
        setNumber: i + 1,
        sideAPoint: sa,
        sideBPoint: sb,
      });
    }

    // 세트별 점수를 하나라도 입력한 경우에는 11점제·듀스 규칙 및 세트 승수 일치 검증
    if (filledForValidation.length > 0) {
      const scored = scoreMatch(filledForValidation, bestOf, {
        allowFullSets: isTeamSetMode,
      });
      if (scored.errors.length > 0) {
        setModalError(scored.errors[0]);
        return;
      }
      if (scored.sideAWins !== aWins || scored.sideBWins !== bWins) {
        setModalError(
          `입력한 세트 승수(${aWins}:${bWins})와 세트별 점수 합산(${scored.sideAWins}:${scored.sideBWins})이 일치하지 않습니다.`,
        );
        return;
      }
    }

    setBusy(true);
    setModalError("");
    setFeedback("");
    try {
      await api(
        `/matches/${editingMatch.matchId}/result`,
        json("PUT", {
          sideASets: aWins,
          sideBSets: bWins,
          sets: payloadSets,
        }),
      );

      await queryClient.invalidateQueries();
      setFeedback(`${editingMatch.matchCode} 경기 결과가 저장되었습니다.`);
      setEditingMatch(null);
    } catch (err) {
      setModalError((err as Error).message || "경기 결과 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `AGOT_경기목록_${activeCompetition?.name || "전체"}.csv`,
      [
        "경기번호",
        "단계",
        "회전/탁구대",
        "선수 A",
        "세트",
        "선수 B",
        "승자",
        "상태",
      ],
      filteredMatches.map((m) => [
        m.matchCode,
        m.stageLabel,
        m.rotationLabel,
        m.sideAName,
        m.status === "COMPLETED" ? `${m.sideASets} : ${m.sideBSets}` : "-",
        m.sideBName,
        resultSideLabel(m.winnerName, activeCompetition?.isTeam),
        m.status === "COMPLETED" ? "완료" : "대기",
      ]),
    );
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>경기 진행 및 기록</h1>
          <p>경기별 세트 스코어를 등록하고 승자와 본선 진출을 자동 반영합니다.</p>
        </div>
        <div className="agot-header-actions agot-no-print">
          <button
            type="button"
            className="agot-btn"
            onClick={handleExportCsv}
            disabled={!filteredMatches.length}
          >
            CSV 내보내기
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

        {isLoadingMatches ? (
          <section className="agot-card">
            <div className="empty" role="status">
              <span className="spinner" />
              경기 목록을 불러오는 중입니다…
            </div>
          </section>
        ) : matchesQuery.error ? (
          <section className="agot-card">
            <div className="empty" role="alert">
              <strong>경기 목록을 불러오지 못했습니다</strong>
              <p>{matchesQuery.error.message}</p>
              <button
                type="button"
                className="agot-btn"
                onClick={() => {
                  void drawQuery.refetch();
                  void matchesQuery.refetch();
                }}
              >
                다시 시도
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* 요약 카드 4개 */}
            <div className="agot-stat-grid">
              <div className="agot-stat-card">
                <div className="agot-stat-top">
                  <span>전체 경기</span>
                  <span className="agot-stat-icon">
                    <PlayCircle size={15} />
                  </span>
                </div>
                <div className="agot-stat-value">{stats.total}</div>
                <div className="agot-stat-sub">경기</div>
              </div>

              <div className="agot-stat-card">
                <div className="agot-stat-top">
                  <span>완료 경기</span>
                  <span className="agot-stat-icon">
                    <CheckCircle2 size={15} />
                  </span>
                </div>
                <div className="agot-stat-value">{stats.completed}</div>
                <div className="agot-stat-sub">경기</div>
              </div>

              <div className="agot-stat-card">
                <div className="agot-stat-top">
                  <span>미완료 경기</span>
                  <span className="agot-stat-icon">
                    <Clock size={15} />
                  </span>
                </div>
                <div className="agot-stat-value">{stats.pending}</div>
                <div className="agot-stat-sub">경기</div>
              </div>

              <div className="agot-stat-card">
                <div className="agot-stat-top">
                  <span>진행률</span>
                  <span className="agot-stat-icon">
                    <TrendingUp size={15} />
                  </span>
                </div>
                <div className="agot-stat-value">{stats.rate}%</div>
                <div className="agot-stat-sub">부전승 제외</div>
              </div>
            </div>

            {/* 경기 목록 */}
            <section className="agot-card">
              <div className="agot-card-header">
                <div className="flex items-center gap-2">
                  <h2>경기 목록 {filteredMatches.length}경기</h2>
                  {isRefreshingMatches && (
                    <span
                      className="muted inline-flex items-center gap-1.5"
                      role="status"
                      style={{ fontSize: 12 }}
                    >
                      <span
                        className="spinner"
                        style={{ width: 12, height: 12, borderWidth: 2 }}
                      />
                      불러오는 중…
                    </span>
                  )}
                </div>
              </div>

              <div className="agot-select-grid agot-no-print" style={{ marginBottom: 16 }}>
                <div className="field">
                  <label htmlFor="match-stage-filter">경기 상태 / 단계</label>
                  <select
                    id="match-stage-filter"
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                  >
                    <option value="ALL">전체</option>
                    <option value="PENDING">대기</option>
                    <option value="COMPLETED">완료</option>
                    <option value="GROUP">예선 조별리그</option>
                    <option value="KNOCKOUT">본선 토너먼트</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="match-group-filter">조</label>
                  <select
                    id="match-group-filter"
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                  >
                    <option value="ALL">전체</option>
                    {groupOptions.map((g) => (
                      <option key={g.groupId} value={g.groupId}>
                        {g.groupName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredMatches.length === 0 ? (
                <div className="agot-notice-box">
                  조회된 경기가 없습니다. 먼저 <strong>조 편성 및 대진표</strong> 화면에서
                  대진표를 생성해주세요.
                </div>
              ) : (
                <div className="agot-table-wrap">
                  <table className="agot-table">
                    <thead>
                      <tr>
                        <th>경기번호</th>
                        <th>단계</th>
                        <th>회전 / 탁구대</th>
                        <th>선수 A</th>
                        <th>세트</th>
                        <th>선수 B</th>
                        <th>승자</th>
                        <th>상태</th>
                        <th className="agot-no-print">기록</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagination.pageItems.map((m) => {
                        const isDone = m.status === "COMPLETED";
                        return (
                          <tr key={m.matchId}>
                            <td>{m.matchCode}</td>
                            <td>{m.stageLabel}</td>
                            <td>{m.rotationLabel}</td>
                            <td>
                              <strong>{m.sideAName}</strong>
                            </td>
                            <td>
                              <strong>
                                {isDone ? `${m.sideASets} : ${m.sideBSets}` : "-"}
                              </strong>
                            </td>
                            <td>
                              <strong>{m.sideBName}</strong>
                            </td>
                            <td>
                              {resultSideLabel(
                                m.winnerName,
                                activeCompetition?.isTeam,
                              )}
                            </td>
                            <td>
                              <span
                                className={`agot-pill ${isDone ? "teal" : "amber"}`}
                              >
                                {isDone ? "완료" : "대기"}
                              </span>
                            </td>
                            <td className="agot-no-print">
                              {!m.isBye && (
                                <button
                                  type="button"
                                  className={`agot-btn sm ${
                                    isDone ? "" : "primary"
                                  }`}
                                  onClick={() => openResultModal(m)}
                                >
                                  {isDone ? "수정" : "입력"}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <AgotPagination
                page={pagination.page}
                pageSize={pagination.pageSize}
                totalItems={pagination.totalItems}
                totalPages={pagination.totalPages}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                ariaLabel="경기 목록 페이지 이동"
              />
            </section>
          </>
        )}
      </QueryState>

      {/* 경기 결과 입력 모달 */}
      {editingMatch && (
        <Modal
          titleId="agot-match-result-title"
          wide
          onClose={() => setEditingMatch(null)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-match-result-title">경기 결과 입력</h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              onClick={() => setEditingMatch(null)}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSaveResult}>
            <div className="agot-notice-box" style={{ marginTop: 0, marginBottom: 14 }}>
              <strong>
                {editingMatch.sideAName} vs {editingMatch.sideBName}
              </strong>{" "}
              · {getSetModeOption(resultSetMode).label}
            </div>

            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="res-set-mode">세트 방식 / 입력 세트 수</label>
              <select
                id="res-set-mode"
                value={resultSetMode}
                onChange={(e) =>
                  handleResultSetModeChange(e.target.value as SetModeCode)
                }
              >
                {SET_MODE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label} ({option.bestOf}세트)
                  </option>
                ))}
              </select>
            </div>

            <p className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
              세트별 점수를 입력하면 아래에 승수가 자동으로 집계됩니다. 진행한 모든 세트를
              입력하거나 승수만 직접 입력하세요. (11점제, 듀스 시 2점 차)
            </p>

            <div className="agot-table-wrap">
              <table className="agot-table">
                <thead>
                  <tr>
                    <th>세트</th>
                    <th>{editingMatch.sideAName}</th>
                    <th>{editingMatch.sideBName}</th>
                  </tr>
                </thead>
                <tbody>
                  {setRows.map((row, idx) => (
                    <tr key={idx}>
                      <td>
                        <strong>{idx + 1}세트</strong>
                      </td>
                      <td>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          placeholder="-"
                          value={row.a}
                          onChange={(e) => {
                            const next = [...setRows];
                            next[idx] = { ...next[idx], a: e.target.value };
                            updateScores(next);
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          placeholder="-"
                          value={row.b}
                          onChange={(e) => {
                            const next = [...setRows];
                            next[idx] = { ...next[idx], b: e.target.value };
                            updateScores(next);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="agot-select-grid" style={{ marginTop: 14 }}>
              <div className="field">
                <label htmlFor="res-a-wins">
                  {resultSideLabel(
                    editingMatch.sideAName,
                    activeCompetition?.isTeam,
                  )}{" "}
                  세트 승수 *
                </label>
                <input
                  id="res-a-wins"
                  type="number"
                  min={0}
                  max={getSetModeOption(resultSetMode).bestOf}
                  required
                  value={sideAWinsInput}
                  onChange={(e) => setSideAWinsInput(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-b-wins">
                  {resultSideLabel(
                    editingMatch.sideBName,
                    activeCompetition?.isTeam,
                  )}{" "}
                  세트 승수 *
                </label>
                <input
                  id="res-b-wins"
                  type="number"
                  min={0}
                  max={getSetModeOption(resultSetMode).bestOf}
                  required
                  value={sideBWinsInput}
                  onChange={(e) => setSideBWinsInput(e.target.value)}
                />
              </div>
            </div>

            {modalError && (
              <p className="alert" role="alert">
                {modalError}
              </p>
            )}

            <div className="agot-modal-footer">
              <button
                type="button"
                className="agot-btn"
                onClick={handleResetResultForm}
                disabled={busy}
              >
                초기화
              </button>
              <button
                type="button"
                className="agot-btn"
                onClick={() => setEditingMatch(null)}
              >
                취소
              </button>
              <button type="submit" className="agot-btn primary" disabled={busy}>
                {busy ? "저장 중…" : "저장"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
