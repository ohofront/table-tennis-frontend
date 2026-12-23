"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useList } from "@/hooks/useApi";
import { api, json, list } from "@/lib/api";
import type { Group, Match, Player } from "@/lib/types";
import { useActiveTournament } from "@/store/agot";
import { normalizeAgotParticipant } from "@/lib/agotData";
import { normalizePlayer } from "@/components/screens/Players";
import {
  PendingApiBanner,
  TournamentCompetitionBar,
} from "@/components/agot/TournamentCompetitionBar";
import { QueryState } from "@/components/common/QueryState";
import { useAuth } from "@/store/auth";

export function AgotDraws() {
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

  const [format, setFormat] = useState<
    "GROUP_STAGE" | "ROUND_ROBIN" | "SINGLE_ELIMINATION"
  >("GROUP_STAGE");
  const [groupCount, setGroupCount] = useState(2);
  const [qualifyCount, setQualifyCount] = useState(2);
  const [bestOf, setBestOf] = useState(5);
  const [tableCount, setTableCount] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const usersQuery = useList<Player>("/users");
  const participantsPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants`
    : "";
  const participantsQuery = useList<Record<string, unknown>>(
    participantsPath,
    Boolean(activeTournament),
  );

  const compId = activeCompetition?.competitionId ?? "";
  const groupsQuery = useList<Group>(
    `/competitions/${compId}/groups`,
    Boolean(compId),
  );
  const matchesQuery = useList<Match>(
    `/competitions/${compId}/matches`,
    Boolean(compId),
  );

  const groupParticipantQueries = useQueries({
    queries: (groupsQuery.data ?? []).map((g) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? "");
      return {
        queryKey: [`/groups/${gid}/participants`],
        queryFn: ({ signal }: { signal?: AbortSignal }) =>
          list<Record<string, unknown>>(`/groups/${gid}/participants`, signal),
        enabled: Boolean(gid && (!g.participants || g.participants.length === 0)),
      };
    }),
  });

  const usersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const u of usersQuery.data ?? []) {
      const norm = normalizePlayer(u);
      map.set(norm.userId, norm);
    }
    return map;
  }, [usersQuery.data]);

  const attendedEntries = useMemo(() => {
    if (!activeCompetition) return [];
    return (participantsQuery.data ?? [])
      .map((p) => normalizeAgotParticipant(p, usersById))
      .filter(
        (p) =>
          (!p.divisionField || p.divisionField === activeCompetition.name) &&
          !p.notes.includes("[미출석]"),
      );
  }, [participantsQuery.data, usersById, activeCompetition]);

  const normalizedGroups = useMemo(() => {
    return (groupsQuery.data ?? []).map((g, idx) => {
      const raw = g as unknown as Record<string, unknown>;
      const gid = String(g.groupId ?? raw.id ?? idx + 1);
      const name = String(
        g.name || raw.groupName || `${String.fromCharCode(65 + idx)}조`,
      );
      const embedded = Array.isArray(g.participants) ? g.participants : [];
      const fetched = groupParticipantQueries[idx]?.data ?? [];
      const members =
        embedded.length > 0
          ? embedded.map((p) => normalizePlayer(p).name)
          : fetched.map(
              (item) => normalizeAgotParticipant(item, usersById).name,
            );
      return {
        groupId: gid,
        name,
        members,
      };
    });
  }, [groupsQuery.data, groupParticipantQueries, usersById]);

  async function refreshDrawData() {
    if (!compId) return;
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: [`/competitions/${compId}/groups`],
      }),
      queryClient.invalidateQueries({
        queryKey: [`/competitions/${compId}/matches`],
      }),
    ]);
  }

  async function handleGenerateDraw() {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진표를 생성할 수 있습니다.");
      return;
    }
    if (attendedEntries.length < 2) {
      setError("출석 확인된 참가팀이 최소 2팀 이상이어야 대진표를 생성할 수 있습니다.");
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      if (format === "GROUP_STAGE") {
        await api(
          `/competitions/${compId}/groups/auto-assign`,
          json("POST", {
            groupCount: Math.max(1, groupCount),
            seedByRanking: false,
            assignMode: "RANDOM",
            spreadSameClub: true,
          }),
        );
      }

      const seeds = attendedEntries
        .map((e) => [Number(e.userId)])
        .filter((s) => Number.isFinite(s[0]) && s[0] > 0);

      await api(
        `/competitions/${compId}/bracket/generate`,
        json("POST", {
          seeds,
          bracketType: format,
          qualifyPerGroup: Math.max(1, qualifyCount),
          regenerate: true,
        }),
      );

      await api(
        `/competitions/${compId}/matches/schedule/auto`,
        json("POST", {
          courtCount: Math.max(1, tableCount),
          avgMinutes: 20,
          startTime: new Date().toISOString(),
        }),
      ).catch(() => {});

      await refreshDrawData();
      setFeedback("조 편성 및 대진표가 생성되었습니다.");
    } catch (err) {
      setError((err as Error).message || "대진표 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetDraw() {
    if (!activeCompetition) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대진을 초기화할 수 있습니다.");
      return;
    }
    if (!confirm("기존 조 편성과 생성된 경기를 모두 초기화하시겠습니까?")) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      for (const m of matchesQuery.data ?? []) {
        const mid = m.matchId ?? (m as unknown as Record<string, unknown>).id;
        if (mid) {
          await api(`/matches/${mid}`, json("DELETE")).catch(() => {});
        }
      }
      for (const g of normalizedGroups) {
        await api(`/groups/${g.groupId}`, json("DELETE")).catch(() => {});
      }
      await refreshDrawData();
      setFeedback("대진 초기화가 완료되었습니다.");
    } catch (err) {
      setError((err as Error).message || "대진 초기화 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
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

      <PendingApiBanner
        endpoint="POST·GET·DELETE /api/v1/competitions/{id}/draw"
        description="조 자동 배정(groups/auto-assign)과 대진 생성(bracket/generate)은 연동되어 있으며, 출석 엔트리·세트 방식·일괄 초기화를 한 번에 처리하는 통합 대진 API는 백엔드 추가 예정입니다."
      />

      {feedback && (
        <div className="agot-notice-box" role="status" style={{ marginBottom: 14 }}>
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
            <h2>대진 생성 설정</h2>
          </div>

          <div className="agot-notice-box" style={{ marginTop: 0, marginBottom: 16 }}>
            출석 확인된 참가팀만 포함됩니다. 생성한 후 참가자 변경은 대진 초기화가 필요합니다.
          </div>

          <div className="agot-select-grid3" style={{ marginBottom: 14 }}>
            <div className="field">
              <label htmlFor="draw-format">경기 방식</label>
              <select
                id="draw-format"
                value={format}
                onChange={(e) =>
                  setFormat(
                    e.target.value as
                      | "GROUP_STAGE"
                      | "ROUND_ROBIN"
                      | "SINGLE_ELIMINATION",
                  )
                }
              >
                <option value="GROUP_STAGE">조별리그 + 토너먼트</option>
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
                max={32}
                disabled={format !== "GROUP_STAGE"}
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
                max={16}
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
                value={bestOf}
                onChange={(e) => setBestOf(Number(e.target.value))}
              >
                <option value={5}>5전 3선승</option>
                <option value={3}>3전 2선승</option>
                <option value={7}>7전 4선승</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="draw-tables">탁구대 수</label>
              <input
                id="draw-tables"
                type="number"
                min={1}
                max={64}
                value={tableCount}
                onChange={(e) => setTableCount(Number(e.target.value) || 1)}
              />
            </div>

            <div className="field">
              <span>출석 확인 팀</span>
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
                {attendedEntries.length}팀
              </div>
            </div>
          </div>

          <div className="agot-row-actions agot-no-print">
            <button
              type="button"
              className="agot-btn primary"
              disabled={!activeCompetition || busy}
              onClick={() => void handleGenerateDraw()}
            >
              {busy ? "처리 중…" : "대진표 다시 생성"}
            </button>
            <button
              type="button"
              className="agot-btn danger-outline"
              disabled={!activeCompetition || busy}
              onClick={() => void handleResetDraw()}
            >
              대진 초기화
            </button>
            <Link href="/match-records" className="agot-btn">
              예선 경기 기록
            </Link>
          </div>
        </section>

        {/* 조 편성 결과 */}
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>조 편성 결과</h2>
            {(matchesQuery.data?.length ?? 0) > 0 && (
              <span className="agot-pill teal">
                생성된 경기 {matchesQuery.data?.length ?? 0}건
              </span>
            )}
          </div>

          {normalizedGroups.length === 0 ? (
            <div className="agot-notice-box">
              아직 생성된 조 편성 결과가 없습니다. 위에서 설정을 확인한 뒤{" "}
              <strong>대진표 다시 생성</strong> 버튼을 눌러주세요.
            </div>
          ) : (
            <div className="agot-group-grid">
              {normalizedGroups.map((g) => (
                <div className="agot-group-box" key={g.groupId}>
                  <div className="agot-group-box-head">
                    <h3>{g.name}</h3>
                    <span className="agot-pill teal">
                      {g.members.length}팀
                    </span>
                  </div>
                  {g.members.length === 0 ? (
                    <p className="muted">배정된 팀이 없습니다.</p>
                  ) : (
                    <ol className="agot-group-list">
                      {g.members.map((name, i) => (
                        <li key={`${g.groupId}-${i}`}>
                          <span className="agot-slot-num">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <strong>{name}</strong>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </QueryState>
    </div>
  );
}
