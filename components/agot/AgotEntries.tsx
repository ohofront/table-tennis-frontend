"use client";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { Player } from "@/lib/types";
import { useActiveTournament } from "@/store/agot";
import {
  EVENT_CRITERIA,
  findCriterionByName,
  normalizeAgotParticipant,
  rankingToDivisionLabel,
} from "@/lib/agotData";
import { normalizePlayer } from "@/components/screens/Players";
import {
  PendingApiBanner,
  TournamentCompetitionBar,
} from "@/components/agot/TournamentCompetitionBar";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { useAuth } from "@/store/auth";

export function AgotEntries() {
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

  const usersQuery = useList<Player>("/users");
  const participantsPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants`
    : "";
  const participantsQuery = useList<Record<string, unknown>>(
    participantsPath,
    Boolean(activeTournament),
  );

  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [selectedCriterionId, setSelectedCriterionId] = useState<number>(
    EVENT_CRITERIA[0].id,
  );
  const [isAddPlayerOpen, setIsAddPlayerOpen] = useState(false);
  const [playerKeyword, setPlayerKeyword] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const usersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const u of usersQuery.data ?? []) {
      const norm = normalizePlayer(u);
      map.set(norm.userId, norm);
    }
    return map;
  }, [usersQuery.data]);

  const allParticipants = useMemo(
    () =>
      (participantsQuery.data ?? []).map((p) =>
        normalizeAgotParticipant(p, usersById),
      ),
    [participantsQuery.data, usersById],
  );

  const entries = useMemo(() => {
    if (!activeCompetition) return [];
    return allParticipants.filter(
      (p) => !p.divisionField || p.divisionField === activeCompetition.name,
    );
  }, [allParticipants, activeCompetition]);

  const attendedCount = useMemo(
    () => entries.filter((e) => !e.notes.includes("[미출석]")).length,
    [entries],
  );

  const activeCriterion = findCriterionByName(activeCompetition?.name);

  async function handleAddCompetition(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTournament) {
      setError("먼저 대회를 등록하고 선택해주세요.");
      return;
    }
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 운영 종목을 추가할 수 있습니다.");
      return;
    }
    const criterion =
      EVENT_CRITERIA.find((c) => c.id === selectedCriterionId) ??
      EVENT_CRITERIA[0];

    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const created = await api<{ id?: number | string; competitionId?: number | string }>(
        `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions`,
        json("POST", {
          competitionName: criterion.name,
          competitionType: "GROUP_STAGE",
          matchFormat: criterion.matchFormat,
          competitionOrder: competitions.length + 1,
          hasGroups: "Y",
          playersPerGroup: 5,
          description: criterion.description,
          status: "SCHEDULED",
        }),
      );
      await queryClient.invalidateQueries({
        queryKey: [
          `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions`,
        ],
      });
      const newId = created?.competitionId ?? created?.id;
      if (newId) selectCompetition(String(newId));
      setFeedback(`'${criterion.name}' 종목이 추가되었습니다.`);
      setIsAddEventOpen(false);
    } catch (err) {
      setError((err as Error).message || "운영 종목 추가에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCompetition() {
    if (!activeTournament || !activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 종목을 삭제할 수 있습니다.");
      return;
    }
    if (!confirm(`'${activeCompetition.name}' 종목을 삭제하시겠습니까?`)) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api(
        `/competitions/${activeCompetition.competitionId}`,
        json("DELETE"),
      );
      await queryClient.invalidateQueries({
        queryKey: [
          `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions`,
        ],
      });
      setFeedback(`'${activeCompetition.name}' 종목이 삭제되었습니다.`);
    } catch (err) {
      setError((err as Error).message || "종목 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddParticipants(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTournament || !activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 참가자를 추가할 수 있습니다.");
      return;
    }
    if (!selectedUserIds.length) {
      setError("추가할 선수를 1명 이상 선택해주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      for (const uid of selectedUserIds) {
        await api(
          `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants`,
          json("POST", {
            userId: Number(uid),
            division: activeCompetition.name,
            status: "ACTIVE",
          }),
        );
      }
      await queryClient.invalidateQueries({ queryKey: [participantsPath] });
      setFeedback(`${selectedUserIds.length}명의 참가자가 등록되었습니다.`);
      setSelectedUserIds([]);
      setIsAddPlayerOpen(false);
    } catch (err) {
      setError((err as Error).message || "참가자 추가에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAttendance(
    participantId: string,
    userId: string,
    currentNotes: string,
    divisionField: string,
  ) {
    if (!activeTournament || !isAdmin) return;
    const isCurrentlyAttended = !currentNotes.includes("[미출석]");
    const nextNotes = isCurrentlyAttended
      ? `${currentNotes.replace(/\[미출석\]/g, "").trim()} [미출석]`.trim()
      : currentNotes.replace(/\[미출석\]/g, "").trim();

    try {
      await api(
        `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants/${participantId}`,
        json("PUT", {
          userId: Number(userId),
          division: divisionField || activeCompetition?.name || undefined,
          notes: nextNotes || undefined,
          status: "ACTIVE",
        }),
      );
      await queryClient.invalidateQueries({ queryKey: [participantsPath] });
    } catch (err) {
      setError((err as Error).message || "출석 상태 변경에 실패했습니다.");
    }
  }

  async function handleRemoveParticipant(participantId: string, name: string) {
    if (!activeTournament) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 참가자를 삭제할 수 있습니다.");
      return;
    }
    if (!confirm(`'${name}' 참가자를 목록에서 삭제하시겠습니까?`)) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants/${participantId}`,
        json("DELETE"),
      );
      await queryClient.invalidateQueries({ queryKey: [participantsPath] });
      setFeedback(`'${name}' 참가자가 삭제되었습니다.`);
    } catch (err) {
      setError((err as Error).message || "참가자 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const candidateUsers = useMemo(() => {
    const existingIds = new Set(entries.map((e) => e.userId));
    const kw = playerKeyword.trim().toLowerCase();
    return (usersQuery.data ?? [])
      .map((u) => {
        const raw = u as unknown as Record<string, unknown>;
        const norm = normalizePlayer(u);
        return {
          ...norm,
          divisionLabel: rankingToDivisionLabel(
            typeof raw.openRanking === "number" ? raw.openRanking : undefined,
            norm.openDivision,
          ),
        };
      })
      .filter((u) => !existingIds.has(u.userId))
      .filter(
        (u) =>
          !kw ||
          u.name.toLowerCase().includes(kw) ||
          u.club.toLowerCase().includes(kw),
      );
  }, [usersQuery.data, entries, playerKeyword]);

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>종목별 참가 등록</h1>
          <p>종목을 추가하고 선수 또는 복식팀을 배정합니다.</p>
        </div>
        <div className="agot-header-actions">
          <button
            type="button"
            className="agot-btn primary"
            disabled={!activeTournament}
            onClick={() => {
              setError("");
              setIsAddEventOpen(true);
            }}
          >
            <Plus size={16} /> 종목 추가
          </button>
        </div>
      </div>

      <PendingApiBanner
        endpoint="GET·POST·PATCH /api/v1/competitions/{id}/entries"
        description="종목 추가/삭제 및 참가자 배정(division 기준)은 연동되어 있으며, 복식 2인 페어 엔트리·자동 자격 검증 전용 API는 백엔드 추가 예정입니다."
      />

      {feedback && (
        <div className="agot-notice-box" role="status" style={{ marginBottom: 14 }}>
          {feedback}
        </div>
      )}
      {error && !isAddEventOpen && !isAddPlayerOpen && (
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
        >
          {activeCompetition && (
            <>
              <div className="agot-notice-box">
                {activeCompetition.description ||
                  activeCriterion?.description ||
                  "선택된 운영 종목의 참가 선수를 관리합니다."}
              </div>
              <div className="agot-pill-row">
                <span className="agot-pill">
                  {activeCompetition.categoryLabel}
                </span>
                <span className="agot-pill teal">{entries.length}팀 등록</span>
                <span className="agot-pill blue">
                  {attendedCount}팀 출석
                </span>
              </div>
            </>
          )}
        </TournamentCompetitionBar>

        <section className="agot-card">
          <div className="agot-card-header">
            <h2>참가 선수 / 팀 {entries.length}팀</h2>
            <div className="agot-row-actions">
              <button
                type="button"
                className="agot-btn primary sm"
                disabled={!activeCompetition}
                onClick={() => {
                  setError("");
                  setSelectedUserIds([]);
                  setIsAddPlayerOpen(true);
                }}
              >
                + 참가자 추가
              </button>
              <button
                type="button"
                className="agot-btn danger-outline sm"
                disabled={!activeCompetition || busy}
                onClick={() => void handleDeleteCompetition()}
              >
                종목 삭제
              </button>
            </div>
          </div>

          {!activeCompetition ? (
            <div className="agot-notice-box">
              우측 상단의 <strong>+ 종목 추가</strong> 버튼을 눌러 대회 운영 종목을 먼저
              추가해주세요.
            </div>
          ) : entries.length === 0 ? (
            <div className="agot-notice-box">
              이 종목에 등록된 참가자가 없습니다. <strong>+ 참가자 추가</strong> 버튼으로
              선수를 배정하세요.
            </div>
          ) : (
            <div className="agot-table-wrap">
              <table className="agot-table">
                <thead>
                  <tr>
                    <th>번호</th>
                    <th>선수 / 팀</th>
                    <th>부수</th>
                    <th>소속</th>
                    <th>자격 확인</th>
                    <th>출석</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, index) => {
                    const attended = !entry.notes.includes("[미출석]");
                    return (
                      <tr key={entry.participantId}>
                        <td>{index + 1}</td>
                        <td>
                          <strong>{entry.name}</strong>
                        </td>
                        <td>{entry.divisionLabel}</td>
                        <td>{entry.club}</td>
                        <td>
                          <span className="agot-pill teal">확인</span>
                        </td>
                        <td>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold">
                            <input
                              type="checkbox"
                              checked={attended}
                              disabled={!isAdmin}
                              style={{ width: 15, height: 15, accentColor: "#0f766e" }}
                              onChange={() =>
                                void handleToggleAttendance(
                                  entry.participantId,
                                  entry.userId,
                                  entry.notes,
                                  entry.divisionField,
                                )
                              }
                            />
                            <span>출석</span>
                          </label>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="agot-btn sm danger-outline"
                            disabled={busy}
                            onClick={() =>
                              void handleRemoveParticipant(
                                entry.participantId,
                                entry.name,
                              )
                            }
                          >
                            삭제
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

      {/* 운영 종목 추가 모달 */}
      {isAddEventOpen && (
        <Modal
          titleId="agot-add-event-title"
          onClose={() => setIsAddEventOpen(false)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-add-event-title">운영 종목 추가</h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              onClick={() => setIsAddEventOpen(false)}
            >
              ×
            </button>
          </div>
          <form onSubmit={handleAddCompetition}>
            <div className="field">
              <label htmlFor="criterion-select">종목 선택</label>
              <select
                id="criterion-select"
                value={selectedCriterionId}
                onChange={(e) => setSelectedCriterionId(Number(e.target.value))}
              >
                {EVENT_CRITERIA.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.category} · {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="agot-notice-box">
              종목별 대진표와 결과는 서로 독립적으로 관리됩니다.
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
                onClick={() => setIsAddEventOpen(false)}
              >
                취소
              </button>
              <button type="submit" className="agot-btn primary" disabled={busy}>
                {busy ? "추가 중…" : "추가"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* 참가자 추가 모달 */}
      {isAddPlayerOpen && (
        <Modal
          titleId="agot-add-player-title"
          wide
          onClose={() => setIsAddPlayerOpen(false)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-add-player-title">
              참가자 추가 — {activeCompetition?.name}
            </h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              onClick={() => setIsAddPlayerOpen(false)}
            >
              ×
            </button>
          </div>
          <form onSubmit={handleAddParticipants}>
            <div className="field">
              <label htmlFor="candidate-search">선수 검색</label>
              <input
                id="candidate-search"
                type="text"
                value={playerKeyword}
                onChange={(e) => setPlayerKeyword(e.target.value)}
                placeholder="이름 또는 소속 입력"
              />
            </div>

            <div
              className="agot-table-wrap"
              style={{ maxHeight: 280, overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: 8 }}
            >
              <table className="agot-table">
                <thead>
                  <tr>
                    <th>선택</th>
                    <th>이름</th>
                    <th>성별</th>
                    <th>부수</th>
                    <th>소속</th>
                  </tr>
                </thead>
                <tbody>
                  {candidateUsers.map((u) => {
                    const checked = selectedUserIds.includes(u.userId);
                    return (
                      <tr key={u.userId}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            style={{ width: 16, height: 16, accentColor: "#0f766e" }}
                            onChange={(e) => {
                              setSelectedUserIds((prev) =>
                                e.target.checked
                                  ? [...prev, u.userId]
                                  : prev.filter((id) => id !== u.userId),
                              );
                            }}
                          />
                        </td>
                        <td>
                          <strong>{u.name}</strong>
                        </td>
                        <td>{u.gender === "F" ? "여" : "남"}</td>
                        <td>{u.divisionLabel}</td>
                        <td>{u.club || "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
                onClick={() => setIsAddPlayerOpen(false)}
              >
                취소
              </button>
              <button type="submit" className="agot-btn primary" disabled={busy}>
                {busy
                  ? "등록 중…"
                  : `선택 참가자 추가 (${selectedUserIds.length}명)`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
