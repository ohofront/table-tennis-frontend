"use client";
import { SelectAll } from "@/components/common/SelectAll";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Users, X } from "lucide-react";
import { useApi, useList } from "@/hooks/useApi";
import { ApiError, api, json } from "@/lib/api";
import {
  DEFAULT_MANUAL_TEAM_DRAFT,
  useActiveTournament,
  useAgotStore,
  type TeamFormationMode,
} from "@/store/agot";
import type {
  DrawFormatCode,
  DrawGenerateRequest,
  DrawResponse,
  EntryResponse,
} from "@/lib/agotData";
import {
  AUTO_TEAM_SIZE_OPTIONS,
  DEFAULT_AUTO_TEAM_SIZE,
  buildAutoTeams,
  calculateAutoTeamSizes,
  formatTeamSizesSummary,
} from "@/lib/autoTeamFormation";
import {
  SET_MODE_OPTIONS,
  getSetModeOption,
  resolveSetMode,
  type SetModeCode,
} from "@/lib/scoring";
import {
  createGroupEditDraft,
  hasGroupMatchRecords,
  hasKnockoutInProgress,
  moveEntryBetweenGroups,
  reorderEntryInGroup,
  type GroupEditDraft,
} from "@/lib/drawGuards";
import { TournamentCompetitionBar } from "@/components/agot/TournamentCompetitionBar";
import { Modal } from "@/components/common/Modal";
import { QueryState } from "@/components/common/QueryState";
import { useAuth } from "@/store/auth";

interface AttendedPlayerItem {
  entryId: number;
  memberId: number;
  name: string;
  gender: string;
  division: string;
  openDivision?: string | null;
  clubName?: string;
}

export function AgotDraws() {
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
  const drawPath = compId ? `/competitions/${compId}/draw` : "";
  const drawQuery = useApi<DrawResponse>(drawPath, Boolean(compId));
  const draw = drawQuery.data;

  const isLoadingDraw =
    (Boolean(activeTournament) && competitionsQuery.isPending) ||
    (Boolean(compId) && drawQuery.isPending);
  const isRefreshingDraw =
    !isLoadingDraw && Boolean(compId) && drawQuery.isFetching;

  const isIndividualTeamMode = Boolean(draw?.individualTeamMode);
  const attendedIndividualCount = draw?.attendedIndividualCount ?? 0;

  const individualEntriesPath =
    compId && isIndividualTeamMode
      ? `/competitions/${compId}/entries?entryKind=INDIVIDUAL&teamGenerationType=MANUAL`
      : "";
  const individualEntriesQuery = useList<EntryResponse>(
    individualEntriesPath,
    Boolean(individualEntriesPath),
  );

  const [format, setFormat] = useState<DrawFormatCode>("GROUP_THEN_KNOCKOUT");
  const [groupCount, setGroupCount] = useState(2);
  const [qualifyCount, setQualifyCount] = useState(2);
  const [setMode, setSetMode] = useState<SetModeCode>("BO5");
  const [tableCount, setTableCount] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isEditGroupsOpen, setIsEditGroupsOpen] = useState(false);
  const [groupEditDraft, setGroupEditDraft] = useState<GroupEditDraft[]>([]);
  const [savingGroupEdit, setSavingGroupEdit] = useState(false);
  const [groupEditError, setGroupEditError] = useState("");

  // 단체전 개인 선등록 모드: 자동 / 수동 팀 편성 상태 (종목별 전역 스토어 + localStorage 유지)
  const autoTeamSize = useAgotStore((s) =>
    compId
      ? (s.autoTeamSizeByCompetition[compId] ?? DEFAULT_AUTO_TEAM_SIZE)
      : DEFAULT_AUTO_TEAM_SIZE,
  );
  const setStoreAutoTeamSize = useAgotStore((s) => s.setAutoTeamSize);
  const storedSetMode = useAgotStore((s) =>
    compId ? s.setModeByCompetition[compId] : undefined,
  );
  const setStoreCompetitionSetMode = useAgotStore(
    (s) => s.setCompetitionSetMode,
  );
  const manualTeamDraft = useAgotStore((s) =>
    compId ? s.manualTeamDraftByCompetition[compId] : undefined,
  );
  const manualTeamDraftsHydrated = useAgotStore(
    (s) => s.manualTeamDraftsHydrated,
  );
  const hydrateManualTeamDrafts = useAgotStore(
    (s) => s.hydrateManualTeamDrafts,
  );
  const setStoreManualTeamMode = useAgotStore((s) => s.setManualTeamMode);
  const setStoreManualTeams = useAgotStore((s) => s.setManualTeams);
  const setStoreManualActiveTeamIndex = useAgotStore(
    (s) => s.setManualActiveTeamIndex,
  );
  const resetStoreManualTeamAssignment = useAgotStore(
    (s) => s.resetManualTeamAssignment,
  );

  useEffect(() => {
    hydrateManualTeamDrafts();
  }, [hydrateManualTeamDrafts]);

  const teamFormationMode: TeamFormationMode =
    manualTeamDraft?.mode ?? DEFAULT_MANUAL_TEAM_DRAFT.mode;
  const manualTeams: number[][] =
    manualTeamDraft?.teams ?? DEFAULT_MANUAL_TEAM_DRAFT.teams;
  const activeTeamIndex: number =
    manualTeamDraft?.activeTeamIndex ??
    DEFAULT_MANUAL_TEAM_DRAFT.activeTeamIndex;

  function setTeamFormationMode(mode: TeamFormationMode) {
    if (!compId) return;
    setStoreManualTeamMode(compId, mode);
  }

  function setManualTeams(
    updater: number[][] | ((prev: number[][]) => number[][]),
  ) {
    if (!compId) return;
    setStoreManualTeams(compId, updater);
  }

  function setActiveTeamIndex(updater: number | ((prev: number) => number)) {
    if (!compId) return;
    setStoreManualActiveTeamIndex(compId, updater);
  }

  const [checkedUnassignedIds, setCheckedUnassignedIds] = useState<number[]>(
    [],
  );
  const [playerKeyword, setPlayerKeyword] = useState("");

  useEffect(() => {
    const s = draw?.settings;
    if (s) {
      if (
        s.format === "GROUP_THEN_KNOCKOUT" ||
        s.format === "ROUND_ROBIN" ||
        s.format === "SINGLE_ELIMINATION"
      ) {
        setFormat(s.format);
      }
      if (s.groupCount) setGroupCount(s.groupCount);
      if (s.qualifyPerGroup) setQualifyCount(s.qualifyPerGroup);
      if (s.bestOf) {
        setSetMode(
          resolveSetMode(s.bestOf, activeCompetition?.isTeam, storedSetMode, s.playAllSets),
        );
      } else if (storedSetMode) {
        setSetMode(storedSetMode);
      } else {
        setSetMode("BO5");
      }
      if (s.tableCount) setTableCount(s.tableCount);
      return;
    }
    setSetMode(storedSetMode ?? "BO5");
  }, [compId, draw?.settings, activeCompetition?.isTeam, storedSetMode]);

  // 종목 변경 시 일시적 UI 상태만 초기화 (수동 팀 편성 초안은 유지)
  useEffect(() => {
    setCheckedUnassignedIds([]);
    setPlayerKeyword("");
    setError("");
    setFeedback("");
    setIsEditGroupsOpen(false);
    setGroupEditDraft([]);
    setGroupEditError("");
  }, [compId]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const attendedPlayers: AttendedPlayerItem[] = useMemo(() => {
    return (individualEntriesQuery.data ?? [])
      .filter((entry) => entry.attended && entry.members && entry.members.length > 0)
      .map((entry) => ({
        entryId: entry.entryId,
        memberId: entry.members[0].memberId,
        name: entry.members[0].name,
        gender: entry.members[0].gender,
        division: entry.members[0].division,
        openDivision: entry.members[0].openDivision,
        clubName: entry.members[0].clubName,
      }));
  }, [individualEntriesQuery.data]);

  const effectiveAttendedCount = individualEntriesQuery.data
    ? attendedPlayers.length
    : attendedIndividualCount;

  const plannedAutoTeamSizes = useMemo(
    () => calculateAutoTeamSizes(effectiveAttendedCount, autoTeamSize),
    [effectiveAttendedCount, autoTeamSize],
  );
  const canFormAutoTeams = plannedAutoTeamSizes.length >= 2;

  const playerById = useMemo(() => {
    const map = new Map<number, AttendedPlayerItem>();
    for (const p of attendedPlayers) {
      map.set(p.memberId, p);
    }
    return map;
  }, [attendedPlayers]);

  // 출석 목록이 변경되면 미출석된 선수는 수동 팀 배정에서 자동 제거
  useEffect(() => {
    if (
      !compId ||
      !manualTeamDraftsHydrated ||
      !isIndividualTeamMode ||
      !individualEntriesPath ||
      !individualEntriesQuery.data
    ) {
      return;
    }
    setStoreManualTeams(compId, (prev) => {
      let changed = false;
      const next = prev.map((team) => {
        const filtered = team.filter((id) => playerById.has(id));
        if (filtered.length !== team.length) changed = true;
        return filtered;
      });
      return changed ? next : prev;
    });
    setCheckedUnassignedIds((prev) => {
      const next = prev.filter((id) => playerById.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [
    compId,
    manualTeamDraftsHydrated,
    isIndividualTeamMode,
    individualEntriesPath,
    individualEntriesQuery.data,
    playerById,
    setStoreManualTeams,
  ]);

  const assignedMemberIds = useMemo(() => {
    const set = new Set<number>();
    for (const team of manualTeams) {
      for (const id of team) set.add(id);
    }
    return set;
  }, [manualTeams]);

  const unassignedPlayers = useMemo(() => {
    return attendedPlayers.filter((p) => !assignedMemberIds.has(p.memberId));
  }, [attendedPlayers, assignedMemberIds]);

  const filteredUnassignedPlayers = useMemo(() => {
    const kw = playerKeyword.trim().toLowerCase();
    if (!kw) return unassignedPlayers;
    return unassignedPlayers.filter(
      (p) =>
        p.name.toLowerCase().includes(kw) ||
        (p.clubName || "").toLowerCase().includes(kw) ||
        p.division.toLowerCase().includes(kw) ||
        (p.openDivision || "").toLowerCase().includes(kw),
    );
  }, [unassignedPlayers, playerKeyword]);

  const underfilledTeamNumbers = useMemo(
    () =>
      manualTeams
        .map((team, idx) => (team.length < 2 ? idx + 1 : null))
        .filter((n): n is number => n !== null),
    [manualTeams],
  );

  const isManualTeamsValid =
    manualTeams.length >= 2 && underfilledTeamNumbers.length === 0;

  function handleAddManualTeam() {
    const nextIdx = manualTeams.length;
    setManualTeams((prev) => [...prev, []]);
    setActiveTeamIndex(nextIdx);
  }

  function handleRemoveManualTeam(teamIdx: number) {
    if (manualTeams.length <= 2) return;
    const nextActive =
      activeTeamIndex >= teamIdx && activeTeamIndex > 0
        ? activeTeamIndex - 1
        : Math.min(activeTeamIndex, manualTeams.length - 2);
    setManualTeams((prev) => prev.filter((_, i) => i !== teamIdx));
    setActiveTeamIndex(nextActive);
  }

  function handleClearManualTeam(teamIdx: number) {
    setManualTeams((prev) =>
      prev.map((team, i) => (i === teamIdx ? [] : team)),
    );
  }

  function handleAssignPlayerToTeam(memberId: number, targetIdx: number) {
    setManualTeams((prev) =>
      prev.map((team, idx) => {
        const without = team.filter((id) => id !== memberId);
        if (idx === targetIdx) {
          return [...without, memberId];
        }
        return without;
      }),
    );
    setCheckedUnassignedIds((prev) => prev.filter((id) => id !== memberId));
  }

  function handleAssignCheckedToActiveTeam() {
    if (checkedUnassignedIds.length === 0) return;
    const targetIdx = Math.min(activeTeamIndex, manualTeams.length - 1);
    const idSet = new Set(checkedUnassignedIds);
    setManualTeams((prev) =>
      prev.map((team, idx) => {
        const without = team.filter((id) => !idSet.has(id));
        if (idx === targetIdx) {
          return [...without, ...checkedUnassignedIds];
        }
        return without;
      }),
    );
    setCheckedUnassignedIds([]);
  }

  function handleRemovePlayerFromTeam(memberId: number, teamIdx: number) {
    setManualTeams((prev) =>
      prev.map((team, idx) =>
        idx === teamIdx ? team.filter((id) => id !== memberId) : team,
      ),
    );
  }

  function handleMovePlayer(
    memberId: number,
    fromIdx: number,
    toIdx: number,
  ) {
    if (fromIdx === toIdx) return;
    handleAssignPlayerToTeam(memberId, toIdx);
  }

  async function executeGenerate(force = false) {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진표를 생성할 수 있습니다.");
      return;
    }

    const useManualTeams =
      isIndividualTeamMode && teamFormationMode === "MANUAL";
    const useAutoTeams =
      isIndividualTeamMode && teamFormationMode === "AUTO";

    let teamsPayload: number[][] | undefined;

    if (useManualTeams) {
      if (manualTeams.length < 2) {
        setError("수동 팀 편성은 최소 2팀 이상 구성해야 합니다.");
        return;
      }
      if (underfilledTeamNumbers.length > 0) {
        setError(
          `각 팀은 최소 2명 이상 배정해야 합니다. (인원 부족: ${underfilledTeamNumbers
            .map((n) => `${n}팀`)
            .join(", ")})`,
        );
        return;
      }
      const seen = new Set<number>();
      for (const team of manualTeams) {
        for (const id of team) {
          if (seen.has(id)) {
            setError("동일한 선수가 여러 팀에 중복 배정되었습니다.");
            return;
          }
          seen.add(id);
        }
      }
      teamsPayload = manualTeams;
    } else if (useAutoTeams) {
      if (individualEntriesQuery.isPending) {
        setError("출석 선수 목록을 불러오는 중입니다. 잠시 후 다시 시도해주세요.");
        return;
      }
      const autoTeams = buildAutoTeams(attendedPlayers, autoTeamSize);
      if (autoTeams.length < 2) {
        setError("자동 팀 편성은 출석 확인 선수가 최소 4명 이상 필요합니다.");
        return;
      }
      teamsPayload = autoTeams;
    }

    const selectedSetMode = getSetModeOption(setMode);

    const payload: DrawGenerateRequest = {
      format,
      groupCount: Math.max(1, groupCount),
      qualifyPerGroup: Math.max(1, qualifyCount),
      bestOf: selectedSetMode.bestOf,
      playAllSets: selectedSetMode.isTeamSetMode,
      tableCount: Math.max(1, tableCount),
      spreadSameClub: true,
      regenerate: true,
      force,
      ...(teamsPayload ? { manualTeams: teamsPayload } : {}),
    };

    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api<DrawResponse>(
        `/competitions/${compId}/draw`,
        json("POST", payload),
      );
      if (compId) setStoreCompetitionSetMode(compId, setMode);
      await queryClient.invalidateQueries();
      setFeedback(
        useManualTeams
          ? `수동 편성 ${manualTeams.length}팀으로 조 편성 및 대진표가 생성되었습니다.`
          : useAutoTeams && teamsPayload
            ? `자동 팀 편성(${autoTeamSize}명 기준 · ${teamsPayload.length}팀)으로 조 편성 및 대진표가 생성되었습니다.`
            : "조 편성 및 대진표가 생성되었습니다.",
      );
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        !force &&
        draw?.hasDraw &&
        !err.message.includes("중복") &&
        !err.message.includes("혼합")
      ) {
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
      const message =
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "대진표 생성에 실패했습니다.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function executeReset() {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진을 초기화할 수 있습니다.");
      return;
    }
    if (groupMatchRecordsExist) {
      setError("예선 경기 기록이 존재하여 대진을 초기화할 수 없습니다.");
      return;
    }
    const confirmMsg = isIndividualTeamMode
      ? "기존 조 편성, 생성된 경기 및 자동 생성된 팀을 초기화하시겠습니까?\n(개인 선등록 명단은 보존됩니다.)"
      : "기존 조 편성과 생성된 경기를 모두 초기화하시겠습니까?";
    if (!confirm(confirmMsg)) {
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api(
        `/competitions/${compId}/draw?force=false`,
        json("DELETE"),
      );
      await queryClient.invalidateQueries();
      setFeedback("대진 초기화가 완료되었습니다.");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "대진 초기화에 실패했습니다.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  const groups = useMemo(() => draw?.groups ?? [], [draw?.groups]);
  const knockout = useMemo(() => draw?.knockout ?? [], [draw?.knockout]);
  const attendedEntryCount = draw?.attendedEntryCount ?? 0;
  const groupMatchRecordsExist = useMemo(
    () => hasGroupMatchRecords(groups),
    [groups],
  );
  const knockoutInProgress = useMemo(
    () => hasKnockoutInProgress(knockout),
    [knockout],
  );

  function openEditGroupsModal() {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진표를 수정할 수 있습니다.");
      return;
    }
    if (knockoutInProgress) {
      setError(
        "본선 토너먼트 대진이 진행 중이어서 대진표를 수정할 수 없습니다.",
      );
      return;
    }
    setError("");
    setGroupEditError("");
    setGroupEditDraft(createGroupEditDraft(groups));
    setIsEditGroupsOpen(true);
  }

  async function handleSaveGroupEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompetition || !compId || !isAdmin) return;
    if (knockoutInProgress) {
      setGroupEditError(
        "본선 토너먼트 대진이 진행 중이어서 대진표를 수정할 수 없습니다.",
      );
      return;
    }

    const underfilled = groupEditDraft.find((g) => g.entries.length < 2);
    if (underfilled) {
      setGroupEditError(
        `${underfilled.groupName}에 최소 2팀 이상 배정되어야 합니다.`,
      );
      return;
    }

    setSavingGroupEdit(true);
    setGroupEditError("");
    setFeedback("");
    try {
      await api<DrawResponse>(
        `/competitions/${compId}/draw/groups`,
        json("PUT", {
          groups: groupEditDraft.map((g) => ({
            groupId: g.groupId,
            entryIds: g.entries.map((entry) => entry.entryId),
          })),
        }),
      );
      await queryClient.invalidateQueries();
      setFeedback("조 편성 대진표가 수정되었습니다.");
      setIsEditGroupsOpen(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        setGroupEditError(
          "백엔드에 조 편성 수정 API(PUT /api/v1/competitions/{competitionId}/draw/groups)가 아직 반영되지 않았습니다. 백엔드 반영 후 다시 시도해주세요.",
        );
      } else {
        setGroupEditError(
          err instanceof ApiError
            ? err.message
            : (err as Error).message || "조 편성 수정에 실패했습니다.",
        );
      }
    } finally {
      setSavingGroupEdit(false);
    }
  }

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
        <div
          className="agot-notice-box"
          role="status"
          style={{ marginBottom: 14 }}
        >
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
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2>대진 생성 설정</h2>
              {isIndividualTeamMode && (
                <span className="agot-pill blue">단체전 개인 선등록 모드</span>
              )}
            </div>
            {isIndividualTeamMode && (
              <div
                className="agot-row-actions agot-no-print"
                role="tablist"
                aria-label="팀 편성 방식 선택"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={teamFormationMode === "AUTO"}
                  className={`agot-btn sm ${
                    teamFormationMode === "AUTO" ? "primary" : ""
                  }`}
                  onClick={() => {
                    setError("");
                    setTeamFormationMode("AUTO");
                  }}
                >
                  자동 팀 편성
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={teamFormationMode === "MANUAL"}
                  className={`agot-btn sm ${
                    teamFormationMode === "MANUAL" ? "primary" : ""
                  }`}
                  style={
                    !canFormAutoTeams && teamFormationMode !== "MANUAL"
                      ? { borderColor: "#f59e0b", color: "#b45309" }
                      : undefined
                  }
                  onClick={() => {
                    setError("");
                    setTeamFormationMode("MANUAL");
                  }}
                >
                  <Users size={14} /> 수동 팀 편성
                </button>
              </div>
            )}
          </div>

          <div
            className="agot-notice-box"
            style={{ marginTop: 0, marginBottom: 16 }}
          >
            {isIndividualTeamMode
              ? teamFormationMode === "AUTO"
                ? `출석 확인된 개인 참가자를 기준으로 부수/클럽을 고려해 선택한 인원 구성(${autoTeamSize}명 기준)으로 팀이 자동 편성된 후 대진표가 생성됩니다.`
                : "출석 확인된 개인 참가자를 수동으로 팀에 배정한 뒤 대진표를 생성합니다."
              : "출석 확인된 참가팀만 포함됩니다. 생성한 후 참가자 변경은 대진 초기화가 필요합니다."}
          </div>

          {isIndividualTeamMode &&
            !canFormAutoTeams &&
            teamFormationMode === "AUTO" && (
              <div className="agot-api-notice" style={{ marginBottom: 16 }}>
                <span>
                  현재 출석 확인 선수({effectiveAttendedCount}명)로는 자동 팀
                  편성이 불가능합니다. 최소 4명 이상의 출석 확인 선수가
                  필요합니다.
                </span>
                <button
                  type="button"
                  className="agot-btn sm primary"
                  onClick={() => setTeamFormationMode("MANUAL")}
                >
                  수동 팀 편성 열기
                </button>
              </div>
            )}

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
                value={setMode}
                onChange={(e) => {
                  const nextMode = e.target.value as SetModeCode;
                  setSetMode(nextMode);
                }}
              >
                {SET_MODE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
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

            {isIndividualTeamMode && teamFormationMode === "AUTO" && (
              <div className="field">
                <label htmlFor="draw-auto-team-size">조별 인원 구성</label>
                <select
                  id="draw-auto-team-size"
                  value={autoTeamSize}
                  onChange={(e) => {
                    if (!compId) return;
                    setStoreAutoTeamSize(compId, Number(e.target.value));
                  }}
                >
                  {AUTO_TEAM_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}명
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <span>
                {isIndividualTeamMode ? "출석 확인 선수" : "출석 확인 팀"}
              </span>
              {isIndividualTeamMode ? (
                <div
                  style={{
                    minHeight: 43,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      fontSize: 20,
                      fontWeight: 800,
                      color: "#0f766e",
                      lineHeight: 1.2,
                    }}
                  >
                    {effectiveAttendedCount}명
                  </div>
                  {teamFormationMode === "AUTO" ? (
                    canFormAutoTeams ? (
                      <span
                        className="agot-pill teal"
                        style={{ width: "fit-content" }}
                      >
                        자동 편성 예정: {plannedAutoTeamSizes.length}팀 (
                        {formatTeamSizesSummary(plannedAutoTeamSizes)})
                      </span>
                    ) : (
                      <span
                        className="agot-pill amber"
                        style={{ width: "fit-content" }}
                      >
                        자동 편성 불가 (최소 4명 이상 필요)
                      </span>
                    )
                  ) : (
                    <span
                      className="agot-pill blue"
                      style={{ width: "fit-content" }}
                    >
                      수동 편성: {manualTeams.length}팀 (배정{" "}
                      {assignedMemberIds.size}명)
                    </span>
                  )}
                </div>
              ) : (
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
                  {isLoadingDraw ? (
                    <span
                      className="muted inline-flex items-center gap-1.5"
                      role="status"
                      style={{ fontSize: 12.5, fontWeight: 500 }}
                    >
                      <span
                        className="spinner"
                        style={{ width: 14, height: 14, borderWidth: 2 }}
                      />
                      불러오는 중…
                    </span>
                  ) : (
                    `${attendedEntryCount}팀`
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 수동 팀 편성 패널 */}
          {isIndividualTeamMode && teamFormationMode === "MANUAL" && (
            <div
              className="agot-no-print"
              style={{
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: 16,
                marginBottom: 18,
                background: "#f8fafc",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                  marginBottom: 12,
                }}
              >
                <div>
                  <h3 style={{ fontSize: 14.5, fontWeight: 800, color: "#0f172a" }}>
                    수동 팀 편성 ({manualTeams.length}팀 구성 · 배정{" "}
                    {assignedMemberIds.size}명 / 출석 {attendedPlayers.length}명)
                  </h3>
                  <p style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    각 팀은 최소 2명 이상, 전체 최소 2팀 이상 구성해야 합니다.
                    동일 선수는 중복 배정되지 않습니다.
                  </p>
                </div>
                <div className="agot-row-actions">
                  <button
                    type="button"
                    className="agot-btn sm primary"
                    onClick={handleAddManualTeam}
                  >
                    <Plus size={14} /> 팀 추가
                  </button>
                  <button
                    type="button"
                    className="agot-btn sm"
                    onClick={() => {
                      if (compId) resetStoreManualTeamAssignment(compId);
                      setCheckedUnassignedIds([]);
                    }}
                  >
                    배정 초기화
                  </button>
                </div>
              </div>

              {individualEntriesQuery.isPending ? (
                <div className="empty" role="status" style={{ minHeight: 90 }}>
                  <span className="spinner" />
                  출석 확인된 선수 목록을 불러오는 중입니다…
                </div>
              ) : attendedPlayers.length === 0 ? (
                <div className="agot-api-notice" style={{ marginBottom: 0 }}>
                  출석 확인된 개인 선등록 선수가 없습니다. 먼저{" "}
                  <strong>종목별 참가 등록</strong> 화면에서 선수 등록 및 출석
                  체크를 진행해주세요.
                </div>
              ) : (
                <div className="agot-two-col agot-manual-teams">
                  {/* 좌측: 미배정 선수 목록 */}
                  <div
                    className="agot-unassigned-panel"
                    style={{
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 9,
                      padding: 14,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        flexWrap: "wrap",
                        marginBottom: 10,
                      }}
                    >
                      <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
                        미배정 선수 ({unassignedPlayers.length}명)
                      </strong>
                      {checkedUnassignedIds.length > 0 && (
                        <button
                          type="button"
                          className="agot-btn sm primary"
                          onClick={handleAssignCheckedToActiveTeam}
                        >
                          선택 {checkedUnassignedIds.length}명 →{" "}
                          {Math.min(activeTeamIndex, manualTeams.length - 1) + 1}
                          팀 배정
                        </button>
                      )}
                    </div>

                    <div className="field" style={{ marginBottom: 10 }}>
                      <input
                        type="text"
                        value={playerKeyword}
                        onChange={(e) => setPlayerKeyword(e.target.value)}
                        placeholder="미배정 선수 검색 (이름, 부수, 소속)"
                        style={{ minHeight: 36, padding: "6px 10px", fontSize: 12.5 }}
                      />
                    </div>

                    <SelectAll
                      preserveHidden
                      ids={filteredUnassignedPlayers.map((p) => p.memberId)}
                      selected={checkedUnassignedIds}
                      onChange={setCheckedUnassignedIds}
                    />
                    {filteredUnassignedPlayers.length === 0 ? (
                      <div
                        className="agot-notice-box"
                        style={{ marginTop: 0, fontSize: 12 }}
                      >
                        {unassignedPlayers.length === 0
                          ? "출석 확인된 모든 선수가 팀에 배정되었습니다."
                          : "검색 조건에 맞는 미배정 선수가 없습니다."}
                      </div>
                    ) : (
                      <div className="agot-unassigned-list">
                        {filteredUnassignedPlayers.map((player) => {
                          const checked = checkedUnassignedIds.includes(
                            player.memberId,
                          );
                          return (
                            <div
                              key={player.memberId}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                padding: "8px 10px",
                                border: "1px solid #e2e8f0",
                                borderRadius: 7,
                                background: checked ? "#f0fdfa" : "#ffffff",
                                flexWrap: "wrap",
                              }}
                            >
                              <label
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                  cursor: "pointer",
                                  flex: 1,
                                  minWidth: 140,
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  style={{
                                    width: 15,
                                    height: 15,
                                    accentColor: "#0f766e",
                                  }}
                                  onChange={(e) => {
                                    setCheckedUnassignedIds((prev) =>
                                      e.target.checked
                                        ? [...prev, player.memberId]
                                        : prev.filter(
                                            (id) => id !== player.memberId,
                                          ),
                                    );
                                  }}
                                />
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
                                    {player.name}
                                  </div>
                                  <div style={{ fontSize: 11.5, color: "#64748b" }}>
                                    {player.division}
                                    {player.openDivision
                                      ? ` (오픈 ${player.openDivision})`
                                      : ""}
                                    {player.clubName
                                      ? ` · ${player.clubName}`
                                      : ""}
                                  </div>
                                </div>
                              </label>
                              <div className="agot-row-actions">
                                {manualTeams.map((_, teamIdx) => (
                                  <button
                                    key={teamIdx}
                                    type="button"
                                    className={`agot-btn sm ${
                                      activeTeamIndex === teamIdx ? "primary" : ""
                                    }`}
                                    style={{ padding: "3px 8px", fontSize: 11 }}
                                    onClick={() =>
                                      handleAssignPlayerToTeam(
                                        player.memberId,
                                        teamIdx,
                                      )
                                    }
                                  >
                                    {teamIdx + 1}팀
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 우측: 팀별 배정 카드 */}
                  <div className="agot-assigned-list">
                    {manualTeams.map((teamMemberIds, teamIdx) => {
                      const isActive = activeTeamIndex === teamIdx;
                      const isValidSize = teamMemberIds.length >= 2;
                      return (
                        <div
                          key={teamIdx}
                          onClick={() => setActiveTeamIndex(teamIdx)}
                          style={{
                            background: "#ffffff",
                            border: isActive
                              ? "2px solid #0f766e"
                              : "1px solid #e2e8f0",
                            borderRadius: 9,
                            padding: 12,
                            cursor: "pointer",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              marginBottom: 8,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
                                {teamIdx + 1}팀
                              </strong>
                              <span
                                className={`agot-pill ${
                                  isValidSize ? "teal" : "amber"
                                }`}
                              >
                                {teamMemberIds.length}명
                                {!isValidSize ? " (최소 2명)" : ""}
                              </span>
                              {isActive && (
                                <span className="agot-pill blue">선택됨</span>
                              )}
                            </div>
                            <div
                              className="agot-row-actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {teamMemberIds.length > 0 && (
                                <button
                                  type="button"
                                  className="agot-btn sm"
                                  style={{ padding: "2px 7px", fontSize: 11 }}
                                  onClick={() => handleClearManualTeam(teamIdx)}
                                >
                                  비우기
                                </button>
                              )}
                              {manualTeams.length > 2 && (
                                <button
                                  type="button"
                                  className="agot-btn sm danger-outline"
                                  style={{ padding: "2px 7px", fontSize: 11 }}
                                  aria-label={`${teamIdx + 1}팀 삭제`}
                                  onClick={() =>
                                    handleRemoveManualTeam(teamIdx)
                                  }
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </div>

                          {teamMemberIds.length === 0 ? (
                            <p style={{ fontSize: 12, color: "#94a3b8" }}>
                              좌측 미배정 선수에서 <strong>{teamIdx + 1}팀</strong>{" "}
                              버튼을 눌러 배정하세요.
                            </p>
                          ) : (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 5,
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {teamMemberIds.map((mid) => {
                                const p = playerById.get(mid);
                                return (
                                  <div
                                    key={mid}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: 6,
                                      padding: "5px 8px",
                                      borderRadius: 6,
                                      background: "#f8fafc",
                                      border: "1px solid #eef2f6",
                                      fontSize: 12.5,
                                    }}
                                  >
                                    <div>
                                      <strong>{p?.name ?? `선수 #${mid}`}</strong>
                                      {p && (
                                        <span
                                          style={{
                                            color: "#64748b",
                                            marginLeft: 6,
                                            fontSize: 11.5,
                                          }}
                                        >
                                          {p.division}
                                          {p.clubName ? ` · ${p.clubName}` : ""}
                                        </span>
                                      )}
                                    </div>
                                    <div className="agot-row-actions">
                                      <select
                                        aria-label={`${p?.name ?? mid} 팀 이동`}
                                        value={teamIdx}
                                        onChange={(e) =>
                                          handleMovePlayer(
                                            mid,
                                            teamIdx,
                                            Number(e.target.value),
                                          )
                                        }
                                        style={{
                                          minHeight: 26,
                                          padding: "2px 6px",
                                          fontSize: 11,
                                          width: "auto",
                                        }}
                                      >
                                        {manualTeams.map((_, idx) => (
                                          <option key={idx} value={idx}>
                                            {idx + 1}팀
                                          </option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        className="agot-btn sm"
                                        style={{
                                          padding: "2px 6px",
                                          fontSize: 11,
                                        }}
                                        aria-label={`${p?.name ?? mid} 배정 해제`}
                                        onClick={() =>
                                          handleRemovePlayerFromTeam(
                                            mid,
                                            teamIdx,
                                          )
                                        }
                                      >
                                        <X size={12} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 수동 편성 검증 요약 */}
              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                  fontSize: 12,
                }}
              >
                {isManualTeamsValid ? (
                  <span className="agot-pill teal">
                    편성 조건 충족: {manualTeams.length}팀 (
                    {manualTeams.map((t) => `${t.length}명`).join(", ")})
                  </span>
                ) : (
                  <span className="agot-pill amber">
                    편성 미완료:{" "}
                    {manualTeams.length < 2
                      ? "최소 2팀 이상 필요"
                      : `${underfilledTeamNumbers
                          .map((n) => `${n}팀`)
                          .join(", ")}에 최소 2명 이상 배정 필요`}
                  </span>
                )}
                {unassignedPlayers.length > 0 && (
                  <span style={{ color: "#64748b" }}>
                    미배정 출석 선수 {unassignedPlayers.length}명 남음
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="agot-row-actions agot-no-print">
            <button
              type="button"
              className="agot-btn primary"
              disabled={
                !activeCompetition ||
                isLoadingDraw ||
                busy ||
                (isIndividualTeamMode &&
                  teamFormationMode === "MANUAL" &&
                  !isManualTeamsValid) ||
                (isIndividualTeamMode &&
                  teamFormationMode === "AUTO" &&
                  (individualEntriesQuery.isPending || !canFormAutoTeams))
              }
              onClick={() => void executeGenerate(false)}
            >
              {busy
                ? "처리 중…"
                : isIndividualTeamMode && teamFormationMode === "MANUAL"
                  ? "수동 팀 편성으로 대진표 생성"
                  : draw?.hasDraw
                    ? "대진표 다시 생성"
                    : "대진표 생성"}
            </button>
            <button
              type="button"
              className="agot-btn danger-outline"
              disabled={
                !activeCompetition ||
                !draw?.hasDraw ||
                busy ||
                groupMatchRecordsExist
              }
              title={
                groupMatchRecordsExist
                  ? "예선 경기 기록이 존재하여 대진을 초기화할 수 없습니다."
                  : undefined
              }
              onClick={() => void executeReset()}
            >
              대진 초기화
            </button>
            <Link href="/match-records" className="agot-btn">
              예선 경기 기록
            </Link>
          </div>
          {draw?.hasDraw && groupMatchRecordsExist && (
            <p className="muted" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
              예선 경기 기록이 존재하여 대진 초기화를 사용할 수 없습니다.
            </p>
          )}
        </section>

        {/* 조 편성 결과 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2>조 편성 결과</h2>
              {!isLoadingDraw && draw?.hasDraw && (
                <span className="agot-pill teal">대진 생성 완료</span>
              )}
              {isRefreshingDraw && (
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
            {!isLoadingDraw && draw?.hasDraw && groups.length > 0 && (
              <div
                className="agot-row-actions agot-no-print"
                style={{ alignItems: "center" }}
              >
                {knockoutInProgress && (
                  <span className="agot-pill amber">
                    본선 진행 중 · 수정 불가
                  </span>
                )}
                <button
                  type="button"
                  className="agot-btn sm primary"
                  disabled={!isAdmin || busy || knockoutInProgress}
                  title={
                    knockoutInProgress
                      ? "본선 토너먼트 대진이 진행 중이어서 대진표를 수정할 수 없습니다."
                      : "조 편성(조 이동 및 팀 순서)을 수정합니다."
                  }
                  onClick={openEditGroupsModal}
                >
                  대진표 수정
                </button>
              </div>
            )}
          </div>

          {isLoadingDraw ? (
            <div className="empty" role="status">
              <span className="spinner" />
              조 편성 결과를 불러오는 중입니다…
            </div>
          ) : drawQuery.error ? (
            <div className="empty" role="alert">
              <strong>조 편성 결과를 불러오지 못했습니다</strong>
              <p>{drawQuery.error.message}</p>
              <button
                type="button"
                className="agot-btn"
                onClick={() => void drawQuery.refetch()}
              >
                다시 시도
              </button>
            </div>
          ) : groups.length === 0 ? (
            <div className="agot-notice-box">
              {draw?.hasDraw && format === "SINGLE_ELIMINATION"
                ? "단일 토너먼트 방식으로 생성되어 조 편성 없이 아래 본선 대진이 진행됩니다."
                : "아직 생성된 조 편성 결과가 없습니다. 위에서 설정을 확인한 뒤 대진표 생성 버튼을 눌러주세요."}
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
                      {g.entries.map((entry, i) => {
                        const isMultiMemberTeam =
                          (entry.members?.length ?? 0) > 1 ||
                          Boolean(entry.teamName);
                        return (
                          <li
                            key={entry.entryId}
                            style={{ alignItems: "flex-start" }}
                          >
                            <span
                              className="agot-slot-num"
                              style={{ marginTop: 2 }}
                            >
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >
                                {entry.teamName && (
                                  <span className="agot-pill teal">
                                    {entry.teamName}
                                  </span>
                                )}
                                <strong style={{ wordBreak: "keep-all" }}>
                                  {entry.teamName &&
                                  entry.displayName.startsWith(entry.teamName)
                                    ? entry.displayName
                                        .slice(entry.teamName.length)
                                        .trim() || entry.displayName
                                    : entry.displayName}
                                </strong>
                                {entry.teamGenerationType === "AUTO" && (
                                  <span
                                    className="agot-pill blue"
                                    style={{ fontSize: 10 }}
                                  >
                                    편성팀
                                  </span>
                                )}
                              </div>
                              {isMultiMemberTeam &&
                                entry.members &&
                                entry.members.length > 0 && (
                                  <div
                                    style={{
                                      display: "flex",
                                      flexWrap: "wrap",
                                      gap: 4,
                                      marginTop: 5,
                                    }}
                                  >
                                    {entry.members.map((m) => (
                                      <span
                                        key={m.memberId}
                                        className="agot-pill"
                                        style={{
                                          fontSize: 10.5,
                                          fontWeight: 500,
                                        }}
                                      >
                                        {m.name} ({m.division}
                                        {m.clubName ? ` · ${m.clubName}` : ""})
                                      </span>
                                    ))}
                                  </div>
                                )}
                            </div>
                          </li>
                        );
                      })}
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
            <div
              className="agot-bracket"
              role="region"
              aria-label="본선 토너먼트 대진표"
            >
              {knockout.map((round, roundIdx) => {
                const prevRound = roundIdx > 0 ? knockout[roundIdx - 1] : null;
                const nextRound =
                  roundIdx < knockout.length - 1 ? knockout[roundIdx + 1] : null;
                const isFinalRound =
                  roundIdx === knockout.length - 1 && round.matches.length === 1;
                const pairsIntoNext =
                  Boolean(nextRound) &&
                  nextRound!.matches.length * 2 === round.matches.length;
                const straightIntoNext =
                  Boolean(nextRound) &&
                  nextRound!.matches.length === round.matches.length;
                const hasIncomingFromPrev =
                  Boolean(prevRound) &&
                  (prevRound!.matches.length === round.matches.length * 2 ||
                    prevRound!.matches.length === round.matches.length);

                return (
                  <div className="agot-bracket-round" key={round.round}>
                    <div
                      className={`agot-bracket-round-header${isFinalRound ? " is-final" : ""}`}
                    >
                      <span>{round.roundLabel || `${round.round}라운드`}</span>
                      <span className="agot-bracket-round-count">
                        {round.matches.length}경기
                      </span>
                    </div>
                    <div
                      className="agot-bracket-round-body"
                      style={{
                        gridTemplateRows: `repeat(${Math.max(round.matches.length, 1)}, 1fr)`,
                      }}
                    >
                      {round.matches.map((m, matchIdx) => {
                        const raw = m as unknown as Record<string, unknown>;
                        const sideAName =
                          String(raw.sideAName ?? "미정") || "미정";
                        const sideBName =
                          String(raw.sideBName ?? "미정") || "미정";
                        const sideAEmpty = sideAName === "미정";
                        const sideBEmpty = sideBName === "미정";
                        const winnerSide =
                          raw.winnerSide === "A" || raw.winnerSide === "B"
                            ? raw.winnerSide
                            : null;
                        const hasScore =
                          typeof raw.sideASets === "number" &&
                          typeof raw.sideBSets === "number" &&
                          (raw.status === "COMPLETED" ||
                            raw.status === "IN_PROGRESS" ||
                            raw.sideASets > 0 ||
                            raw.sideBSets > 0);
                        const sideAScore = hasScore
                          ? Number(raw.sideASets)
                          : null;
                        const sideBScore = hasScore
                          ? Number(raw.sideBSets)
                          : null;

                        const slotClasses = ["agot-bracket-slot"];
                        if (hasIncomingFromPrev) {
                          slotClasses.push("has-incoming");
                        }
                        if (pairsIntoNext) {
                          slotClasses.push(
                            matchIdx % 2 === 0
                              ? "is-pair-top"
                              : "is-pair-bottom",
                          );
                        } else if (straightIntoNext) {
                          slotClasses.push("is-straight-out");
                        }

                        return (
                          <div
                            className={slotClasses.join(" ")}
                            key={String(
                              m.matchId ?? raw.matchCode ?? matchIdx,
                            )}
                          >
                            <div
                              className={`agot-bracket-match${isFinalRound ? " is-final" : ""}`}
                            >
                              <div className="agot-bracket-match-head">
                                <span>{String(raw.matchCode ?? "")}</span>
                                {isFinalRound && (
                                  <span className="agot-bracket-final-badge">
                                    결승전
                                  </span>
                                )}
                              </div>
                              <div
                                className={`agot-bracket-team${sideAEmpty ? " is-tbd" : ""}${winnerSide === "A" ? " is-winner" : ""}`}
                              >
                                <span className="agot-bracket-team-name">
                                  {sideAName}
                                </span>
                                {sideAScore !== null && (
                                  <span className="agot-bracket-team-score">
                                    {sideAScore}
                                  </span>
                                )}
                              </div>
                              <div
                                className={`agot-bracket-team${sideBEmpty ? " is-tbd" : ""}${winnerSide === "B" ? " is-winner" : ""}`}
                              >
                                <span className="agot-bracket-team-name">
                                  {sideBName}
                                </span>
                                {sideBScore !== null && (
                                  <span className="agot-bracket-team-score">
                                    {sideBScore}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </QueryState>

      {/* 조 편성 대진표 수정 모달 */}
      {isEditGroupsOpen && (
        <Modal
          titleId="agot-edit-groups-title"
          wide
          onClose={() => {
            if (!savingGroupEdit) setIsEditGroupsOpen(false);
          }}
        >
          <div className="agot-modal-header">
            <h2 id="agot-edit-groups-title">
              대진표 수정 — {activeCompetition?.name}
            </h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              disabled={savingGroupEdit}
              onClick={() => setIsEditGroupsOpen(false)}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSaveGroupEdit}>
            <div className="agot-notice-box" style={{ marginTop: 0, marginBottom: 14 }}>
              각 팀의 소속 조를 변경(예: A조 ↔ B조)하거나 조 내 순서를 조정한 뒤 저장하세요.
              본선 토너먼트 대진이 진행 중인 경우에는 수정할 수 없습니다.
            </div>

            <div className="agot-group-grid" style={{ maxHeight: "55vh", overflowY: "auto" }}>
              {groupEditDraft.map((g) => (
                <div className="agot-group-box" key={g.groupId}>
                  <div className="agot-group-box-head">
                    <h3>{g.groupName}</h3>
                    <span
                      className={`agot-pill ${g.entries.length < 2 ? "amber" : "teal"}`}
                    >
                      {g.entries.length}팀
                    </span>
                  </div>

                  {g.entries.length === 0 ? (
                    <p className="muted">배정된 팀이 없습니다.</p>
                  ) : (
                    <ol className="agot-group-list">
                      {g.entries.map((entry, idx) => (
                        <li
                          key={entry.entryId}
                          style={{
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              minWidth: 0,
                              flex: 1,
                            }}
                          >
                            <span className="agot-slot-num">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <strong
                              style={{
                                fontSize: 13,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                              title={entry.displayName}
                            >
                              {entry.displayName}
                            </strong>
                          </div>

                          <div
                            className="agot-row-actions"
                            style={{ gap: 4, flexShrink: 0 }}
                          >
                            {groupEditDraft.length > 1 && (
                              <select
                                aria-label={`${entry.displayName} 조 변경`}
                                value={g.groupId}
                                disabled={savingGroupEdit}
                                style={{
                                  padding: "3px 6px",
                                  fontSize: 12,
                                  borderRadius: 6,
                                  border: "1px solid var(--line)",
                                  background: "var(--surface)",
                                }}
                                onChange={(e) => {
                                  const nextGroupId = Number(e.target.value);
                                  setGroupEditError("");
                                  setGroupEditDraft((prev) =>
                                    moveEntryBetweenGroups(
                                      prev,
                                      entry.entryId,
                                      g.groupId,
                                      nextGroupId,
                                    ),
                                  );
                                }}
                              >
                                {groupEditDraft.map((opt) => (
                                  <option key={opt.groupId} value={opt.groupId}>
                                    {opt.groupName}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              className="agot-btn sm"
                              aria-label={`${entry.displayName} 위로 이동`}
                              disabled={savingGroupEdit || idx === 0}
                              onClick={() =>
                                setGroupEditDraft((prev) =>
                                  reorderEntryInGroup(
                                    prev,
                                    g.groupId,
                                    entry.entryId,
                                    "up",
                                  ),
                                )
                              }
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="agot-btn sm"
                              aria-label={`${entry.displayName} 아래로 이동`}
                              disabled={
                                savingGroupEdit || idx === g.entries.length - 1
                              }
                              onClick={() =>
                                setGroupEditDraft((prev) =>
                                  reorderEntryInGroup(
                                    prev,
                                    g.groupId,
                                    entry.entryId,
                                    "down",
                                  ),
                                )
                              }
                            >
                              ▼
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ))}
            </div>

            {groupEditError && (
              <p className="alert" role="alert" style={{ marginTop: 12 }}>
                {groupEditError}
              </p>
            )}

            <div className="agot-modal-footer">
              <button
                type="button"
                className="agot-btn"
                disabled={savingGroupEdit}
                onClick={() => {
                  setGroupEditError("");
                  setGroupEditDraft(createGroupEditDraft(groups));
                }}
              >
                원래대로
              </button>
              <button
                type="button"
                className="agot-btn"
                disabled={savingGroupEdit}
                onClick={() => setIsEditGroupsOpen(false)}
              >
                취소
              </button>
              <button
                type="submit"
                className="agot-btn primary"
                disabled={savingGroupEdit}
              >
                {savingGroupEdit ? "저장 중…" : "대진표 저장"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* 플로팅 에러 / 성공 토스트 */}
      {(error || feedback) && (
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
