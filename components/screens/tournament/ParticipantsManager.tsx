"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useList } from "@/hooks/useApi";
import { api, json, queryString } from "@/lib/api";
import { useDebounce } from "@/hooks/useDebounce";
import type { Player } from "@/lib/types";
import { normalizePlayer } from "@/components/screens/Players";
import { QueryState } from "@/components/common/QueryState";
import { AdminOnly } from "@/components/common/AdminOnly";
import { TournamentTeams } from "@/components/screens/TournamentTeams";
import { downloadCsv, parseCsv } from "@/lib/export";
import {
  UserPlus,
  Upload,
  Download,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Search,
} from "lucide-react";

interface ParticipantRecord {
  participantId: string;
  userId: string;
  name: string;
  club: string;
  division: string;
  phone: string;
  seed: boolean;
  seedNumber?: number;
  status: string;
  notes?: string;
}

interface UploadErrorRow {
  rowNumber: number;
  value: string;
  reason: string;
}

export function ParticipantsManager({
  year,
  tournamentId,
  hasMatches = false,
  isReadOnly = false,
}: {
  year: string;
  tournamentId: string;
  hasMatches?: boolean;
  isReadOnly?: boolean;
}) {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<"players" | "teams">("players");
  const [keyword, setKeyword] = useState("");
  const debouncedKeyword = useDebounce(keyword);

  const participantsQuery = useList<Record<string, unknown>>(
    `/tournaments/${year}/${tournamentId}/participants${queryString({
      keyword: debouncedKeyword,
    })}`,
  );
  const allUsersQuery = useList<Player>("/users");
  const allUsers = useMemo(
    () => (allUsersQuery.data ?? []).map(normalizePlayer),
    [allUsersQuery.data],
  );

  // 단건 등록 폼 상태
  const [selectedUserId, setSelectedUserId] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [division, setDivision] = useState("5부");
  const [isSeed, setIsSeed] = useState(false);
  const [noteInput, setNoteInput] = useState("");

  // 선택 & 피드백 상태
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [uploadErrors, setUploadErrors] = useState<UploadErrorRow[]>([]);
  const [dupCount, setDupCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const participants: ParticipantRecord[] = useMemo(() => {
    return (participantsQuery.data ?? []).map((raw) => {
      const p = normalizePlayer(raw as Partial<Player>);
      const notes = String(raw.notes ?? "");
      const hasSeedNote = /\[SEED(?::(\d+))?\]/.exec(notes);
      const isCancelled = notes.includes("[취소]");
      return {
        participantId: String(
          raw.participantId ?? raw.id ?? p.userId,
        ),
        userId: p.userId,
        name: p.name,
        club: p.club || "무소속",
        division: p.openDivision || p.localDivision || "-",
        phone: p.phone || "-",
        seed: Boolean(hasSeedNote),
        seedNumber: hasSeedNote?.[1] ? Number(hasSeedNote[1]) : undefined,
        status: isCancelled ? "참가취소" : "참가",
        notes,
      };
    });
  }, [participantsQuery.data]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return allUsers.slice(0, 50);
    return allUsers
      .filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.club.toLowerCase().includes(q) ||
          u.nickname.toLowerCase().includes(q),
      )
      .slice(0, 50);
  }, [allUsers, userSearch]);

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: [`/tournaments/${year}/${tournamentId}/participants`],
    });
    await participantsQuery.refetch();
  }

  async function handleAddSingle() {
    setError("");
    setMessage("");
    if (!selectedUserId) {
      setError("등록할 선수를 선택해주세요.");
      return;
    }
    const already = participants.find((p) => p.userId === selectedUserId);
    if (already) {
      setError(`이미 등록된 선수입니다: ${already.name} (${already.club})`);
      return;
    }
    setBusy(true);
    try {
      const tags = [
        isSeed ? "[SEED]" : "",
        division ? `[${division}]` : "",
        noteInput.trim(),
      ]
        .filter(Boolean)
        .join(" ");
      await api(
        `/tournaments/${year}/${tournamentId}/participants`,
        json("POST", {
          userId: Number(selectedUserId),
          notes: tags || undefined,
        }),
      );
      setSelectedUserId("");
      setNoteInput("");
      setIsSeed(false);
      setMessage("참가자가 등록되었습니다.");
      await refresh();
    } catch (e) {
      setError((e as Error).message || "참가자 등록에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadTemplate() {
    downloadCsv(
      `참가자_일괄등록_양식_${year}_${tournamentId}.csv`,
      ["선수명", "소속", "부수", "시드여부(Y/N)", "비고"],
      [
        ["홍길동", "AGOT", "3부", "Y", ""],
        ["김철수", "AGOT", "5부", "N", ""],
      ],
    );
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setMessage("");
    setUploadErrors([]);
    setBusy(true);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      const dataRows = rows.slice(1); // 헤더 제외
      const errs: UploadErrorRow[] = [];
      let addedCount = 0;

      for (const row of dataRows) {
        const [name, club, div, seedFlag, note] = row.values;
        if (!name) {
          errs.push({
            rowNumber: row.rowNumber,
            value: row.values.join(", "),
            reason: "선수명이 비어 있습니다.",
          });
          continue;
        }
        const matched = allUsers.find(
          (u) =>
            u.name === name &&
            (!club || u.club === club || !u.club),
        );
        if (!matched) {
          errs.push({
            rowNumber: row.rowNumber,
            value: `${name} (${club || "소속미지정"})`,
            reason: "등록된 회원 목록에서 일치하는 선수를 찾을 수 없습니다.",
          });
          continue;
        }
        if (participants.some((p) => p.userId === matched.userId)) {
          errs.push({
            rowNumber: row.rowNumber,
            value: `${name} (${club || matched.club})`,
            reason: "이미 대회에 등록된 중복 참가자입니다.",
          });
          continue;
        }
        try {
          const notesStr = [
            seedFlag?.toUpperCase() === "Y" ? "[SEED]" : "",
            div ? `[${div}]` : "",
            note || "",
          ]
            .filter(Boolean)
            .join(" ");
          await api(
            `/tournaments/${year}/${tournamentId}/participants`,
            json("POST", {
              userId: Number(matched.userId),
              notes: notesStr || undefined,
            }),
          );
          addedCount++;
        } catch (err) {
          errs.push({
            rowNumber: row.rowNumber,
            value: name,
            reason: (err as Error).message || "API 등록 오류",
          });
        }
      }
      setUploadErrors(errs);
      setMessage(
        `일괄 등록 완료: ${addedCount}명 등록됨${errs.length ? `, 오류 ${errs.length}건` : ""}`,
      );
      await refresh();
    } catch (err) {
      setError((err as Error).message || "파일 처리 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleCheckDuplicates() {
    const seen = new Map<string, number>();
    let dups = 0;
    participants.forEach((p) => {
      const key = `${p.name}::${p.club}`;
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      if (count > 1) dups++;
    });
    setDupCount(dups);
    setMessage(
      dups === 0
        ? "중복검사 완료: 중복 참가자가 없습니다."
        : `중복검사 결과: 이름+소속 기준 ${dups}건의 중복이 발견되었습니다.`,
    );
  }

  async function handleBulkDelete() {
    if (!selectedIds.length) return;
    if (hasMatches) {
      setError(
        "대진표 생성 후에는 참가자를 삭제할 수 없습니다. '참가취소'를 이용해주세요.",
      );
      return;
    }
    if (
      !window.confirm(
        `선택한 ${selectedIds.length}명의 참가자를 삭제하시겠습니까?`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      for (const pid of selectedIds) {
        await api(
          `/tournaments/${year}/${tournamentId}/participants/${pid}`,
          json("DELETE"),
        );
      }
      setSelectedIds([]);
      setMessage("선택한 참가자가 삭제되었습니다.");
      await refresh();
    } catch (e) {
      setError((e as Error).message || "삭제 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkCancel() {
    if (!selectedIds.length) return;
    setBusy(true);
    setError("");
    try {
      for (const pid of selectedIds) {
        const target = participants.find((p) => p.participantId === pid);
        if (!target) continue;
        const nextNotes = target.notes?.includes("[취소]")
          ? target.notes
          : `[취소] ${target.notes ?? ""}`.trim();
        await api(
          `/tournaments/${year}/${tournamentId}/participants/${pid}`,
          json("PUT", {
            userId: Number(target.userId),
            notes: nextNotes,
          }),
        );
      }
      setSelectedIds([]);
      setMessage("선택한 참가자를 참가취소 상태로 변경했습니다.");
      await refresh();
    } catch (e) {
      setError((e as Error).message || "참가취소 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function toggleAll() {
    if (selectedIds.length === participants.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(participants.map((p) => p.participantId));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            className={`button small ${subTab === "players" ? "" : "secondary"}`}
            onClick={() => setSubTab("players")}
          >
            개인 참가자 ({participants.length}명)
          </button>
          <button
            type="button"
            className={`button small ${subTab === "teams" ? "" : "secondary"}`}
            onClick={() => setSubTab("teams")}
          >
            참가 팀 관리
          </button>
        </div>
        <span className="badge">SCR-003</span>
      </div>

      {subTab === "teams" ? (
        <TournamentTeams year={year} id={tournamentId} />
      ) : (
        <>
          {!isReadOnly && (
            <AdminOnly>
              <section className="panel form-panel">
                <div className="panel-heading">
                  <h2>참가자 등록</h2>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={14} />
                      엑셀(CSV) 업로드
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={handleDownloadTemplate}
                    >
                      <Download size={14} />
                      양식 다운로드
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <div className="field md:col-span-2">
                    <label htmlFor="participant-user-search">
                      선수 검색 및 선택 <span className="text-rose-600">*</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="participant-user-search"
                        placeholder="이름/클럽 필터..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        className="w-40"
                      />
                      <select
                        aria-label="등록할 선수 선택"
                        value={selectedUserId}
                        onChange={(e) => setSelectedUserId(e.target.value)}
                        className="flex-1"
                      >
                        <option value="">선수를 선택하세요</option>
                        {filteredUsers.map((u) => (
                          <option key={u.userId} value={u.userId}>
                            {u.name} ({u.club || "무소속"}
                            {u.openDivision ? ` · ${u.openDivision}` : ""})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="participant-division">등급/부수</label>
                    <select
                      id="participant-division"
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                    >
                      {["선수부", "1부", "2부", "3부", "4부", "5부", "6부", "7부", "희망부"].map(
                        (d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ),
                      )}
                    </select>
                  </div>

                  <div className="field">
                    <label>시드 / 등록</label>
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSeed}
                          onChange={(e) => setIsSeed(e.target.checked)}
                        />
                        시드 대상
                      </label>
                      <button
                        type="button"
                        className="button small"
                        disabled={busy || !selectedUserId}
                        onClick={handleAddSingle}
                      >
                        <UserPlus size={14} />
                        추가
                      </button>
                    </div>
                  </div>
                </div>

                <div className="field mt-3">
                  <label htmlFor="participant-note">비고 / 식별 메모 (선택)</label>
                  <input
                    id="participant-note"
                    placeholder="연락처 메모 또는 특이사항"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                  />
                </div>
              </section>
            </AdminOnly>
          )}

          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
          {message && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-center gap-2"
            >
              <CheckCircle2 size={16} />
              {message}
            </p>
          )}

          {uploadErrors.length > 0 && (
            <section className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <h3 className="font-bold mb-2 flex items-center gap-1.5">
                <AlertCircle size={16} />
                엑셀 업로드 오류 행 ({uploadErrors.length}건)
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                {uploadErrors.map((err) => (
                  <li key={`${err.rowNumber}-${err.value}`}>
                    <strong>{err.rowNumber}행</strong> ({err.value}):{" "}
                    {err.reason}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel">
            <div className="panel-heading">
              <h2>참가자 목록</h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <input
                    aria-label="참가선수 이름 또는 소속 검색"
                    placeholder="이름 / 소속 검색"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <QueryState
              pending={participantsQuery.isPending}
              error={participantsQuery.error}
              empty={!participants.length}
              retry={() => participantsQuery.refetch()}
            >
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="w-10">
                        <input
                          type="checkbox"
                          aria-label="전체 선택"
                          checked={
                            participants.length > 0 &&
                            selectedIds.length === participants.length
                          }
                          onChange={toggleAll}
                        />
                      </th>
                      <th>No</th>
                      <th>선수명</th>
                      <th>소속</th>
                      <th>등급</th>
                      <th>시드</th>
                      <th>상태</th>
                      <th>관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {participants.map((p, idx) => (
                      <tr key={p.participantId}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${p.name} 선택`}
                            checked={selectedIds.includes(p.participantId)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(p.participantId)
                                  ? prev.filter((x) => x !== p.participantId)
                                  : [...prev, p.participantId],
                              )
                            }
                          />
                        </td>
                        <td>{idx + 1}</td>
                        <td>
                          <Link
                            className="text-link font-semibold"
                            href={`/players/${p.userId}`}
                          >
                            {p.name}
                          </Link>
                        </td>
                        <td>{p.club}</td>
                        <td>{p.division}</td>
                        <td>
                          {p.seed ? (
                            <span className="badge">
                              {p.seedNumber ? `S${p.seedNumber}` : "시드"}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              p.status === "참가취소"
                                ? "status-CANCELLED"
                                : "status-IN_PROGRESS"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td>
                          <Link
                            className="text-link text-xs"
                            href={`/players/${p.userId}`}
                          >
                            이력 조회
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </QueryState>
          </section>

          <section className="panel flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-6 text-sm">
              <div>
                <span className="text-stone-500">등록 인원</span>
                <strong className="ml-2">{participants.length}명</strong>
              </div>
              <div>
                <span className="text-stone-500">중복</span>
                <strong
                  className={`ml-2 ${dupCount > 0 ? "text-rose-600" : "text-emerald-700"}`}
                >
                  {dupCount}건 ({dupCount > 0 ? "확인필요" : "정상"})
                </strong>
              </div>
              <div>
                <span className="text-stone-500">업로드 오류</span>
                <strong
                  className={`ml-2 ${uploadErrors.length > 0 ? "text-rose-600" : "text-emerald-700"}`}
                >
                  {uploadErrors.length}건
                </strong>
              </div>
            </div>

            <AdminOnly>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="button secondary small"
                  onClick={handleCheckDuplicates}
                >
                  <Search size={14} />
                  중복검사
                </button>
                {!isReadOnly && (
                  <>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy || !selectedIds.length}
                      onClick={handleBulkCancel}
                    >
                      참가취소 ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      className="button danger small"
                      disabled={busy || !selectedIds.length || hasMatches}
                      title={
                        hasMatches
                          ? "대진 생성 후에는 참가취소만 가능합니다."
                          : undefined
                      }
                      onClick={handleBulkDelete}
                    >
                      <Trash2 size={14} />
                      선택삭제
                    </button>
                  </>
                )}
              </div>
            </AdminOnly>
          </section>
        </>
      )}
    </div>
  );
}
