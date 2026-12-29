"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Upload, History } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import { useActiveTournament } from "@/store/agot";
import type {
  TournamentBackupPayload,
  TournamentRestoreResponse,
} from "@/lib/agotData";
import { date } from "@/lib/format";
import {
  getAuditActionLabel,
  getAuditTargetLabel,
} from "@/lib/tournamentSettings";
import { useAuth } from "@/store/auth";

interface AuditLogItem {
  id: number | string;
  createdAt?: string;
  actorName?: string;
  action?: string;
  target?: string;
  targetLabel?: string | null;
  reason?: string;
}

interface ParsedBackupPreview {
  fileName: string;
  payload: TournamentBackupPayload;
  exportedAt?: string;
  tournamentName: string;
  memberCount: number;
  competitionCount: number;
  entryCount: number;
  matchCount: number;
}

export function AgotBackup() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  const {
    tournaments,
    activeTournament,
    selectTournament,
  } = useActiveTournament(false);

  const auditPath = activeTournament
    ? `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/audit-logs`
    : "";
  const auditQuery = useList<AuditLogItem>(auditPath, Boolean(activeTournament));

  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreMode, setRestoreMode] = useState<"copy" | "overwrite">("copy");
  const [lastExportAt, setLastExportAt] = useState("");
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function handleExportBackup() {
    if (!activeTournament) {
      setError("백업할 대회를 먼저 선택해주세요.");
      return;
    }
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대회 백업을 다운로드할 수 있습니다.");
      return;
    }
    setExporting(true);
    setError("");
    setFeedback("");
    try {
      const payload = await api<TournamentBackupPayload>(
        `/tournaments/${activeTournament.year}/${activeTournament.tournamentId}/backup`,
      );
      const nowIso = payload.exportedAt || new Date().toISOString();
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
      setFeedback("서버에서 대회 전체 백업(agot-1.0) JSON 파일을 다운로드했습니다.");
    } catch (err) {
      setError((err as Error).message || "백업 파일 다운로드에 실패했습니다.");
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
      const parsed = JSON.parse(text) as TournamentBackupPayload;
      if (!parsed.schemaVersion || !parsed.tournament) {
        throw new Error("invalid schema");
      }
      const tObj = parsed.tournament;
      setPreview({
        fileName: file.name,
        payload: parsed,
        exportedAt: parsed.exportedAt,
        tournamentName: String(
          tObj.tournamentName ?? tObj.name ?? "이름 없는 대회",
        ),
        memberCount: Array.isArray(parsed.members) ? parsed.members.length : 0,
        competitionCount: Array.isArray(parsed.competitions)
          ? parsed.competitions.length
          : 0,
        entryCount: Array.isArray(parsed.entries) ? parsed.entries.length : 0,
        matchCount: Array.isArray(parsed.matches) ? parsed.matches.length : 0,
      });
    } catch {
      setPreview(null);
      setError("올바른 AGOT 백업 JSON 파일(schemaVersion 필수)이 아닙니다.");
    }
  }

  async function handleRestore() {
    if (!preview) return;
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 백업 복원을 실행할 수 있습니다.");
      return;
    }
    const modeText =
      restoreMode === "overwrite"
        ? "기존 대회 데이터를 덮어쓰기(overwrite)"
        : "새 대회로 복사 복원(copy)";
    if (!confirm(`'${preview.tournamentName}' 백업을 [${modeText}] 방식으로 복원하시겠습니까?`)) {
      return;
    }

    setRestoring(true);
    setError("");
    setFeedback("");
    try {
      const result = await api<TournamentRestoreResponse>(
        `/tournaments/restore?mode=${restoreMode}`,
        json("POST", preview.payload),
      );
      await queryClient.invalidateQueries();
      if (result?.tournamentYear && result?.tournamentId) {
        selectTournament(`${result.tournamentYear}/${result.tournamentId}`);
      }
      setFeedback(
        `'${result.tournamentName}' 복원 완료 — 회원 ${result.restoredMembers}명, 종목 ${result.restoredCompetitions}개, 엔트리 ${result.restoredEntries}팀, 경기 ${result.restoredMatches}건`,
      );
    } catch (err) {
      setError((err as Error).message || "백업 복원에 실패했습니다.");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>데이터 백업 관리</h1>
          <p>
            대회 정보, 회원 목록, 종목별 엔트리 및 경기 기록 데이터를 JSON으로 백업하거나
            DB에 트랜잭션 복원합니다.
          </p>
        </div>
      </div>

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
            선택된 대회의 기본정보, 규칙, 참가 회원, 운영 종목, 조 편성, 엔트리, 경기
            및 세트 결과, 입상자 전체를 단일 JSON(<code>agot-1.0</code>) 파일로
            다운로드합니다.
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
            {exporting ? "백업 다운로드 중…" : "JSON 백업 파일 다운로드"}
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

          <div className="field">
            <label htmlFor="restore-mode">복원 방식</label>
            <select
              id="restore-mode"
              value={restoreMode}
              onChange={(e) =>
                setRestoreMode(e.target.value as "copy" | "overwrite")
              }
            >
              <option value="copy">새 대회로 복사 복원 (copy)</option>
              <option value="overwrite">동일 대회 덮어쓰기 (overwrite)</option>
            </select>
          </div>

          {preview && (
            <div className="agot-notice-box" style={{ marginBottom: 14 }}>
              <strong>{preview.fileName}</strong>
              <div style={{ marginTop: 6 }}>
                대회명: <strong>{preview.tournamentName}</strong> · 종목{" "}
                {preview.competitionCount}개 · 엔트리 {preview.entryCount}팀 ·
                경기 {preview.matchCount}건 · 회원 {preview.memberCount}명
              </div>
            </div>
          )}

          <button
            type="button"
            className="agot-btn primary"
            disabled={!preview || restoring}
            onClick={() => void handleRestore()}
          >
            <Upload size={15} />
            {restoring ? "복원 처리 중…" : "선택한 백업으로 복원 실행"}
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
                      <strong>{getAuditActionLabel(log.action)}</strong>
                    </td>
                    <td title={log.target || undefined}>
                      {getAuditTargetLabel(log.target, log.targetLabel)}
                    </td>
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
