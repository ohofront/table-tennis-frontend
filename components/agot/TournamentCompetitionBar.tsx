"use client";
import type { ReactNode } from "react";
import type {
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
  children?: ReactNode;
}

export function TournamentCompetitionBar({
  tournaments,
  activeTournament,
  onSelectTournament,
  competitions,
  activeCompetition,
  onSelectCompetition,
  children,
}: BarProps) {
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
            onChange={(e) => onSelectCompetition(e.target.value)}
            disabled={!competitions.length}
          >
            {!competitions.length ? (
              <option value="">등록된 운영 종목이 없습니다</option>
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

export function PendingApiBanner({
  endpoint,
  description,
}: {
  endpoint: string;
  description: string;
}) {
  return (
    <div className="agot-api-notice" role="note">
      <span className="agot-pill amber">API 연동 예정</span>
      <span>
        <strong>{endpoint}</strong> — {description}
      </span>
    </div>
  );
}
