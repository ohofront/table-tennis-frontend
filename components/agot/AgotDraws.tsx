"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/hooks/useApi";
import { ApiError, api, json } from "@/lib/api";
import { useActiveTournament } from "@/store/agot";
import type { DrawFormatCode, DrawResponse } from "@/lib/agotData";
import { TournamentCompetitionBar } from "@/components/agot/TournamentCompetitionBar";
import { QueryState } from "@/components/common/QueryState";
import { useAuth } from "@/store/auth";

export function AgotDraws() {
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
  const drawPath = compId ? `/competitions/${compId}/draw` : "";
  const drawQuery = useApi<DrawResponse>(drawPath, Boolean(compId));
  const draw = drawQuery.data;

  const [format, setFormat] = useState<DrawFormatCode>("GROUP_THEN_KNOCKOUT");
  const [groupCount, setGroupCount] = useState(2);
  const [qualifyCount, setQualifyCount] = useState(2);
  const [bestOf, setBestOf] = useState(5);
  const [tableCount, setTableCount] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const s = draw?.settings;
    if (!s) return;
    if (
      s.format === "GROUP_THEN_KNOCKOUT" ||
      s.format === "ROUND_ROBIN" ||
      s.format === "SINGLE_ELIMINATION"
    ) {
      setFormat(s.format);
    }
    if (s.groupCount) setGroupCount(s.groupCount);
    if (s.qualifyPerGroup) setQualifyCount(s.qualifyPerGroup);
    if (s.bestOf) setBestOf(s.bestOf);
    if (s.tableCount) setTableCount(s.tableCount);
  }, [compId, draw?.settings]);

  async function executeGenerate(force = false) {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진표를 생성할 수 있습니다.");
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api<DrawResponse>(
        `/competitions/${compId}/draw`,
        json("POST", {
          format,
          groupCount: Math.max(1, groupCount),
          qualifyPerGroup: Math.max(1, qualifyCount),
          bestOf,
          tableCount: Math.max(1, tableCount),
          spreadSameClub: true,
          regenerate: true,
          force,
        }),
      );
      await queryClient.invalidateQueries();
      setFeedback("조 편성 및 대진표가 생성되었습니다.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && !force) {
        setBusy(false);
        if (
          confirm(
            `${err.message}\n\n기존 경기 결과를 삭제하고 대진표를 다시 생성하시겠습니까?`,
          )
        ) {
          await executeGenerate(true);
        }
        return;
      }
      setError((err as Error).message || "대진표 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function executeReset(force = false) {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진을 초기화할 수 있습니다.");
      return;
    }
    if (!force && !confirm("기존 조 편성과 생성된 경기를 모두 초기화하시겠습니까?")) {
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api(
        `/competitions/${compId}/draw?force=${force ? "true" : "false"}`,
        json("DELETE"),
      );
      await queryClient.invalidateQueries();
      setFeedback("대진 초기화가 완료되었습니다.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && !force) {
        setBusy(false);
        if (
          confirm(
            `${err.message}\n\n입력된 경기 결과까지 모두 삭제하고 강제 초기화하시겠습니까?`,
          )
        ) {
          await executeReset(true);
        }
        return;
      }
      setError((err as Error).message || "대진 초기화에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const groups = draw?.groups ?? [];
  const knockout = draw?.knockout ?? [];
  const attendedEntryCount = draw?.attendedEntryCount ?? 0;

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>조 편성 및 대진표</h1>
          <p>
            경기 방식, 조 수, 진출 순위 및 탁구대를 설정하여 대진표를 생성합니다.
          </p>
        </div>
        <div className="agot-header-actions agot-no-print">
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
      {error && (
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

        {/* 대진 생성 설정 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>대진 생성 설정</h2>
          </div>

          <div className="agot-notice-box" style={{ marginTop: 0, marginBottom: 16 }}>
            출석 확인된 참가팀만 포함됩니다. 생성한 후 참가자 변경은 대진 초기화가 필요합니다.
          </div>

          <div className="agot-select-grid3" style={{ marginBottom: 14 }}>
            <div className="field">
              <label htmlFor="draw-format">경기 방식</label>
              <select
                id="draw-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as DrawFormatCode)}
              >
                <option value="GROUP_THEN_KNOCKOUT">조별리그 + 토너먼트</option>
                <option value="ROUND_ROBIN">풀리그</option>
                <option value="SINGLE_ELIMINATION">단일 토너먼트</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="draw-groups">조 수</label>
              <input
                id="draw-groups"
                type="number"
                min={1}
                max={256}
                disabled={format !== "GROUP_THEN_KNOCKOUT"}
                value={groupCount}
                onChange={(e) => setGroupCount(Number(e.target.value) || 1)}
              />
            </div>

            <div className="field">
              <label htmlFor="draw-qualify">
                조별 본선 진출팀 / 풀리그 상위 진출
              </label>
              <input
                id="draw-qualify"
                type="number"
                min={1}
                max={64}
                disabled={format === "SINGLE_ELIMINATION"}
                value={qualifyCount}
                onChange={(e) => setQualifyCount(Number(e.target.value) || 1)}
              />
            </div>
          </div>

          <div className="agot-select-grid3" style={{ marginBottom: 18 }}>
            <div className="field">
              <label htmlFor="draw-bestof">세트 방식</label>
              <select
                id="draw-bestof"
                value={bestOf}
                onChange={(e) => setBestOf(Number(e.target.value))}
              >
                <option value={5}>5전 3선승</option>
                <option value={3}>3전 2선승</option>
                <option value={7}>7전 4선승</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="draw-tables">탁구대 수</label>
              <input
                id="draw-tables"
                type="number"
                min={1}
                max={128}
                value={tableCount}
                onChange={(e) => setTableCount(Number(e.target.value) || 1)}
              />
            </div>

            <div className="field">
              <span>출석 확인 팀</span>
              <div
                style={{
                  minHeight: 43,
                  display: "flex",
                  alignItems: "center",
                  fontSize: 20,
                  fontWeight: 800,
                  color: "#0f766e",
                }}
              >
                {attendedEntryCount}팀
              </div>
            </div>
          </div>

          <div className="agot-row-actions agot-no-print">
            <button
              type="button"
              className="agot-btn primary"
              disabled={!activeCompetition || busy}
              onClick={() => void executeGenerate(false)}
            >
              {busy ? "처리 중…" : "대진표 다시 생성"}
            </button>
            <button
              type="button"
              className="agot-btn danger-outline"
              disabled={!activeCompetition || !draw?.hasDraw || busy}
              onClick={() => void executeReset(false)}
            >
              대진 초기화
            </button>
            <Link href="/match-records" className="agot-btn">
              예선 경기 기록
            </Link>
          </div>
        </section>

        {/* 조 편성 결과 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>조 편성 결과</h2>
            {draw?.hasDraw && (
              <span className="agot-pill teal">대진 생성 완료</span>
            )}
          </div>

          {groups.length === 0 ? (
            <div className="agot-notice-box">
              {draw?.hasDraw && format === "SINGLE_ELIMINATION"
                ? "단일 토너먼트 방식으로 생성되어 조 편성 없이 아래 본선 대진이 진행됩니다."
                : "아직 생성된 조 편성 결과가 없습니다. 위에서 설정을 확인한 뒤 대진표 다시 생성 버튼을 눌러주세요."}
            </div>
          ) : (
            <div className="agot-group-grid">
              {groups.map((g) => (
                <div className="agot-group-box" key={g.groupId}>
                  <div className="agot-group-box-head">
                    <h3>{g.groupName}</h3>
                    <span className="agot-pill teal">
                      {g.entries.length}팀
                    </span>
                  </div>
                  {g.entries.length === 0 ? (
                    <p className="muted">배정된 팀이 없습니다.</p>
                  ) : (
                    <ol className="agot-group-list">
                      {g.entries.map((entry, i) => (
                        <li key={entry.entryId}>
                          <span className="agot-slot-num">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <strong>{entry.displayName}</strong>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 본선 토너먼트 대진 미리보기 */}
        {knockout.length > 0 && (
          <section className="agot-card">
            <div className="agot-card-header">
              <h2>본선 토너먼트 대진</h2>
            </div>
            <div className="bracket" style={{ padding: "8px 4px" }}>
              {knockout.map((round) => (
                <div className="bracket-round" key={round.round}>
                  <h3 style={{ fontSize: 13, fontWeight: 800, color: "#0f766e" }}>
                    {round.roundLabel || `${round.round}라운드`}
                  </h3>
                  {round.matches.map((m) => {
                    const raw = m as unknown as Record<string, unknown>;
                    return (
                      <div
                        className="bracket-match"
                        key={String(m.matchId ?? raw.matchCode)}
                      >
                        <small style={{ color: "#64748b", fontWeight: 700 }}>
                          {String(raw.matchCode ?? "")}
                        </small>
                        <span>
                          <strong>{String(raw.sideAName ?? "미정")}</strong>
                        </span>
                        <span>
                          <strong>{String(raw.sideBName ?? "미정")}</strong>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
        )}
      </QueryState>
    </div>
  );
}
