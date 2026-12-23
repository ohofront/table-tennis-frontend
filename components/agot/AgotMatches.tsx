"use client";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  PlayCircle,
  CheckCircle2,
  Clock,
  TrendingUp,
} from "lucide-react";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { Group, Match, MatchSet, Player } from "@/lib/types";
import { scoreMatch } from "@/lib/scoring";
import { useActiveTournament } from "@/store/agot";
import {
  downloadCsv,
  normalizeAgotMatch,
  type NormalizedAgotMatch,
} from "@/lib/agotData";
import { normalizePlayer } from "@/components/screens/Players";
import {
  PendingApiBanner,
  TournamentCompetitionBar,
} from "@/components/agot/TournamentCompetitionBar";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { useAuth } from "@/store/auth";

export function AgotMatches() {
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
  const usersQuery = useList<Player>("/users");
  const groupsQuery = useList<Group>(
    `/competitions/${compId}/groups`,
    Boolean(compId),
  );
  const matchesQuery = useList<Match>(
    `/competitions/${compId}/matches`,
    Boolean(compId),
  );

  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [editingMatch, setEditingMatch] = useState<NormalizedAgotMatch | null>(
    null,
  );
  const [sideAWinsInput, setSideAWinsInput] = useState<string>("");
  const [sideBWinsInput, setSideBWinsInput] = useState<string>("");
  const [setRows, setSetRows] = useState<{ a: string; b: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [feedback, setFeedback] = useState("");

  const usersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const u of usersQuery.data ?? []) {
      const norm = normalizePlayer(u);
      map.set(norm.userId, norm);
    }
    return map;
  }, [usersQuery.data]);

  const groupsById = useMemo(() => {
    const map = new Map<string, Group>();
    (groupsQuery.data ?? []).forEach((g, idx) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? "");
      const name = String(
        g.name || raw.groupName || `${String.fromCharCode(65 + idx)}조`,
      );
      if (gid) map.set(gid, { ...g, groupId: gid, name });
    });
    return map;
  }, [groupsQuery.data]);

  const allMatches = useMemo(() => {
    const defaultBestOf = activeCompetition?.bestOf || 5;
    return (matchesQuery.data ?? []).map((m, idx) =>
      normalizeAgotMatch(m, idx, usersById, groupsById, defaultBestOf),
    );
  }, [matchesQuery.data, usersById, groupsById, activeCompetition]);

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
      if (stageFilter === "GROUP" && !m.isGroupStage) return false;
      if (stageFilter === "KNOCKOUT" && m.isGroupStage) return false;
      if (groupFilter !== "ALL" && m.groupId !== groupFilter) return false;
      return true;
    });
  }, [allMatches, stageFilter, groupFilter]);

  function openResultModal(m: NormalizedAgotMatch) {
    setEditingMatch(m);
    setModalError("");
    const bestOf = m.bestOf || 5;
    setSideAWinsInput(
      m.status === "COMPLETED" || m.sideASets > 0 ? String(m.sideASets) : "",
    );
    setSideBWinsInput(
      m.status === "COMPLETED" || m.sideBSets > 0 ? String(m.sideBSets) : "",
    );
    setSetRows(
      Array.from({ length: bestOf }, (_, i) => {
        const found = m.sets.find((s) => s.setNumber === i + 1);
        return {
          a: found ? String(found.a) : "",
          b: found ? String(found.b) : "",
        };
      }),
    );
  }

  function autoFillStandardSetScores() {
    if (!editingMatch) return;
    const bestOf = editingMatch.bestOf || 5;
    const target = Math.floor(bestOf / 2) + 1;
    const aWins = Number(sideAWinsInput);
    const bWins = Number(sideBWinsInput);
    if (
      !Number.isInteger(aWins) ||
      !Number.isInteger(bWins) ||
      aWins < 0 ||
      bWins < 0 ||
      !(
        (aWins === target && bWins < target) ||
        (bWins === target && aWins < target)
      )
    ) {
      setModalError(
        `먼저 A/B 세트 승수를 정확히 입력해주세요 (${bestOf}전 ${target}선승).`,
      );
      return;
    }
    setModalError("");
    const next: { a: string; b: string }[] = [];
    let remA = aWins;
    let remB = bWins;
    for (let i = 0; i < bestOf; i++) {
      if (aWins === target) {
        // 승자가 마지막 세트를 가져가도록 배치
        if (remB > 0 && remA > 1) {
          next.push({ a: "11", b: "7" });
          remA--;
        } else if (remB > 0) {
          next.push({ a: "7", b: "11" });
          remB--;
        } else if (remA > 0) {
          next.push({ a: "11", b: "7" });
          remA--;
        } else {
          next.push({ a: "", b: "" });
        }
      } else {
        if (remA > 0 && remB > 1) {
          next.push({ a: "7", b: "11" });
          remB--;
        } else if (remA > 0) {
          next.push({ a: "11", b: "7" });
          remA--;
        } else if (remB > 0) {
          next.push({ a: "7", b: "11" });
          remB--;
        } else {
          next.push({ a: "", b: "" });
        }
      }
    }
    setSetRows(next);
  }

  async function handleSaveResult(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMatch) return;
    if (!isAdmin) {
      setModalError("관리자(ADMIN) 로그인 후 경기 결과를 입력할 수 있습니다.");
      return;
    }

    const bestOf = editingMatch.bestOf || 5;
    const winTarget = Math.floor(bestOf / 2) + 1;
    const aWins = Number(sideAWinsInput);
    const bWins = Number(sideBWinsInput);

    if (
      sideAWinsInput.trim() === "" ||
      sideBWinsInput.trim() === "" ||
      !Number.isInteger(aWins) ||
      !Number.isInteger(bWins) ||
      !(
        (aWins === winTarget && bWins >= 0 && bWins < winTarget) ||
        (bWins === winTarget && aWins >= 0 && aWins < winTarget)
      )
    ) {
      setModalError(
        `유효한 세트 승수를 입력해주세요 (${bestOf}전 ${winTarget}선승 기준).`,
      );
      return;
    }

    const filledSets: MatchSet[] = [];
    for (let i = 0; i < setRows.length; i++) {
      const ra = setRows[i].a.trim();
      const rb = setRows[i].b.trim();
      if (ra === "" && rb === "") continue;
      if (ra === "" || rb === "") {
        setModalError(`${i + 1}세트 점수를 양쪽 모두 입력해주세요.`);
        return;
      }
      filledSets.push({
        setNumber: i + 1,
        sideAScore: Number(ra),
        sideBScore: Number(rb),
      });
    }

    if (filledSets.length === 0) {
      setModalError(
        "현재 백엔드 API는 세트별 점수가 필요합니다. 아래 '세트 승수 기준 기본 점수 채우기' 버튼을 누르거나 세트별 점수를 입력해주세요.",
      );
      return;
    }

    const scored = scoreMatch(filledSets, bestOf);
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

    setBusy(true);
    setModalError("");
    setFeedback("");
    try {
      const existingByNum = new Map(
        editingMatch.sets.map((s) => [s.setNumber, s]),
      );
      const toCreate: {
        setNumber: number;
        sideAPoint: number;
        sideBPoint: number;
      }[] = [];

      for (const s of filledSets) {
        const old = existingByNum.get(s.setNumber);
        if (old?.setId) {
          await api(
            `/matches/${editingMatch.matchId}/sets/${old.setId}`,
            json("PUT", {
              setNumber: s.setNumber,
              sideAPoint: s.sideAScore,
              sideBPoint: s.sideBScore,
            }),
          );
        } else {
          toCreate.push({
            setNumber: s.setNumber,
            sideAPoint: s.sideAScore,
            sideBPoint: s.sideBScore,
          });
        }
      }

      if (toCreate.length > 0) {
        await api(
          `/matches/${editingMatch.matchId}/sets`,
          json("POST", { sets: toCreate }),
        );
      }

      await api(
        `/matches/${editingMatch.matchId}/finalize`,
        json("POST"),
      ).catch(() => {});

      await queryClient.invalidateQueries({
        queryKey: [`/competitions/${compId}/matches`],
      });
      await queryClient.invalidateQueries({ queryKey: ["/tournaments"] });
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
      ["경기번호", "단계", "회전/탁구대", "선수 A", "세트", "선수 B", "승자", "상태"],
      filteredMatches.map((m) => [
        m.matchCode,
        m.stageLabel,
        m.rotationLabel,
        m.sideAName,
        m.status === "COMPLETED" ? `${m.sideASets} : ${m.sideBSets}` : "-",
        m.sideBName,
        m.winnerName,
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

      <PendingApiBanner
        endpoint="PUT /api/v1/matches/{matchId}/result"
        description="세트별 점수 저장(POST /matches/{id}/sets) 및 경기 확정(/finalize)은 연동되어 있으며, 세트 승수 단독 입력 전용 API는 백엔드 추가 예정입니다."
      />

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
            <h2>경기 목록 {filteredMatches.length}경기</h2>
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
                {Array.from(groupsById.values()).map((g) => (
                  <option key={g.groupId} value={g.groupId}>
                    {g.name}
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
                  {filteredMatches.map((m) => {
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
                        <td>{m.winnerName}</td>
                        <td>
                          <span
                            className={`agot-pill ${isDone ? "teal" : "amber"}`}
                          >
                            {isDone ? "완료" : "대기"}
                          </span>
                        </td>
                        <td className="agot-no-print">
                          <button
                            type="button"
                            className={`agot-btn sm ${isDone ? "" : "primary"}`}
                            onClick={() => openResultModal(m)}
                          >
                            {isDone ? "수정" : "입력"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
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
              · {editingMatch.bestOf}전 {Math.floor(editingMatch.bestOf / 2) + 1}
              선승
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="res-a-wins">A 세트 승수 *</label>
                <input
                  id="res-a-wins"
                  type="number"
                  min={0}
                  max={editingMatch.bestOf}
                  required
                  value={sideAWinsInput}
                  onChange={(e) => setSideAWinsInput(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-b-wins">B 세트 승수 *</label>
                <input
                  id="res-b-wins"
                  type="number"
                  min={0}
                  max={editingMatch.bestOf}
                  required
                  value={sideBWinsInput}
                  onChange={(e) => setSideBWinsInput(e.target.value)}
                />
              </div>
            </div>

            <div
              className="flex items-center justify-between gap-2 flex-wrap"
              style={{ marginBottom: 10 }}
            >
              <p className="muted" style={{ fontSize: 12 }}>
                세트별 점수를 입력할 경우 진행한 모든 세트를 적어야 합니다 (11점제,
                10:10 이후 듀스 2점 차).
              </p>
              <button
                type="button"
                className="agot-btn sm"
                onClick={autoFillStandardSetScores}
              >
                세트 승수 기준 기본 점수(11:7) 채우기
              </button>
            </div>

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
                            setSetRows(next);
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
                            setSetRows(next);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
