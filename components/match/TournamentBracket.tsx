"use client";
import { useState } from "react";
import Link from "next/link";
import type { Match } from "@/lib/types";
import { names } from "@/lib/format";
import { StatusBadge } from "@/components/common/StatusBadge";
import { printCurrentView } from "@/lib/export";
import { Printer, ClipboardEdit } from "lucide-react";

const ROUND_ORDER = [
  "예선",
  "본선",
  "32강",
  "16강",
  "8강",
  "4강",
  "준결승",
  "결승",
];

function roundLabel(raw: string | number): string {
  const s = String(raw ?? "");
  if (s === "16") return "16강";
  if (s === "8") return "8강";
  if (s === "4") return "4강";
  if (s === "2") return "결승";
  return s || "예선";
}

export function TournamentBracket({ matches }: { matches: Match[] }) {
  const normalized = matches.map((m) => ({
    ...m,
    roundName: roundLabel(m.matchRound),
  }));

  const rounds = [...new Set(normalized.map((m) => m.roundName))].sort(
    (a, b) =>
      (ROUND_ORDER.includes(a) ? ROUND_ORDER.indexOf(a) : 99) -
      (ROUND_ORDER.includes(b) ? ROUND_ORDER.indexOf(b) : 99),
  );

  const [selectedRound, setSelectedRound] = useState<string>("ALL");

  const visibleRounds =
    selectedRound === "ALL" ? rounds : rounds.filter((r) => r === selectedRound);

  return (
    <div className="space-y-4">
      {/* SCR-012 라운드 탭 + 대진 인쇄 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="라운드 선택">
          <button
            type="button"
            role="tab"
            aria-selected={selectedRound === "ALL"}
            className={`button small ${selectedRound === "ALL" ? "" : "secondary"}`}
            onClick={() => setSelectedRound("ALL")}
          >
            전체 라운드
          </button>
          {rounds.map((r) => {
            const roundMatches = normalized.filter((m) => m.roundName === r);
            const allDone =
              roundMatches.length > 0 &&
              roundMatches.every((m) => m.status === "COMPLETED");
            const inProg = roundMatches.some((m) => m.status === "IN_PROGRESS");
            return (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={selectedRound === r}
                className={`button small ${selectedRound === r ? "" : "secondary"}`}
                onClick={() => setSelectedRound(r)}
              >
                {r}{" "}
                <span className="text-[11px] opacity-75">
                  ({allDone ? "완료" : inProg ? "진행" : "예정"})
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="button secondary small"
          onClick={printCurrentView}
        >
          <Printer size={14} />
          대진 인쇄
        </button>
      </div>

      {/* 브래킷 컬럼 */}
      <div className="bracket">
        {visibleRounds.map((round) => (
          <section key={round} className="bracket-round">
            <h3>{round}</h3>
            {normalized
              .filter((m) => m.roundName === round)
              .map((m) => {
                const sideAEmpty = !m.sideA || m.sideA.length === 0;
                const sideBEmpty = !m.sideB || m.sideB.length === 0;
                const isBye =
                  (sideAEmpty && !sideBEmpty) || (!sideAEmpty && sideBEmpty);
                const sideALabel = sideAEmpty
                  ? isBye
                    ? "BYE (부전승)"
                    : "TBD"
                  : names(m.sideA);
                const sideBLabel = sideBEmpty
                  ? isBye
                    ? "BYE (부전승)"
                    : "TBD"
                  : names(m.sideB);

                return (
                  <div className="bracket-match" key={m.matchId}>
                    <div className="flex items-center justify-between text-[11px] text-stone-500 mb-1">
                      <span className="font-mono">
                        M-{String(m.matchId).padStart(2, "0")}
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <Link href={`/matches/${m.matchId}`} className="block space-y-1">
                      <span
                        className={
                          m.winnerSide === "A"
                            ? "font-bold text-emerald-800"
                            : ""
                        }
                      >
                        {sideALabel} <b>{sideAEmpty ? "-" : m.sideAWins}</b>
                      </span>
                      <span
                        className={
                          m.winnerSide === "B"
                            ? "font-bold text-emerald-800"
                            : ""
                        }
                      >
                        {sideBLabel} <b>{sideBEmpty ? "-" : m.sideBWins}</b>
                      </span>
                    </Link>
                    <div className="mt-2 pt-1.5 border-t border-stone-100 flex justify-end gap-2 text-[11px]">
                      <Link
                        href={`/matches/${m.matchId}/sets`}
                        className="text-link inline-flex items-center gap-1 font-semibold"
                      >
                        <ClipboardEdit size={11} />
                        결과입력
                      </Link>
                      <Link
                        href={`/matches/${m.matchId}`}
                        className="text-stone-500 hover:underline"
                      >
                        상세
                      </Link>
                    </div>
                  </div>
                );
              })}
          </section>
        ))}
      </div>
    </div>
  );
}
