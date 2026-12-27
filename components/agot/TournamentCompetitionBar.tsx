"use client";
import { useMemo, type ReactNode } from "react";
import type {
  EventCriteriaResponse,
  NormalizedAgotCompetition,
  NormalizedAgotTournament,
} from "@/lib/agotData";

interface BarProps {
  tournaments: NormalizedAgotTournament[];
  activeTournament: NormalizedAgotTournament | null;
  onSelectTournament: (key: string) => void;
  competitions: NormalizedAgotCompetition[];
  activeCompetition: NormalizedAgotCompetition | null;
  onSelectCompetition: (competitionId: string) => void;
  availableCriteria?: EventCriteriaResponse[];
  onSelectCriterion?: (criteriaId: number) => void;
  competitionSelectDisabled?: boolean;
  children?: ReactNode;
}

const CRITERIA_OPTION_PREFIX = "criteria:";

export function TournamentCompetitionBar({
  tournaments,
  activeTournament,
  onSelectTournament,
  competitions,
  activeCompetition,
  onSelectCompetition,
  availableCriteria,
  onSelectCriterion,
  competitionSelectDisabled = false,
  children,
}: BarProps) {
  const showCriteriaOptions = Boolean(availableCriteria && onSelectCriterion);

  const unregisteredCriteria = useMemo(() => {
    if (!showCriteriaOptions || !availableCriteria) return [];
    const existingNames = new Set(
      competitions.map((c) => c.name.trim()).filter(Boolean),
    );
    return availableCriteria.filter(
      (cr) => !existingNames.has(cr.name.trim()),
    );
  }, [showCriteriaOptions, availableCriteria, competitions]);

  const hasAnyCompetitionOption = showCriteriaOptions
    ? competitions.length > 0 || unregisteredCriteria.length > 0
    : competitions.length > 0;

  return (
    <section className="agot-card">
      <div className="agot-card-header">
        <h2>대회 및 종목 선택</h2>
      </div>
      <div className="agot-select-grid">
        <div className="field">
          <label htmlFor="agot-tournament-select">대회 선택</label>
          <select
            id="agot-tournament-select"
            value={activeTournament?.key ?? ""}
            onChange={(e) => onSelectTournament(e.target.value)}
            disabled={!tournaments.length}
          >
            {!tournaments.length ? (
              <option value="">등록된 대회가 없습니다</option>
            ) : (
              tournaments.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.name} ({t.startDate || t.year})
                </option>
              ))
            )}
          </select>
        </div>
        <div className="field">
          <label htmlFor="agot-competition-select">종목 선택</label>
          <select
            id="agot-competition-select"
            value={activeCompetition?.competitionId ?? ""}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith(CRITERIA_OPTION_PREFIX)) {
                const id = Number(val.slice(CRITERIA_OPTION_PREFIX.length));
                if (Number.isFinite(id) && id > 0) {
                  onSelectCriterion?.(id);
                }
                return;
              }
              if (val) {
                onSelectCompetition(val);
              }
            }}
            disabled={competitionSelectDisabled || !hasAnyCompetitionOption}
          >
            {!hasAnyCompetitionOption ? (
              <option value="">등록된 운영 종목이 없습니다</option>
            ) : showCriteriaOptions ? (
              <>
                {competitions.length === 0 && unregisteredCriteria.length > 0 && (
                  <option value="" disabled>
                    종목을 선택하세요
                  </option>
                )}
                {competitions.length > 0 && (
                  <optgroup label="현재 대회 등록 종목">
                    {competitions.map((c) => (
                      <option key={c.competitionId} value={c.competitionId}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {unregisteredCriteria.length > 0 && (
                  <optgroup label="종목 및 참가 기준 (선택 시 대회에 추가)">
                    {unregisteredCriteria.map((cr) => (
                      <option
                        key={`${CRITERIA_OPTION_PREFIX}${cr.criteriaId}`}
                        value={`${CRITERIA_OPTION_PREFIX}${cr.criteriaId}`}
                      >
                        {cr.categoryLabel} · {cr.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </>
            ) : (
              competitions.map((c) => (
                <option key={c.competitionId} value={c.competitionId}>
                  {c.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>
      {children}
    </section>
  );
}
