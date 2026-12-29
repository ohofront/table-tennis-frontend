"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, json } from "@/lib/api";
import { useList } from "@/hooks/useApi";
import type { CompetitionType, MatchFormat, Player, Tournament } from "@/lib/types";
import { normalizePlayer } from "@/components/screens/Players";
import {
  getTournamentRules,
  saveTournamentRules,
} from "@/lib/tournamentSettings";
import { Save, ArrowRight, X, AlertTriangle } from "lucide-react";

interface Props {
  mode: "create" | "edit";
  initial?: Tournament;
  year?: string;
  tournamentId?: string;
  hasExistingMatches?: boolean;
  onSavedNext?: () => void;
}

const EVENT_TYPES = [
  { label: "남자단식", format: "SINGLES" as MatchFormat },
  { label: "여자단식", format: "SINGLES" as MatchFormat },
  { label: "혼합단식", format: "SINGLES" as MatchFormat },
  { label: "남자복식", format: "DOUBLES" as MatchFormat },
  { label: "여자복식", format: "DOUBLES" as MatchFormat },
  { label: "혼합복식", format: "DOUBLES" as MatchFormat },
  { label: "단체전", format: "TEAM" as MatchFormat },
];

const COMPETITION_MODES: { value: CompetitionType; label: string }[] = [
  { value: "ROUND_ROBIN", label: "풀리그" },
  { value: "GROUP_STAGE", label: "조별리그 + 토너먼트" },
  { value: "SINGLE_ELIMINATION", label: "토너먼트" },
];

export function TournamentBasicForm({
  mode,
  initial,
  year,
  tournamentId,
  hasExistingMatches = false,
  onSavedNext,
}: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const users = useList<Player>("/users");
  const normalizedUsers = (users.data ?? []).map(normalizePlayer);

  const raw = (initial ?? {}) as unknown as Record<string, unknown>;
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getFullYear();

  const [tournamentName, setTournamentName] = useState(
    initial?.name || (raw.tournamentName as string) || "",
  );
  const [startDate, setStartDate] = useState(
    initial?.startDate?.slice(0, 10) || today,
  );
  const [endDate, setEndDate] = useState(
    initial?.endDate?.slice(0, 10) || today,
  );
  const [location, setLocation] = useState(
    initial?.venue || (raw.location as string) || "",
  );
  const [eventType, setEventType] = useState(
    (raw.eventInfo as string) || "남자단식",
  );
  const [competitionType, setCompetitionType] =
    useState<CompetitionType>("GROUP_STAGE");
  const [courtCount, setCourtCount] = useState(8);
  const [organizerId, setOrganizerId] = useState(
    raw.organizerId ? String(raw.organizerId) : "",
  );
  const [allowPublicResults, setAllowPublicResults] = useState(true);
  const [capacity, setCapacity] = useState(
    initial?.capacity ? String(initial.capacity) : "32",
  );
  const [registrationStart, setRegistrationStart] = useState(
    initial?.registrationStart?.slice(0, 10) || "",
  );
  const [registrationEnd, setRegistrationEnd] = useState(
    initial?.registrationEnd?.slice(0, 10) || "",
  );
  const [notes, setNotes] = useState(
    initial?.description || (raw.notes as string) || "",
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [savedAt, setSavedAt] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const tKey =
    mode === "edit" && year && tournamentId ? `${year}-${tournamentId}` : "";

  useEffect(() => {
    if (tKey) {
      const rules = getTournamentRules(tKey);
      setCourtCount(rules.courtCount);
      setAllowPublicResults(rules.allowPublicResults);
    }
  }, [tKey]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!tournamentName.trim()) {
      next.tournamentName = "대회명을 입력해주세요.";
    } else if (tournamentName.length > 100) {
      next.tournamentName = "대회명은 최대 100자까지 입력할 수 있습니다.";
    }
    if (!startDate) next.startDate = "시작일을 선택해주세요.";
    if (!endDate) next.endDate = "종료일을 선택해주세요.";
    if (startDate && endDate && endDate < startDate) {
      next.endDate = "대회 종료일은 시작일보다 빠를 수 없습니다.";
    }
    if (!location.trim()) next.location = "경기장(장소)을 입력해주세요.";
    if (!Number.isInteger(courtCount) || courtCount < 1) {
      next.courtCount = "경기 탁 수는 1 이상이어야 합니다.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave(goNext: boolean) {
    setSubmitError("");
    if (!validate()) return;
    setBusy(true);
    try {
      const parsedYear = Number(startDate.slice(0, 4)) || currentYear;
      const body: Record<string, unknown> = {
        tournamentYear: mode === "edit" && year ? Number(year) : parsedYear,
        tournamentName: tournamentName.trim(),
        location: location.trim(),
        startDate,
        endDate,
        eventInfo: eventType,
        notes: notes.trim() || undefined,
        capacity: capacity ? Number(capacity) : undefined,
        registrationStart: registrationStart || undefined,
        registrationEnd: registrationEnd || undefined,
        isClosed: "N",
      };
      if (organizerId) {
        body.organizerId = Number(organizerId);
      }

      let savedYear = String(body.tournamentYear);
      let savedId = tournamentId ?? "";

      if (mode === "create") {
        const res = await api<Record<string, unknown>>(
          "/tournaments",
          json("POST", body),
        );
        savedId = String(res.tournamentId ?? res.id ?? "");
        savedYear = String(res.tournamentYear ?? res.year ?? parsedYear);

        if (savedId) {
          const selectedFormat =
            EVENT_TYPES.find((e) => e.label === eventType)?.format ?? "SINGLES";
          // 초기 경기 단계 자동 생성
          await api(
            `/tournaments/${savedYear}/${savedId}/competitions`,
            json("POST", {
              competitionName:
                competitionType === "ROUND_ROBIN"
                  ? `${eventType} 풀리그`
                  : competitionType === "SINGLE_ELIMINATION"
                    ? `${eventType} 토너먼트`
                    : `${eventType} 조별예선`,
              competitionType,
              matchFormat: selectedFormat,
              competitionOrder: 1,
              hasGroups: competitionType === "SINGLE_ELIMINATION" ? "N" : "Y",
              playersPerGroup: 4,
              description: `${eventType} (${COMPETITION_MODES.find((m) => m.value === competitionType)?.label})`,
              status: "SCHEDULED",
            }),
          ).catch(() => {});
        }
      } else {
        await api(
          `/tournaments/${year}/${tournamentId}`,
          json("PUT", body),
        );
      }

      const key = `${savedYear}-${savedId}`;
      if (savedId) {
        const existingRules = getTournamentRules(key);
        saveTournamentRules(key, {
          ...existingRules,
          courtCount,
          allowPublicResults,
        });
      }

      setSavedAt(
        new Date().toLocaleString("ko-KR", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
      await queryClient.invalidateQueries();

      if (mode === "create" && savedId) {
        router.push(
          goNext
            ? `/tournaments/${savedYear}/${savedId}?tab=participants`
            : `/tournaments/${savedYear}/${savedId}`,
        );
      } else if (goNext && onSavedNext) {
        onSavedNext();
      }
    } catch (err) {
      setSubmitError((err as Error).message || "저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>기본 정보</h2>
          <span className="badge">SCR-002</span>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="t-name">
              대회명 <span className="text-rose-600">*</span>
            </label>
            <input
              id="t-name"
              maxLength={100}
              placeholder="예: 2026 AGOT OPEN"
              value={tournamentName}
              onChange={(e) => setTournamentName(e.target.value)}
            />
            {errors.tournamentName && (
              <p className="field-error">{errors.tournamentName}</p>
            )}
          </div>

          <div className="field">
            <label>
              대회일자 <span className="text-rose-600">*</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="대회 시작일"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span className="text-stone-400">~</span>
              <input
                type="date"
                aria-label="대회 종료일"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            {(errors.startDate || errors.endDate) && (
              <p className="field-error">
                {errors.startDate || errors.endDate}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="t-location">
              장소 <span className="text-rose-600">*</span>
            </label>
            <input
              id="t-location"
              maxLength={100}
              placeholder="예: 마포체육관"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            {errors.location && (
              <p className="field-error">{errors.location}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="t-event">
              종목 <span className="text-rose-600">*</span>
            </label>
            <select
              id="t-event"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
            >
              {EVENT_TYPES.map((ev) => (
                <option key={ev.label} value={ev.label}>
                  {ev.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="panel form-panel">
        <div className="panel-heading">
          <h2>운영 설정</h2>
        </div>

        {hasExistingMatches && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <span>
              이미 생성된 대진표가 존재합니다. 경기방식을 변경하면 기존 대진표에
              영향을 줄 수 있어 변경이 제한됩니다.
            </span>
          </div>
        )}

        <div className="form-grid">
          <div className="field">
            <label>
              경기방식 <span className="text-rose-600">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {COMPETITION_MODES.map((m) => (
                <label
                  key={m.value}
                  className="inline-flex items-center gap-2 cursor-pointer text-sm whitespace-nowrap"
                >
                  <input
                    type="radio"
                    name="competitionType"
                    value={m.value}
                    checked={competitionType === m.value}
                    disabled={hasExistingMatches}
                    onChange={() => setCompetitionType(m.value)}
                  />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="t-courts">
              경기 탁 수 <span className="text-rose-600">*</span>
            </label>
            <input
              id="t-courts"
              type="number"
              min={1}
              max={64}
              value={courtCount}
              onChange={(e) => setCourtCount(Number(e.target.value))}
            />
            {errors.courtCount && (
              <p className="field-error">{errors.courtCount}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="t-organizer">운영 책임자 (관리자)</label>
            <select
              id="t-organizer"
              value={organizerId}
              onChange={(e) => setOrganizerId(e.target.value)}
            >
              <option value="">선택 안 함</option>
              {normalizedUsers.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.name} ({u.club || "무소속"})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>공개 여부</label>
            <label className="flex items-center gap-2 pt-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={allowPublicResults}
                onChange={(e) => setAllowPublicResults(e.target.checked)}
              />
              참가자 / 관람자 결과조회 허용
            </label>
          </div>

          <div className="field">
            <label htmlFor="t-capacity">최대 참가 정원</label>
            <input
              id="t-capacity"
              type="number"
              min={2}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </div>

          <div className="field">
            <label>접수 기간 (선택)</label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="접수 시작일"
                value={registrationStart}
                onChange={(e) => setRegistrationStart(e.target.value)}
              />
              <span className="text-stone-400">~</span>
              <input
                type="date"
                aria-label="접수 종료일"
                value={registrationEnd}
                onChange={(e) => setRegistrationEnd(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="field mt-4">
          <label htmlFor="t-notes">대회 안내 / 비고</label>
          <textarea
            id="t-notes"
            rows={3}
            maxLength={500}
            placeholder="대회 안내사항, 참가 규정 등을 입력하세요."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </section>

      {submitError && (
        <p role="alert" className="alert">
          {submitError}
        </p>
      )}

      <section className="panel px-7 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-sm text-stone-600">
          <span>
            저장 상태:{" "}
            <strong className="text-stone-900">
              {savedAt ? "저장 완료" : mode === "create" ? "작성 중" : "등록됨"}
            </strong>
          </span>
          {savedAt && <span>최근 수정: {savedAt}</span>}
        </div>
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => router.push("/tournaments")}
          >
            <X size={15} />
            취소
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => handleSave(false)}
          >
            <Save size={15} />
            {busy ? "저장 중..." : "저장"}
          </button>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => handleSave(true)}
          >
            저장 후 다음
            <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
