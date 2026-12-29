"use client";
import { SelectAll } from "@/components/common/SelectAll";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { ApiError, api, json } from "@/lib/api";
import { useActiveTournament, useAgotStore } from "@/store/agot";
import {
  EVENT_CRITERIA,
  findCriterionByName,
  type EntryResponse,
  type EventCriteriaResponse,
  type MemberResponse,
} from "@/lib/agotData";
import { TournamentCompetitionBar } from "@/components/agot/TournamentCompetitionBar";
import { AgotPagination } from "@/components/common/AgotPagination";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { useClientPagination } from "@/hooks/usePagination";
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
  const entriesPath = compId
    ? `/competitions/${compId}/entries?teamGenerationType=MANUAL`
    : "";
  const entriesQuery = useList<EntryResponse>(entriesPath, Boolean(compId));
  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);
  const pagination = useClientPagination(entries, { resetKey: compId });

  const isTeamCompetition = Boolean(activeCompetition?.isTeam);
  const hasIndividualEntries = useMemo(
    () =>
      isTeamCompetition &&
      entries.some(
        (e) =>
          e.entryKind === "INDIVIDUAL" ||
          (!e.entryKind && (e.members?.length ?? 0) === 1),
      ),
    [isTeamCompetition, entries],
  );
  const hasManualTeamEntries = useMemo(
    () =>
      isTeamCompetition &&
      entries.some(
        (e) =>
          e.entryKind === "TEAM" ||
          (!e.entryKind && (e.members?.length ?? 0) >= 2),
      ),
    [isTeamCompetition, entries],
  );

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
  const [teamEntryMode, setTeamEntryMode] = useState<"INDIVIDUAL" | "TEAM">(
    "INDIVIDUAL",
  );
  const [memberKeyword, setMemberKeyword] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [pairFirstId, setPairFirstId] = useState<string>("");
  const [pairSecondId, setPairSecondId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!isTeamCompetition) return;
    if (hasManualTeamEntries) {
      setTeamEntryMode("TEAM");
    } else if (hasIndividualEntries) {
      setTeamEntryMode("INDIVIDUAL");
    }
  }, [isTeamCompetition, hasIndividualEntries, hasManualTeamEntries]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(""), 4500);
    return () => clearTimeout(t);
  }, [feedback]);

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

  async function createAndSelectCompetition(
    criterion: EventCriteriaResponse,
  ): Promise<boolean> {
    if (!activeTournament) {
      setError("먼저 대회를 등록하고 선택해주세요.");
      return false;
    }
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 운영 종목을 추가할 수 있습니다.");
      return false;
    }

    setBusy(true);
    setError("");
    setFeedback("");
    const competitionsKey = `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions?size=100`;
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
      await queryClient.refetchQueries({ queryKey: [competitionsKey] });
      const newId = created?.competitionId ?? created?.id;
      if (newId) selectCompetition(String(newId));
      setFeedback(`'${criterion.name}' 종목이 추가되어 선택되었습니다.`);
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const existing = competitions.find(
          (c) => c.name.trim() === criterion.name.trim(),
        );
        if (existing) {
          selectCompetition(existing.competitionId);
          return true;
        }
      }
      setError((err as Error).message || "운영 종목 추가에 실패했습니다.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCompetition(e: React.FormEvent) {
    e.preventDefault();
    const criterion =
      criteriaList.find((c) => c.criteriaId === selectedCriterionId) ??
      criteriaList[0];
    if (!criterion) {
      setError("선택할 수 있는 종목 기준이 없습니다.");
      return;
    }
    const ok = await createAndSelectCompetition(criterion);
    if (ok) {
      setIsAddEventOpen(false);
    }
  }

  async function handleSelectCriterionFromBar(criteriaId: number) {
    const criterion = criteriaList.find((c) => c.criteriaId === criteriaId);
    if (!criterion) return;
    await createAndSelectCompetition(criterion);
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
      useAgotStore
        .getState()
        .clearManualTeamDraft(activeCompetition.competitionId);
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
    let createdCount = 0;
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
        createdCount = 1;
        setFeedback("복식 참가팀이 등록되었습니다.");
        setPairFirstId("");
        setPairSecondId("");
      } else if (isTeamCompetition && teamEntryMode === "TEAM") {
        if (hasIndividualEntries) {
          setError(
            "이미 개인 선등록 선수가 등록되어 있어 수동 팀 등록과 혼합할 수 없습니다.",
          );
          setBusy(false);
          return;
        }
        if (selectedMemberIds.length < 2) {
          setError("수동 팀 등록은 2명 이상의 선수를 선택해야 합니다.");
          setBusy(false);
          return;
        }
        await api(
          `/competitions/${activeCompetition.competitionId}/entries`,
          json("POST", {
            memberIds: selectedMemberIds,
            attended: true,
            notes: "",
          }),
        );
        createdCount = 1;
        setFeedback(
          `단체전 수동 팀(${selectedMemberIds.length}명)이 등록되었습니다.`,
        );
        setSelectedMemberIds([]);
      } else {
        if (isTeamCompetition && hasManualTeamEntries) {
          setError(
            "이미 수동 팀이 등록되어 있어 개인 선등록과 혼합할 수 없습니다.",
          );
          setBusy(false);
          return;
        }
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
              notes: "",
            }),
          );
          createdCount += 1;
        }
        setFeedback(
          isTeamCompetition
            ? `${selectedMemberIds.length}명의 단체전 개인 선등록이 완료되었습니다.`
            : `${selectedMemberIds.length}명의 참가자가 등록되었습니다.`,
        );
        setSelectedMemberIds([]);
      }
      await queryClient.invalidateQueries();
      setIsAddEntryOpen(false);
    } catch (err) {
      if (createdCount > 0) {
        await queryClient.invalidateQueries();
      }
      const message =
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "참가 등록에 실패했습니다.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function updateAttendance(targets: EntryResponse[], attended: boolean) {
    if (!activeCompetition || !isAdmin || busy) return;
    const changes = targets.filter((entry) => entry.attended !== attended);
    if (!changes.length) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      let failed = 0;
      for (let i = 0; i < changes.length; i += 4) {
        const results = await Promise.allSettled(
          changes.slice(i, i + 4).map((entry) =>
            api(
              `/competitions/${activeCompetition.competitionId}/entries/${entry.entryId}`,
              json("PATCH", { attended }),
            ),
          ),
        );
        failed += results.filter((r) => r.status === "rejected").length;
      }
      if (failed) {
        setError(`출석 변경 ${changes.length}건 중 ${failed}건이 실패했습니다. 명단을 확인해주세요.`);
      }
      const entriesPrefix = `/competitions/${activeCompetition.competitionId}/entries`;
      await queryClient.invalidateQueries({
        predicate: (query) => {
          const firstKey = query.queryKey[0];
          return (
            typeof firstKey === "string" &&
            (firstKey === entriesPrefix ||
              firstKey.startsWith(`${entriesPrefix}?`))
          );
        },
      });
      await queryClient.invalidateQueries({
        queryKey: [`/competitions/${activeCompetition.competitionId}/draw`],
      });
    } catch (err) {
      setError((err as Error).message || "출석 상태 변경에 실패했습니다.");
    } finally {
      setBusy(false);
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
    const itemLabel = entry.entryKind === "INDIVIDUAL" ? "참가자" : "참가팀";
    if (!confirm(`'${entry.displayName}' ${itemLabel}을(를) 삭제하시겠습니까?`))
      return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/competitions/${activeCompetition.competitionId}/entries/${entry.entryId}`,
        json("DELETE"),
      );
      await queryClient.invalidateQueries();
      setFeedback(`'${entry.displayName}' ${itemLabel}이(가) 삭제되었습니다.`);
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
          availableCriteria={criteriaList}
          onSelectCriterion={(criteriaId) =>
            void handleSelectCriterionFromBar(criteriaId)
          }
          competitionSelectDisabled={busy || !activeTournament}
        >
          {activeCompetition && (
            <>
              <div className="agot-notice-box">
                {activeCompetition.description ||
                  activeCriterion?.description ||
                  "선택된 운영 종목의 참가 선수를 관리합니다."}
                {isTeamCompetition && (
                  <div style={{ marginTop: 4, fontWeight: 600 }}>
                    {hasIndividualEntries
                      ? "단체전 개인 선등록 모드: 출석 체크 후 [조 편성 및 대진표] 화면에서 자동 팀 편성 또는 수동 팀 편성이 가능합니다."
                      : hasManualTeamEntries
                        ? "단체전 수동 팀 모드: 2명 이상 묶어 등록한 수동 팀으로 대진표가 생성됩니다. (개인 선등록과 혼합 불가)"
                        : "단체전은 1명 단위 개인 선등록(권장) 또는 2명 이상 수동 팀 등록 중 한 가지 방식으로 운영할 수 있습니다."}
                  </div>
                )}
              </div>
              <div className="agot-pill-row">
                <span className="agot-pill">
                  {activeCompetition.categoryLabel}
                </span>
                {isTeamCompetition && hasIndividualEntries && (
                  <span className="agot-pill blue">개인 선등록 모드</span>
                )}
                {isTeamCompetition && hasManualTeamEntries && (
                  <span className="agot-pill amber">수동 팀 모드</span>
                )}
                <span className="agot-pill teal">
                  {entries.length}
                  {isTeamCompetition && hasIndividualEntries ? "명" : "팀"} 등록
                </span>
                <span className="agot-pill blue">
                  {attendedCount}
                  {isTeamCompetition && hasIndividualEntries ? "명" : "팀"} 출석
                </span>
              </div>
            </>
          )}
        </TournamentCompetitionBar>

        <section className="agot-card">
          <div className="agot-card-header">
            <h2>
              {isTeamCompetition && hasIndividualEntries
                ? `개인 선등록 선수 ${entries.length}명`
                : `참가 선수 / 팀 ${entries.length}팀`}
            </h2>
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
                  if (isTeamCompetition) {
                    setTeamEntryMode(
                      hasManualTeamEntries ? "TEAM" : "INDIVIDUAL",
                    );
                  }
                  setIsAddEntryOpen(true);
                }}
              >
                {isTeamCompetition && hasManualTeamEntries
                  ? "+ 수동 팀 추가"
                  : isTeamCompetition
                    ? "+ 참가자 / 팀 추가"
                    : "+ 참가자 추가"}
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
                    <th>
                      <SelectAll
                        label="출석"
                        ids={entries.map((e) => e.entryId)}
                        selected={entries.filter((e) => e.attended).map((e) => e.entryId)}
                        disabled={!isAdmin || busy}
                        onChange={(ids) => void updateAttendance(entries, ids.length > 0)}
                      />
                    </th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((entry, index) => {
                    const isWarning = entry.eligibilityStatus === "WARNING";
                    return (
                      <tr key={entry.entryId}>
                        <td>{entry.entryNo || pagination.startIndex + index + 1}</td>
                        <td>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            <strong>{entry.displayName}</strong>
                            {isTeamCompetition &&
                              entry.entryKind === "INDIVIDUAL" && (
                                <span className="agot-pill blue">
                                  개인 선등록
                                </span>
                              )}
                            {isTeamCompetition && entry.entryKind === "TEAM" && (
                              <span className="agot-pill amber">수동 팀</span>
                            )}
                          </div>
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
                              disabled={!isAdmin || busy}
                              style={{
                                width: 15,
                                height: 15,
                                accentColor: "#0f766e",
                              }}
                              onChange={() => void updateAttendance([entry], !entry.attended)}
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
          {activeCompetition && !entriesQuery.isPending && (
            <AgotPagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              totalItems={pagination.totalItems}
              totalPages={pagination.totalPages}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              ariaLabel="참가 등록 명단 페이지 이동"
            />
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
              {activeCompetition.isDoubles
                ? "복식 참가팀 추가"
                : isTeamCompetition
                  ? teamEntryMode === "TEAM"
                    ? "단체전 수동 팀 추가"
                    : "단체전 개인 선등록"
                  : "참가자 추가"}{" "}
              — {activeCompetition.name}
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
            {isTeamCompetition && (
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: 8,
                  }}
                >
                  <button
                    type="button"
                    className={`agot-btn sm ${
                      teamEntryMode === "INDIVIDUAL" ? "primary" : ""
                    }`}
                    disabled={hasManualTeamEntries}
                    onClick={() => {
                      setError("");
                      setSelectedMemberIds([]);
                      setTeamEntryMode("INDIVIDUAL");
                    }}
                  >
                    개인 선등록 (1명 단위)
                  </button>
                  <button
                    type="button"
                    className={`agot-btn sm ${
                      teamEntryMode === "TEAM" ? "primary" : ""
                    }`}
                    disabled={hasIndividualEntries}
                    onClick={() => {
                      setError("");
                      setSelectedMemberIds([]);
                      setTeamEntryMode("TEAM");
                    }}
                  >
                    수동 팀 등록 (2명 이상 묶기)
                  </button>
                </div>
                {hasIndividualEntries ? (
                  <div className="agot-api-notice" style={{ marginBottom: 0 }}>
                    이미 개인 선등록 선수가 등록되어 있어 수동 팀 등록과 혼합할
                    수 없습니다. (수동 팀 등록을 원하면 기존 개인 등록을 모두
                    삭제해주세요.)
                  </div>
                ) : hasManualTeamEntries ? (
                  <div className="agot-api-notice" style={{ marginBottom: 0 }}>
                    이미 수동 팀이 등록되어 있어 개인 선등록과 혼합할 수
                    없습니다. (개인 선등록을 원하면 기존 수동 팀을 모두
                    삭제해주세요.)
                  </div>
                ) : (
                  <div
                    className="agot-notice-box"
                    style={{ marginTop: 0, marginBottom: 0 }}
                  >
                    {teamEntryMode === "INDIVIDUAL"
                      ? "선택한 선수들이 각각 1명 단위로 선등록됩니다. 출석 체크 후 [조 편성 및 대진표] 화면에서 자동 또는 수동으로 팀을 편성할 수 있습니다."
                      : "선택한 2명 이상의 선수를 하나의 단체전 팀으로 묶어 등록합니다."}
                  </div>
                )}
              </div>
            )}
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
                          <th>
                            <SelectAll
                              preserveHidden
                              ids={candidateMembers.map((m) => m.memberId)}
                              selected={selectedMemberIds}
                              onChange={setSelectedMemberIds}
                            />
                          </th>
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
                                  aria-label={m.name + " 선택"}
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
                    : isTeamCompetition && teamEntryMode === "TEAM"
                      ? `수동 팀으로 등록 (${selectedMemberIds.length}명)`
                      : isTeamCompetition
                        ? `개인 선등록 (${selectedMemberIds.length}명)`
                        : `선택 참가자 추가 (${selectedMemberIds.length}명)`}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {/* 플로팅 에러 / 성공 토스트 */}
      {((error && !isAddEventOpen && !isAddEntryOpen) || feedback) && (
        <div
          className="agot-no-print"
          role={error ? "alert" : "status"}
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            zIndex: 60,
            maxWidth: 420,
            padding: "12px 14px",
            borderRadius: 10,
            boxShadow: "0 10px 25px rgba(15, 23, 42, 0.16)",
            background: error ? "#fef2f2" : "#ecfdf5",
            border: `1px solid ${error ? "#fecaca" : "#a7f3d0"}`,
            color: error ? "#b91c1c" : "#065f46",
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <span style={{ flex: 1, lineHeight: 1.4 }}>{error || feedback}</span>
          <button
            type="button"
            aria-label="알림 닫기"
            onClick={() => {
              setError("");
              setFeedback("");
            }}
            style={{
              border: "none",
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              padding: 2,
              lineHeight: 1,
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
