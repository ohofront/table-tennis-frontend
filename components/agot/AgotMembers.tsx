"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { api, json } from "@/lib/api";
import type { Player } from "@/lib/types";
import {
  DIVISION_OPTIONS,
  divisionLabelToRanking,
  downloadCsv,
  rankingToDivisionLabel,
} from "@/lib/agotData";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { PendingApiBanner } from "@/components/agot/TournamentCompetitionBar";
import { useAuth } from "@/store/auth";

interface NormalizedMember {
  userId: string;
  name: string;
  nickname: string;
  gender: "M" | "F";
  division: string;
  club: string;
  birthYear: string;
  birthDate: string;
  isLocal: boolean;
  isHope: boolean;
  notes: string;
}

interface MemberFormState {
  name: string;
  gender: "M" | "F";
  division: string;
  club: string;
  birthYear: string;
  isLocal: boolean;
  isHope: boolean;
  notes: string;
}

const emptyMemberForm = (): MemberFormState => ({
  name: "",
  gender: "M",
  division: "6부",
  club: "AGOT",
  birthYear: "",
  isLocal: false,
  isHope: false,
  notes: "",
});

function toNormalizedMember(rawItem: Player): NormalizedMember {
  const raw = rawItem as unknown as Record<string, unknown>;
  const openRanking =
    typeof raw.openRanking === "number" ? raw.openRanking : undefined;
  const regionRanking =
    typeof raw.regionRanking === "number" ? raw.regionRanking : undefined;
  const birthDate = String(rawItem.birthDate ?? raw.birthDate ?? "");
  const birthYear = birthDate ? birthDate.slice(0, 4) : "";
  const division = rankingToDivisionLabel(openRanking, rawItem.openDivision);
  return {
    userId: String(rawItem.userId ?? raw.id ?? ""),
    name: String(raw.realName ?? rawItem.name ?? raw.userName ?? "회원"),
    nickname: String(raw.userName ?? rawItem.nickname ?? ""),
    gender: ((rawItem.gender ?? raw.gender ?? "M") as "M" | "F"),
    division,
    club: String(raw.clubName ?? rawItem.club ?? ""),
    birthYear,
    birthDate,
    isLocal: Boolean(raw.isLocal ?? (regionRanking !== undefined && regionRanking >= 0)),
    isHope: Boolean(raw.isHopeEligible ?? division === "희망부"),
    notes: String(raw.notes ?? ""),
  };
}

export function AgotMembers() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");
  const usersQuery = useList<Player>("/users");

  const [searchInput, setSearchInput] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingMember, setEditingMember] = useState<NormalizedMember | null>(
    null,
  );
  const [form, setForm] = useState<MemberFormState>(emptyMemberForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const allMembers = useMemo(
    () => (usersQuery.data ?? []).map(toNormalizedMember),
    [usersQuery.data],
  );

  const filteredMembers = useMemo(() => {
    const q = appliedKeyword.trim().toLowerCase();
    if (!q) return allMembers;
    return allMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.club.toLowerCase().includes(q) ||
        m.division.toLowerCase().includes(q),
    );
  }, [allMembers, appliedKeyword]);

  function openCreate() {
    setEditingMember(null);
    setForm(emptyMemberForm());
    setError("");
    setModalMode("create");
  }

  function openEdit(m: NormalizedMember) {
    setEditingMember(m);
    setForm({
      name: m.name,
      gender: m.gender,
      division: m.division === "-" ? "6부" : m.division,
      club: m.club,
      birthYear: m.birthYear,
      isLocal: m.isLocal,
      isHope: m.isHope,
      notes: m.notes,
    });
    setError("");
    setModalMode("edit");
  }

  function handleExportCsv() {
    downloadCsv(
      `AGOT_회원목록_${new Date().toISOString().slice(0, 10)}.csv`,
      ["이름", "성별", "부수", "소속", "출생연도", "관내", "희망부"],
      filteredMembers.map((m) => [
        m.name,
        m.gender === "F" ? "여" : "남",
        m.division,
        m.club || "-",
        m.birthYear || "-",
        m.isLocal ? "관내" : "-",
        m.isHope ? "대상" : "-",
      ]),
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("이름은 필수 입력 항목입니다.");
      return;
    }
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 회원 정보를 등록/수정할 수 있습니다.");
      return;
    }

    if (modalMode === "create") {
      setError(
        "계정 없는 회원 현장 등록 API(POST /api/v1/members)는 백엔드 추가 개발 대상입니다. 현재 백엔드에서는 이메일 계정 기반 선수 등록(/players/new)을 이용해 주세요.",
      );
      return;
    }

    if (!editingMember) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const openRanking = divisionLabelToRanking(form.division);
      const birthDate =
        /^\d{4}$/.test(form.birthYear.trim())
          ? editingMember.birthDate.startsWith(form.birthYear.trim())
            ? editingMember.birthDate
            : `${form.birthYear.trim()}-01-01`
          : undefined;

      await api(
        `/users/${editingMember.userId}`,
        json("PUT", {
          realName: form.name.trim(),
          userName: editingMember.nickname || form.name.trim(),
          gender: form.gender,
          clubName: form.club.trim() || undefined,
          ...(openRanking !== undefined ? { openRanking } : {}),
          ...(form.isLocal && openRanking !== undefined
            ? { regionRanking: openRanking }
            : {}),
          ...(birthDate ? { birthDate } : {}),
        }),
      );
      setFeedback(`'${form.name.trim()}' 회원 정보가 저장되었습니다.`);
      await queryClient.invalidateQueries({ queryKey: ["/users"] });
      setModalMode(null);
    } catch (err) {
      setError((err as Error).message || "회원 수정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function handleDeleteClick(m: NormalizedMember) {
    setFeedback("");
    setError(
      `'${m.name}' 삭제: 현재 백엔드에 회원 삭제 API(DELETE /api/v1/members/{id})가 없어 API 추가 후 활성화됩니다.`,
    );
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>회원 및 선수 관리</h1>
          <p>선수 정보를 등록하고 부수, 소속, 참가 자격을 관리합니다.</p>
        </div>
        <div className="agot-header-actions">
          <button
            type="button"
            className="agot-btn"
            onClick={handleExportCsv}
            disabled={!filteredMembers.length}
          >
            CSV 내보내기
          </button>
          <button type="button" className="agot-btn primary" onClick={openCreate}>
            <Plus size={16} /> 회원 등록
          </button>
        </div>
      </div>

      <PendingApiBanner
        endpoint="POST·DELETE /api/v1/members"
        description="목록 조회(GET /users)와 수정(PUT /users/{id})은 연동되어 있으며, 계정 없는 회원 즉시 등록·삭제·관내/희망부 전용 필드는 백엔드 API 추가 예정입니다."
      />

      {feedback && (
        <div className="agot-notice-box" role="status" style={{ marginBottom: 14 }}>
          {feedback}
        </div>
      )}
      {error && !modalMode && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <QueryState
        pending={usersQuery.isPending}
        error={usersQuery.error}
        retry={() => usersQuery.refetch()}
      >
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>회원 목록 {filteredMembers.length}명</h2>
          </div>

          <form
            className="agot-search-row"
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedKeyword(searchInput);
            }}
          >
            <div className="field">
              <label htmlFor="member-search">이름 / 소속 / 부수 검색</label>
              <input
                id="member-search"
                aria-label="선수 이름 검색"
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setAppliedKeyword(e.target.value);
                }}
                placeholder="회원 이름 또는 소속 입력"
              />
            </div>
            <button type="submit" className="agot-btn primary">
              조회
            </button>
            <button
              type="button"
              className="agot-btn"
              onClick={() => {
                setSearchInput("");
                setAppliedKeyword("");
              }}
            >
              초기화
            </button>
          </form>

          {filteredMembers.length === 0 ? (
            <div className="agot-notice-box">조건에 해당하는 회원이 없습니다.</div>
          ) : (
            <div className="agot-table-wrap">
              <table className="agot-table">
                <thead>
                  <tr>
                    <th>이름</th>
                    <th>성별</th>
                    <th>부수</th>
                    <th>소속</th>
                    <th>출생연도</th>
                    <th>관내</th>
                    <th>희망부</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((m) => (
                    <tr key={m.userId}>
                      <td>
                        <Link href={`/players/${m.userId}`}>
                          <strong>{m.name}</strong>
                        </Link>
                      </td>
                      <td>{m.gender === "F" ? "여" : "남"}</td>
                      <td>{m.division}</td>
                      <td>{m.club || "-"}</td>
                      <td>{m.birthYear || "-"}</td>
                      <td>
                        {m.isLocal ? (
                          <span className="agot-pill teal">관내</span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td>
                        {m.isHope ? (
                          <span className="agot-pill blue">희망부</span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td>
                        <div className="agot-row-actions">
                          <button
                            type="button"
                            className="agot-btn sm"
                            onClick={() => openEdit(m)}
                          >
                            수정
                          </button>
                          <button
                            type="button"
                            className="agot-btn sm danger-outline"
                            onClick={() => handleDeleteClick(m)}
                          >
                            삭제
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </QueryState>

      {modalMode && (
        <Modal
          titleId="agot-member-modal-title"
          wide
          onClose={() => setModalMode(null)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-member-modal-title">
              {modalMode === "edit" ? "회원 수정" : "회원 등록"}
            </h2>
            <button
              type="button"
              className="agot-modal-close"
              aria-label="닫기"
              onClick={() => setModalMode(null)}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSave}>
            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="m-name">이름 *</label>
                <input
                  id="m-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="m-gender">성별</label>
                <select
                  id="m-gender"
                  value={form.gender}
                  onChange={(e) =>
                    setForm({ ...form, gender: e.target.value as "M" | "F" })
                  }
                >
                  <option value="M">남</option>
                  <option value="F">여</option>
                </select>
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="m-division">부수</label>
                <select
                  id="m-division"
                  value={form.division}
                  onChange={(e) =>
                    setForm({ ...form, division: e.target.value })
                  }
                >
                  {DIVISION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="m-club">동호회 / 소속</label>
                <input
                  id="m-club"
                  type="text"
                  value={form.club}
                  onChange={(e) => setForm({ ...form, club: e.target.value })}
                  placeholder="AGOT"
                />
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="m-birth">출생연도</label>
                <input
                  id="m-birth"
                  type="number"
                  min={1920}
                  max={new Date().getFullYear()}
                  value={form.birthYear}
                  onChange={(e) =>
                    setForm({ ...form, birthYear: e.target.value })
                  }
                  placeholder="예: 1975"
                />
              </div>
              <div className="field">
                <span>관내 해당</span>
                <label className="agot-check-label">
                  <input
                    type="checkbox"
                    checked={form.isLocal}
                    onChange={(e) =>
                      setForm({ ...form, isLocal: e.target.checked })
                    }
                  />
                  <span>관내 거주 / 직장 등의 자격</span>
                </label>
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <span>희망부 대상</span>
                <label className="agot-check-label">
                  <input
                    type="checkbox"
                    checked={form.isHope}
                    onChange={(e) =>
                      setForm({ ...form, isHope: e.target.checked })
                    }
                  />
                  <span>초보 및 출전 이력 확인</span>
                </label>
              </div>
              <div className="field">
                <label htmlFor="m-notes">비고</label>
                <input
                  id="m-notes"
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="특이사항 메모"
                />
              </div>
            </div>

            {modalMode === "create" && isAdmin && (
              <div className="agot-notice-box" style={{ marginBottom: 10 }}>
                계정 기반 신규 선수를 지금 바로 등록하려면{" "}
                <Link href="/players/new" className="text-link">
                  <strong>관리자 계정 기반 선수 등록 화면(/players/new)</strong>
                </Link>
                을 이용할 수도 있습니다.
              </div>
            )}

            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}

            <div className="agot-modal-footer">
              <button
                type="button"
                className="agot-btn"
                onClick={() => setModalMode(null)}
              >
                취소
              </button>
              <button type="submit" className="agot-btn primary" disabled={busy}>
                {busy ? "저장 중…" : "저장"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
