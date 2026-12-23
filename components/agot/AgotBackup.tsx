"use client";
import { useState } from "react";
import { Download, Upload, History } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { list } from "@/lib/api";
import type { Group, Match, Player } from "@/lib/types";
import { useActiveTournament } from "@/store/agot";
import { PendingApiBanner } from "@/components/agot/TournamentCompetitionBar";
import { date } from "@/lib/format";

interface AuditLogItem {
  id: number | string;
  createdAt?: string;
  actorName?: string;
  action?: string;
  target?: string;
  reason?: string;
}

interface ParsedBackupPreview {
  fileName: string;
  exportedAt?: string;
  tournamentName?: string;
  memberCount: number;
  competitionCount: number;
  participantCount: number;
}

export function AgotBackup() {
  const {
    tournaments,
    activeTournament,
    selectTournament,
    competitions,
  } = useActiveTournament(true);

  const usersQuery = useList<Player>("/users");
  const auditPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/audit-logs`
    : "";
  const auditQuery = useList<AuditLogItem>(auditPath, Boolean(activeTournament));

  const [exporting, setExporting] = useState(false);
  const [lastExportAt, setLastExportAt] = useState("");
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function handleExportBackup() {
    if (!activeTournament) {
      setError("백업할 대회를 먼저 선택해주세요.");
      return;
    }
    setExporting(true);
    setError("");
    setFeedback("");
    try {
      const participants = await list<Record<string, unknown>>(
        `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/participants`,
      ).catch(() => []);

      const competitionSnapshots = await Promise.all(
        competitions.map(async (c) => {
          const [groups, matches] = await Promise.all([
            list<Group>(`/competitions/${c.competitionId}/groups`).catch(
              () => [],
            ),
            list<Match>(`/competitions/${c.competitionId}/matches`).catch(
              () => [],
            ),
          ]);
          return { competition: c, groups, matches };
        }),
      );

      const nowIso = new Date().toISOString();
      const payload = {
        schemaVersion: "agot-1.0",
        exportedAt: nowIso,
        tournament: activeTournament,
        members: usersQuery.data ?? [],
        participants,
        competitions: competitionSnapshots,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `AGOT_백업_${activeTournament.name}_${nowIso.slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setLastExportAt(nowIso);
      setFeedback("현재 대회 및 회원 데이터를 JSON 백업 파일로 내보냈습니다.");
    } catch (err) {
      setError((err as Error).message || "백업 파일 생성에 실패했습니다.");
    } finally {
      setExporting(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError("");
    setFeedback("");
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const tObj = parsed.tournament as Record<string, unknown> | undefined;
      setPreview({
        fileName: file.name,
        exportedAt: String(parsed.exportedAt ?? ""),
        tournamentName: String(tObj?.name ?? tObj?.tournamentName ?? "미지정 대회"),
        memberCount: Array.isArray(parsed.members) ? parsed.members.length : 0,
        competitionCount: Array.isArray(parsed.competitions)
          ? parsed.competitions.length
          : 0,
        participantCount: Array.isArray(parsed.participants)
          ? parsed.participants.length
          : 0,
      });
    } catch {
      setPreview(null);
      setError("올바른 AGOT JSON 백업 파일이 아닙니다.");
    }
  }

  function handleRestoreClick() {
    setFeedback("");
    setError(
      "서버 일괄 복원 API(POST /api/v1/tournaments/restore)는 백엔드 추가 개발 대상입니다. API 배포 후 선택한 JSON 파일이 DB에 일괄 복원됩니다.",
    );
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>데이터 백업 관리</h1>
          <p>
            대회 정보, 회원 목록, 종목별 참가 및 경기 기록 데이터를 JSON으로 백업하거나
            복원합니다.
          </p>
        </div>
      </div>

      <PendingApiBanner
        endpoint="GET /api/v1/tournaments/{year}/{id}/backup · POST /api/v1/tournaments/restore"
        description="현재 조회된 API 데이터를 JSON으로 내보내기와 변경 이력 조회(audit-logs)는 동작하며, 서버 DB 일괄 복원 API는 백엔드 추가 예정입니다."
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

      <div className="agot-two-col">
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>
              <span className="inline-flex items-center gap-2">
                <Download size={16} /> 데이터 백업 내보내기
              </span>
            </h2>
          </div>

          <div className="field">
            <label htmlFor="backup-tournament">대상 대회 선택</label>
            <select
              id="backup-tournament"
              value={activeTournament?.key ?? ""}
              onChange={(e) => selectTournament(e.target.value)}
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

          <div className="agot-notice-box" style={{ marginBottom: 14 }}>
            선택된 대회의 기본정보, 운영 종목({competitions.length}개), 참가자, 조 편성,
            경기 결과 및 전체 회원({usersQuery.data?.length ?? 0}명)을 하나의 JSON
            파일로 다운로드합니다.
          </div>

          {lastExportAt && (
            <p className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
              최근 백업 시각: {date(lastExportAt)}
            </p>
          )}

          <button
            type="button"
            className="agot-btn primary"
            disabled={!activeTournament || exporting}
            onClick={() => void handleExportBackup()}
          >
            <Download size={15} />
            {exporting ? "백업 파일 생성 중…" : "JSON 백업 파일 다운로드"}
          </button>
        </section>

        <section className="agot-card">
          <div className="agot-card-header">
            <h2>
              <span className="inline-flex items-center gap-2">
                <Upload size={16} /> 백업 파일 복원 (가져오기)
              </span>
            </h2>
          </div>

          <div className="field">
            <label htmlFor="restore-file">백업 JSON 파일 선택</label>
            <input
              id="restore-file"
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
            />
          </div>

          {preview && (
            <div className="agot-notice-box" style={{ marginBottom: 14 }}>
              <strong>{preview.fileName}</strong>
              <div style={{ marginTop: 6 }}>
                대회명: <strong>{preview.tournamentName}</strong> · 종목{" "}
                {preview.competitionCount}개 · 참가 {preview.participantCount}건 ·
                회원 {preview.memberCount}명
              </div>
            </div>
          )}

          <button
            type="button"
            className="agot-btn"
            disabled={!preview}
            onClick={handleRestoreClick}
          >
            <Upload size={15} /> 선택한 백업으로 복원 요청
          </button>
        </section>
      </div>

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>
            <span className="inline-flex items-center gap-2">
              <History size={16} /> 대회 운영 변경 이력
            </span>
          </h2>
        </div>

        {!auditQuery.data?.length ? (
          <div className="agot-notice-box" style={{ marginTop: 0 }}>
            기록된 운영 변경 이력이 없습니다.
          </div>
        ) : (
          <div className="agot-table-wrap">
            <table className="agot-table">
              <thead>
                <tr>
                  <th>일시</th>
                  <th>작업자</th>
                  <th>작업</th>
                  <th>대상</th>
                  <th>사유 / 비고</th>
                </tr>
              </thead>
              <tbody>
                {auditQuery.data.map((log) => (
                  <tr key={String(log.id)}>
                    <td>{log.createdAt ? date(log.createdAt) : "-"}</td>
                    <td>{log.actorName || "-"}</td>
                    <td>
                      <strong>{log.action || "-"}</strong>
                    </td>
                    <td>{log.target || "-"}</td>
                    <td>{log.reason || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
