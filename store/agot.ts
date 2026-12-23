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

interface AgotSelectionState {
  selectedTournamentKey: string;
  selectedCompetitionByTournament: Record<string, string>;
  setSelectedTournamentKey: (key: string) => void;
  setSelectedCompetitionId: (tournamentKey: string, competitionId: string) => void;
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
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/competitions`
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
