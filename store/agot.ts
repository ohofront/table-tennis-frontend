"use client";
import { create } from "zustand";
import { useEffect, useMemo } from "react";
import { useList } from "@/hooks/useApi";
import type { Competition, Tournament } from "@/lib/types";
import {
  normalizeAgotCompetition,
  normalizeAgotTournament,
  type NormalizedAgotCompetition,
  type NormalizedAgotTournament,
} from "@/lib/agotData";
import { sanitizeAutoTeamSize } from "@/lib/autoTeamFormation";
import { sanitizeSetMode, type SetModeCode } from "@/lib/scoring";

export type TeamFormationMode = "AUTO" | "MANUAL";

export interface ManualTeamDraft {
  mode: TeamFormationMode;
  teams: number[][];
  activeTeamIndex: number;
}

export const DEFAULT_MANUAL_TEAM_DRAFT: ManualTeamDraft = {
  mode: "AUTO",
  teams: [[], []],
  activeTeamIndex: 0,
};

export const MANUAL_TEAM_DRAFTS_STORAGE_KEY = "agot_manual_team_drafts_v1";
export const AUTO_TEAM_SIZE_STORAGE_KEY = "agot_auto_team_sizes_v1";
export const SET_MODE_STORAGE_KEY = "agot_set_modes_v1";

export function sanitizeManualTeamDraft(raw: unknown): ManualTeamDraft {
  if (!raw || typeof raw !== "object") {
    return {
      mode: DEFAULT_MANUAL_TEAM_DRAFT.mode,
      teams: [[], []],
      activeTeamIndex: 0,
    };
  }
  const obj = raw as Record<string, unknown>;
  const mode: TeamFormationMode = obj.mode === "MANUAL" ? "MANUAL" : "AUTO";

  const seen = new Set<number>();
  let teams: number[][];
  if (Array.isArray(obj.teams)) {
    teams = obj.teams.map((team) => {
      if (!Array.isArray(team)) return [];
      const cleaned: number[] = [];
      for (const id of team) {
        if (typeof id === "number" && Number.isFinite(id) && !seen.has(id)) {
          seen.add(id);
          cleaned.push(id);
        }
      }
      return cleaned;
    });
    while (teams.length < 2) {
      teams.push([]);
    }
  } else {
    teams = [[], []];
  }

  const rawIndex = obj.activeTeamIndex;
  const activeTeamIndex =
    typeof rawIndex === "number" && Number.isFinite(rawIndex)
      ? Math.min(Math.max(0, Math.trunc(rawIndex)), teams.length - 1)
      : 0;

  return { mode, teams, activeTeamIndex };
}

function loadManualTeamDrafts(): Record<string, ManualTeamDraft> {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(MANUAL_TEAM_DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, ManualTeamDraft> = {};
    for (const [compId, draft] of Object.entries(parsed)) {
      if (!compId) continue;
      result[compId] = sanitizeManualTeamDraft(draft);
    }
    return result;
  } catch {
    return {};
  }
}

function persistManualTeamDrafts(drafts: Record<string, ManualTeamDraft>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MANUAL_TEAM_DRAFTS_STORAGE_KEY,
      JSON.stringify(drafts),
    );
  } catch {
    // ignore storage errors
  }
}

function loadAutoTeamSizes(): Record<string, number> {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(AUTO_TEAM_SIZE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, number> = {};
    for (const [compId, size] of Object.entries(parsed)) {
      if (!compId) continue;
      result[compId] = sanitizeAutoTeamSize(size);
    }
    return result;
  } catch {
    return {};
  }
}

function persistAutoTeamSizes(sizes: Record<string, number>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      AUTO_TEAM_SIZE_STORAGE_KEY,
      JSON.stringify(sizes),
    );
  } catch {
    // ignore storage errors
  }
}

function loadSetModes(): Record<string, SetModeCode> {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(SET_MODE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, SetModeCode> = {};
    for (const [compId, mode] of Object.entries(parsed)) {
      if (!compId) continue;
      const sanitized = sanitizeSetMode(mode);
      if (sanitized) result[compId] = sanitized;
    }
    return result;
  } catch {
    return {};
  }
}

function persistSetModes(modes: Record<string, SetModeCode>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SET_MODE_STORAGE_KEY, JSON.stringify(modes));
  } catch {
    // ignore storage errors
  }
}

interface AgotSelectionState {
  selectedTournamentKey: string;
  selectedCompetitionByTournament: Record<string, string>;
  manualTeamDraftByCompetition: Record<string, ManualTeamDraft>;
  autoTeamSizeByCompetition: Record<string, number>;
  setModeByCompetition: Record<string, SetModeCode>;
  manualTeamDraftsHydrated: boolean;
  setSelectedTournamentKey: (key: string) => void;
  setSelectedCompetitionId: (tournamentKey: string, competitionId: string) => void;
  hydrateManualTeamDrafts: () => void;
  setAutoTeamSize: (competitionId: string, size: number) => void;
  setCompetitionSetMode: (competitionId: string, mode: SetModeCode) => void;
  setManualTeamMode: (competitionId: string, mode: TeamFormationMode) => void;
  setManualTeams: (
    competitionId: string,
    updater: number[][] | ((prev: number[][]) => number[][]),
  ) => void;
  setManualActiveTeamIndex: (
    competitionId: string,
    updater: number | ((prev: number) => number),
  ) => void;
  resetManualTeamAssignment: (competitionId: string) => void;
  clearManualTeamDraft: (competitionId: string) => void;
}

const STORAGE_KEY = "agot_active_selection_v1";

function loadInitial(): {
  selectedTournamentKey: string;
  selectedCompetitionByTournament: Record<string, string>;
} {
  if (typeof window === "undefined") {
    return { selectedTournamentKey: "", selectedCompetitionByTournament: {} };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { selectedTournamentKey: "", selectedCompetitionByTournament: {} };
    }
    const parsed = JSON.parse(raw);
    return {
      selectedTournamentKey: String(parsed.selectedTournamentKey ?? ""),
      selectedCompetitionByTournament:
        parsed.selectedCompetitionByTournament &&
        typeof parsed.selectedCompetitionByTournament === "object"
          ? parsed.selectedCompetitionByTournament
          : {},
    };
  } catch {
    return { selectedTournamentKey: "", selectedCompetitionByTournament: {} };
  }
}

function persistState(
  selectedTournamentKey: string,
  selectedCompetitionByTournament: Record<string, string>,
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selectedTournamentKey,
        selectedCompetitionByTournament,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export const useAgotStore = create<AgotSelectionState>((set, get) => ({
  selectedTournamentKey: "",
  selectedCompetitionByTournament: {},
  manualTeamDraftByCompetition: {},
  autoTeamSizeByCompetition: {},
  setModeByCompetition: {},
  manualTeamDraftsHydrated: false,
  setSelectedTournamentKey: (key) => {
    set({ selectedTournamentKey: key });
    persistState(key, get().selectedCompetitionByTournament);
  },
  setSelectedCompetitionId: (tournamentKey, competitionId) => {
    const next = {
      ...get().selectedCompetitionByTournament,
      [tournamentKey]: competitionId,
    };
    set({ selectedCompetitionByTournament: next });
    persistState(get().selectedTournamentKey, next);
  },
  hydrateManualTeamDrafts: () => {
    if (get().manualTeamDraftsHydrated) return;
    const stored = loadManualTeamDrafts();
    const merged = {
      ...stored,
      ...get().manualTeamDraftByCompetition,
    };
    const storedSizes = loadAutoTeamSizes();
    const mergedSizes = {
      ...storedSizes,
      ...get().autoTeamSizeByCompetition,
    };
    const storedModes = loadSetModes();
    const mergedModes = {
      ...storedModes,
      ...get().setModeByCompetition,
    };
    set({
      manualTeamDraftByCompetition: merged,
      autoTeamSizeByCompetition: mergedSizes,
      setModeByCompetition: mergedModes,
      manualTeamDraftsHydrated: true,
    });
  },
  setAutoTeamSize: (competitionId, size) => {
    if (!competitionId) return;
    const sanitized = sanitizeAutoTeamSize(size);
    const current = get().autoTeamSizeByCompetition;
    if (current[competitionId] === sanitized) return;
    const next = {
      ...current,
      [competitionId]: sanitized,
    };
    set({ autoTeamSizeByCompetition: next });
    persistAutoTeamSizes(next);
  },
  setCompetitionSetMode: (competitionId, mode) => {
    if (!competitionId) return;
    const sanitized = sanitizeSetMode(mode);
    if (!sanitized) return;
    const current = get().setModeByCompetition;
    if (current[competitionId] === sanitized) return;
    const next = {
      ...current,
      [competitionId]: sanitized,
    };
    set({ setModeByCompetition: next });
    persistSetModes(next);
  },
  setManualTeamMode: (competitionId, mode) => {
    if (!competitionId) return;
    const current = get().manualTeamDraftByCompetition;
    const existing = current[competitionId];
    if (existing && existing.mode === mode) return;
    const prev = existing ?? DEFAULT_MANUAL_TEAM_DRAFT;
    const next = {
      ...current,
      [competitionId]: { ...prev, mode },
    };
    set({ manualTeamDraftByCompetition: next });
    persistManualTeamDrafts(next);
  },
  setManualTeams: (competitionId, updater) => {
    if (!competitionId) return;
    const current = get().manualTeamDraftByCompetition;
    const prev = current[competitionId] ?? DEFAULT_MANUAL_TEAM_DRAFT;
    const nextTeamsRaw =
      typeof updater === "function" ? updater(prev.teams) : updater;
    if (nextTeamsRaw === prev.teams) return;
    const nextTeams =
      nextTeamsRaw.length >= 2
        ? nextTeamsRaw
        : [
            ...nextTeamsRaw,
            ...Array.from({ length: 2 - nextTeamsRaw.length }, () => []),
          ];
    const nextActiveTeamIndex = Math.min(
      Math.max(0, prev.activeTeamIndex),
      nextTeams.length - 1,
    );
    const next = {
      ...current,
      [competitionId]: {
        ...prev,
        teams: nextTeams,
        activeTeamIndex: nextActiveTeamIndex,
      },
    };
    set({ manualTeamDraftByCompetition: next });
    persistManualTeamDrafts(next);
  },
  setManualActiveTeamIndex: (competitionId, updater) => {
    if (!competitionId) return;
    const current = get().manualTeamDraftByCompetition;
    const existing = current[competitionId];
    const prev = existing ?? DEFAULT_MANUAL_TEAM_DRAFT;
    const rawIdx =
      typeof updater === "function" ? updater(prev.activeTeamIndex) : updater;
    const maxIdx = Math.max(0, prev.teams.length - 1);
    const nextIdx =
      typeof rawIdx === "number" && Number.isFinite(rawIdx)
        ? Math.min(Math.max(0, Math.trunc(rawIdx)), maxIdx)
        : 0;
    if (existing && existing.activeTeamIndex === nextIdx) return;
    const next = {
      ...current,
      [competitionId]: { ...prev, activeTeamIndex: nextIdx },
    };
    set({ manualTeamDraftByCompetition: next });
    persistManualTeamDrafts(next);
  },
  resetManualTeamAssignment: (competitionId) => {
    if (!competitionId) return;
    const current = get().manualTeamDraftByCompetition;
    const prev = current[competitionId] ?? DEFAULT_MANUAL_TEAM_DRAFT;
    const next = {
      ...current,
      [competitionId]: {
        ...prev,
        teams: [[], []],
        activeTeamIndex: 0,
      },
    };
    set({ manualTeamDraftByCompetition: next });
    persistManualTeamDrafts(next);
  },
  clearManualTeamDraft: (competitionId) => {
    if (!competitionId) return;
    const current = get().manualTeamDraftByCompetition;
    const currentSizes = get().autoTeamSizeByCompetition;
    const currentModes = get().setModeByCompetition;
    const hasDraft = competitionId in current;
    const hasSize = competitionId in currentSizes;
    const hasMode = competitionId in currentModes;
    if (!hasDraft && !hasSize && !hasMode) return;
    if (hasDraft) {
      const next = { ...current };
      delete next[competitionId];
      set({ manualTeamDraftByCompetition: next });
      persistManualTeamDrafts(next);
    }
    if (hasSize) {
      const nextSizes = { ...currentSizes };
      delete nextSizes[competitionId];
      set({ autoTeamSizeByCompetition: nextSizes });
      persistAutoTeamSizes(nextSizes);
    }
    if (hasMode) {
      const nextModes = { ...currentModes };
      delete nextModes[competitionId];
      set({ setModeByCompetition: nextModes });
      persistSetModes(nextModes);
    }
  },
}));

/**
 * 전역 선택 대회 + 종목 자동 동기화 훅
 */
export function useActiveTournament(loadCompetitions = true) {
  const {
    selectedTournamentKey,
    selectedCompetitionByTournament,
    setSelectedTournamentKey,
    setSelectedCompetitionId,
  } = useAgotStore();

  useEffect(() => {
    const init = loadInitial();
    if (init.selectedTournamentKey && !useAgotStore.getState().selectedTournamentKey) {
      useAgotStore.setState(init);
    }
  }, []);

  const tournamentsQuery = useList<Tournament>("/tournaments");
  const tournaments: NormalizedAgotTournament[] = useMemo(
    () => (tournamentsQuery.data ?? []).map(normalizeAgotTournament),
    [tournamentsQuery.data],
  );

  const activeTournament: NormalizedAgotTournament | null = useMemo(() => {
    if (!tournaments.length) return null;
    return (
      tournaments.find((t) => t.key === selectedTournamentKey) ?? tournaments[0]
    );
  }, [tournaments, selectedTournamentKey]);

  useEffect(() => {
    if (activeTournament && activeTournament.key !== selectedTournamentKey) {
      setSelectedTournamentKey(activeTournament.key);
    }
  }, [activeTournament, selectedTournamentKey, setSelectedTournamentKey]);

  const competitionsPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions?size=100`
    : "";
  const competitionsQuery = useList<Competition>(
    competitionsPath,
    Boolean(loadCompetitions && activeTournament),
  );

  const competitions: NormalizedAgotCompetition[] = useMemo(
    () => (competitionsQuery.data ?? []).map(normalizeAgotCompetition),
    [competitionsQuery.data],
  );

  const storedCompId = activeTournament
    ? selectedCompetitionByTournament[activeTournament.key] ?? ""
    : "";

  const activeCompetition: NormalizedAgotCompetition | null = useMemo(() => {
    if (!competitions.length) return null;
    return (
      competitions.find((c) => c.competitionId === storedCompId) ??
      competitions[0]
    );
  }, [competitions, storedCompId]);

  useEffect(() => {
    if (
      activeTournament &&
      activeCompetition &&
      competitionsQuery.isSuccess &&
      !competitionsQuery.isFetching &&
      storedCompId !== activeCompetition.competitionId
    ) {
      setSelectedCompetitionId(
        activeTournament.key,
        activeCompetition.competitionId,
      );
    }
  }, [
    activeTournament,
    activeCompetition,
    competitionsQuery.isSuccess,
    competitionsQuery.isFetching,
    storedCompId,
    setSelectedCompetitionId,
  ]);

  return {
    tournamentsQuery,
    tournaments,
    activeTournament,
    selectTournament: setSelectedTournamentKey,
    competitionsQuery,
    competitions,
    activeCompetition,
    selectCompetition: (competitionId: string) => {
      if (activeTournament) {
        setSelectedCompetitionId(activeTournament.key, competitionId);
      }
    },
  };
}
