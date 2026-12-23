"use client";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import { useActiveTournament } from "@/store/agot";
import {
  EVENT_CRITERIA,
  findCriterionByName,
  type EntryResponse,
  type EventCriteriaResponse,
  type MemberResponse,
} from "@/lib/agotData";
import { TournamentCompetitionBar } from "@/components/agot/TournamentCompetitionBar";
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

  const criteriaQuery = useList<EventCriteriaResponse>("/event-criteria");
  const membersQuery = useList<MemberResponse>("/members?size=200&sort=name,asc");

  const compId = activeCompetition?.competitionId ?? "";
  const entriesPath = compId ? `/competitions/${compId}/entries` : "";
  const entriesQuery = useList<EntryResponse>(entriesPath, Boolean(compId));
  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);

  const criteriaList = useMemo(() => {
    if (criteriaQuery.data && criteriaQuery.data.length > 0) {
      return criteriaQuery.data;
    }
    return EVENT_CRITERIA.map((c, idx) => ({
      criteriaId: c.id,
      category: c.categoryCode,
      categoryLabel: c.category,
      name: c.name,
      regionScope: c.region === "관내" ? "LOCAL" : "OPEN",
      divisionRange: c.divisionRange,
      description: c.description,
      displayOrder: idx + 1,
    }));
  }, [criteriaQuery.data]);

  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [selectedCriterionId, setSelectedCriterionId] = useState<number>(1);
  const [isAddEntryOpen, setIsAddEntryOpen] = useState(false);
  const [memberKeyword, setMemberKeyword] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [pairFirstId, setPairFirstId] = useState<string>("");
  const [pairSecondId, setPairSecondId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (criteriaList.length > 0 && !criteriaList.some((c) => c.criteriaId === selectedCriterionId)) {
      setSelectedCriterionId(criteriaList[0].criteriaId);
    }
  }, [criteriaList, selectedCriterionId]);

  const attendedCount = useMemo(
    () => entries.filter((e) => e.attended).length,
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
      criteriaList.find((c) => c.criteriaId === selectedCriterionId) ??
      criteriaList[0];

    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const created = await api<{
        id?: number | string;
        competitionId?: number | string;
      }>(
        `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions`,
        json("POST", {
          criteriaId: criterion.criteriaId,
          competitionOrder: competitions.length + 1,
          competitionType: "GROUP_STAGE",
          hasGroups: "Y",
          playersPerGroup: 5,
          status: "SCHEDULED",
        }),
      );
      await queryClient.invalidateQueries();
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
      await queryClient.invalidateQueries();
      setFeedback(`'${activeCompetition.name}' 종목이 삭제되었습니다.`);
    } catch (err) {
      setError((err as Error).message || "종목 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddEntries(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 참가자를 추가할 수 있습니다.");
      return;
    }

    setBusy(true);
    setError("");
    setFeedback("");
    try {
      if (activeCompetition.isDoubles) {
        const id1 = Number(pairFirstId);
        const id2 = Number(pairSecondId);
        if (!id1 || !id2) {
          setError("복식 종목은 선수 1과 선수 2를 모두 선택해야 합니다.");
          setBusy(false);
          return;
        }
        if (id1 === id2) {
          setError("복식 파트너로 서로 다른 선수를 선택해주세요.");
          setBusy(false);
          return;
        }
        await api(
          `/competitions/${activeCompetition.competitionId}/entries`,
          json("POST", {
            memberIds: [id1, id2],
            attended: true,
          }),
        );
        setFeedback("복식 참가팀이 등록되었습니다.");
        setPairFirstId("");
        setPairSecondId("");
      } else {
        if (!selectedMemberIds.length) {
          setError("추가할 회원을 1명 이상 선택해주세요.");
          setBusy(false);
          return;
        }
        for (const mid of selectedMemberIds) {
          await api(
            `/competitions/${activeCompetition.competitionId}/entries`,
            json("POST", {
              memberIds: [mid],
              attended: true,
            }),
          );
        }
        setFeedback(`${selectedMemberIds.length}명의 참가자가 등록되었습니다.`);
        setSelectedMemberIds([]);
      }
      await queryClient.invalidateQueries();
      setIsAddEntryOpen(false);
    } catch (err) {
      setError((err as Error).message || "참가 등록에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAttendance(entry: EntryResponse) {
    if (!activeCompetition || !isAdmin) return;
    setError("");
    try {
      await api(
        `/competitions/${activeCompetition.competitionId}/entries/${entry.entryId}`,
        json("PATCH", { attended: !entry.attended }),
      );
      await queryClient.invalidateQueries({ queryKey: [entriesPath] });
      await queryClient.invalidateQueries({
        queryKey: [`/competitions/${activeCompetition.competitionId}/draw`],
      });
    } catch (err) {
      setError((err as Error).message || "출석 상태 변경에 실패했습니다.");
    }
  }

  async function handleToggleEligibility(entry: EntryResponse) {
    if (!activeCompetition || !isAdmin) return;
    const nextStatus =
      entry.eligibilityStatus === "WARNING" ? "CONFIRMED" : "WARNING";
    setError("");
    try {
      await api(
        `/competitions/${activeCompetition.competitionId}/entries/${entry.entryId}`,
        json("PATCH", { eligibilityStatus: nextStatus }),
      );
      await queryClient.invalidateQueries({ queryKey: [entriesPath] });
    } catch (err) {
      setError((err as Error).message || "자격 상태 변경에 실패했습니다.");
    }
  }

  async function handleRemoveEntry(entry: EntryResponse) {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 참가자를 삭제할 수 있습니다.");
      return;
    }
    if (!confirm(`'${entry.displayName}' 참가팀을 삭제하시겠습니까?`)) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/competitions/${activeCompetition.competitionId}/entries/${entry.entryId}`,
        json("DELETE"),
      );
      await queryClient.invalidateQueries();
      setFeedback(`'${entry.displayName}' 참가팀이 삭제되었습니다.`);
    } catch (err) {
      setError((err as Error).message || "참가 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const candidateMembers = useMemo(() => {
    const existingMemberIds = new Set<number>();
    for (const entry of entries) {
      for (const m of entry.members ?? []) {
        existingMemberIds.add(m.memberId);
      }
    }
    const kw = memberKeyword.trim().toLowerCase();
    return (membersQuery.data ?? [])
      .filter((m) => !existingMemberIds.has(m.memberId))
      .filter(
        (m) =>
          !kw ||
          m.name.toLowerCase().includes(kw) ||
          (m.clubName || "").toLowerCase().includes(kw) ||
          m.division.toLowerCase().includes(kw) ||
          (m.openDivision || "").toLowerCase().includes(kw),
      );
  }, [membersQuery.data, entries, memberKeyword]);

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

      {feedback && (
        <div className="agot-notice-box" role="status" style={{ marginBottom: 14 }}>
          {feedback}
        </div>
      )}
      {error && !isAddEventOpen && !isAddEntryOpen && (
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
                <span className="agot-pill blue">{attendedCount}팀 출석</span>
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
                  setSelectedMemberIds([]);
                  setPairFirstId("");
                  setPairSecondId("");
                  setIsAddEntryOpen(true);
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
          ) : entriesQuery.isPending ? (
            <div className="empty">참가 명단을 불러오는 중입니다…</div>
          ) : entries.length === 0 ? (
            <div className="agot-notice-box">
              이 종목에 등록된 참가자가 없습니다. <strong>+ 참가자 추가</strong> 버튼으로
              회원(또는 복식팀)을 배정하세요.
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
                    const isWarning = entry.eligibilityStatus === "WARNING";
                    return (
                      <tr key={entry.entryId}>
                        <td>{entry.entryNo || index + 1}</td>
                        <td>
                          <strong>{entry.displayName}</strong>
                        </td>
                        <td>{entry.divisionLabel || "-"}</td>
                        <td>{entry.clubLabel || "-"}</td>
                        <td>
                          <div>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              title={
                                entry.eligibilityMessage ||
                                (isAdmin ? "클릭하여 자격 확인 상태 전환" : undefined)
                              }
                              onClick={() => void handleToggleEligibility(entry)}
                              className={`agot-pill ${
                                isWarning ? "amber" : "teal"
                              }`}
                              style={{ border: "none" }}
                            >
                              {isWarning ? "확인 필요" : "확인"}
                            </button>
                            {entry.eligibilityMessage && (
                              <span className="agot-table-sub">
                                {entry.eligibilityMessage}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold">
                            <input
                              type="checkbox"
                              checked={entry.attended}
                              disabled={!isAdmin}
                              style={{
                                width: 15,
                                height: 15,
                                accentColor: "#0f766e",
                              }}
                              onChange={() => void handleToggleAttendance(entry)}
                            />
                            <span>출석</span>
                          </label>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="agot-btn sm danger-outline"
                            disabled={busy}
                            onClick={() => void handleRemoveEntry(entry)}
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
                {criteriaList.map((c) => (
                  <option key={c.criteriaId} value={c.criteriaId}>
                    {c.categoryLabel} · {c.name}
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

      {/* 참가자 / 복식팀 추가 모달 */}
      {isAddEntryOpen && activeCompetition && (
        <Modal
          titleId="agot-add-player-title"
          wide
          onClose={() => setIsAddEntryOpen(false)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-add-player-title">
              {activeCompetition.isDoubles ? "복식 참가팀 추가" : "참가자 추가"} —{" "}
              {activeCompetition.name}
            </h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              onClick={() => setIsAddEntryOpen(false)}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleAddEntries}>
            {activeCompetition.isDoubles ? (
              <div className="agot-select-grid" style={{ marginBottom: 14 }}>
                <div className="field">
                  <label htmlFor="pair-first">선수 1 *</label>
                  <select
                    id="pair-first"
                    value={pairFirstId}
                    onChange={(e) => setPairFirstId(e.target.value)}
                    required
                  >
                    <option value="">선수 선택</option>
                    {candidateMembers.map((m) => (
                      <option key={m.memberId} value={m.memberId}>
                        {m.name} ({m.gender === "F" ? "여" : "남"} · {m.division}
                        {m.openDivision ? ` (오픈 ${m.openDivision})` : ""} ·{" "}
                        {m.clubName || "무소속"})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pair-second">선수 2 *</label>
                  <select
                    id="pair-second"
                    value={pairSecondId}
                    onChange={(e) => setPairSecondId(e.target.value)}
                    required
                  >
                    <option value="">파트너 선택</option>
                    {candidateMembers
                      .filter((m) => String(m.memberId) !== pairFirstId)
                      .map((m) => (
                        <option key={m.memberId} value={m.memberId}>
                          {m.name} ({m.gender === "F" ? "여" : "남"} ·{" "}
                          {m.division}
                          {m.openDivision ? ` (오픈 ${m.openDivision})` : ""} ·{" "}
                          {m.clubName || "무소속"})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="candidate-search">회원 검색</label>
                  <input
                    id="candidate-search"
                    type="text"
                    value={memberKeyword}
                    onChange={(e) => setMemberKeyword(e.target.value)}
                    placeholder="이름, 소속 또는 부수 입력"
                  />
                </div>

                {candidateMembers.length === 0 ? (
                  <div className="agot-notice-box">
                    추가 가능한 회원이 없습니다. 먼저 <strong>회원 및 선수 관리</strong>{" "}
                    메뉴에서 회원을 등록해주세요.
                  </div>
                ) : (
                  <div
                    className="agot-table-wrap"
                    style={{
                      maxHeight: 280,
                      overflowY: "auto",
                      border: "1px solid #e2e8f0",
                      borderRadius: 8,
                    }}
                  >
                    <table className="agot-table">
                      <thead>
                        <tr>
                          <th>선택</th>
                          <th>이름</th>
                          <th>성별</th>
                          <th>관내부수</th>
                          <th>오픈부수</th>
                          <th>소속</th>
                          <th>관내</th>
                        </tr>
                      </thead>
                      <tbody>
                        {candidateMembers.map((m) => {
                          const checked = selectedMemberIds.includes(m.memberId);
                          return (
                            <tr key={m.memberId}>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  style={{
                                    width: 16,
                                    height: 16,
                                    accentColor: "#0f766e",
                                  }}
                                  onChange={(e) => {
                                    setSelectedMemberIds((prev) =>
                                      e.target.checked
                                        ? [...prev, m.memberId]
                                        : prev.filter((id) => id !== m.memberId),
                                    );
                                  }}
                                />
                              </td>
                              <td>
                                <strong>{m.name}</strong>
                              </td>
                              <td>{m.gender === "F" ? "여" : "남"}</td>
                              <td>{m.division}</td>
                              <td>{m.openDivision || "-"}</td>
                              <td>{m.clubName || "-"}</td>
                              <td>{m.isLocal ? "관내" : "-"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <div className="agot-modal-footer">
              <button
                type="button"
                className="agot-btn"
                onClick={() => setIsAddEntryOpen(false)}
              >
                취소
              </button>
              <button type="submit" className="agot-btn primary" disabled={busy}>
                {busy
                  ? "등록 중…"
                  : activeCompetition.isDoubles
                    ? "복식팀 추가"
                    : `선택 참가자 추가 (${selectedMemberIds.length}명)`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
