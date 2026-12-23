"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useList } from "@/hooks/useApi";
import { useDebounce } from "@/hooks/useDebounce";
import { api, json, queryString } from "@/lib/api";
import {
  DIVISION_OPTIONS,
  downloadCsv,
  type MemberRequest,
  type MemberResponse,
} from "@/lib/agotData";
import { QueryState } from "@/components/common/QueryState";
import { Modal } from "@/components/common/Modal";
import { useAuth } from "@/store/auth";

interface MemberFormState {
  name: string;
  gender: "M" | "F";
  division: string;
  clubName: string;
  birthYear: string;
  isLocal: boolean;
  isHopeEligible: boolean;
  notes: string;
}

const emptyMemberForm = (): MemberFormState => ({
  name: "",
  gender: "M",
  division: "6부",
  clubName: "AGOT",
  birthYear: "",
  isLocal: false,
  isHopeEligible: false,
  notes: "",
});

export function AgotMembers() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  const [searchInput, setSearchInput] = useState("");
  const debouncedKeyword = useDebounce(searchInput, 300);

  const membersPath = `/members${queryString({
    keyword: debouncedKeyword.trim() || undefined,
    size: 200,
    sort: "name,asc",
  })}`;
  const membersQuery = useList<MemberResponse>(membersPath);
  const members = membersQuery.data ?? [];

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingMember, setEditingMember] = useState<MemberResponse | null>(
    null,
  );
  const [form, setForm] = useState<MemberFormState>(emptyMemberForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  function openCreate() {
    setEditingMember(null);
    setForm(emptyMemberForm());
    setError("");
    setModalMode("create");
  }

  function openEdit(m: MemberResponse) {
    setEditingMember(m);
    setForm({
      name: m.name,
      gender: m.gender === "F" ? "F" : "M",
      division: m.division || "6부",
      clubName: m.clubName || "",
      birthYear: m.birthYear ? String(m.birthYear) : "",
      isLocal: Boolean(m.isLocal),
      isHopeEligible: Boolean(m.isHopeEligible),
      notes: m.notes || "",
    });
    setError("");
    setModalMode("edit");
  }

  function handleExportCsv() {
    downloadCsv(
      `AGOT_회원목록_${new Date().toISOString().slice(0, 10)}.csv`,
      ["이름", "성별", "부수", "소속", "출생연도", "관내", "희망부", "비고"],
      members.map((m) => [
        m.name,
        m.gender === "F" ? "여" : "남",
        m.division,
        m.clubName || "-",
        m.birthYear ? String(m.birthYear) : "-",
        m.isLocal ? "관내" : "-",
        m.isHopeEligible ? "대상" : "-",
        m.notes || "",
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
      setError("관리자(ADMIN) 로그인 후 회원 정보를 등록하거나 수정할 수 있습니다.");
      return;
    }

    const parsedYear = form.birthYear.trim()
      ? Number(form.birthYear.trim())
      : undefined;
    if (
      parsedYear !== undefined &&
      (!Number.isInteger(parsedYear) ||
        parsedYear < 1900 ||
        parsedYear > new Date().getFullYear())
    ) {
      setError("출생연도를 4자리 연도(예: 1975)로 올바르게 입력해주세요.");
      return;
    }

    const payload: MemberRequest = {
      name: form.name.trim(),
      gender: form.gender,
      division: form.division,
      clubName: form.clubName.trim() || undefined,
      birthYear: parsedYear,
      isLocal: form.isLocal,
      isHopeEligible: form.isHopeEligible,
      notes: form.notes.trim() || undefined,
      ...(editingMember?.userId ? { userId: editingMember.userId } : {}),
    };

    setBusy(true);
    setError("");
    setFeedback("");
    try {
      if (modalMode === "edit" && editingMember) {
        await api(
          `/members/${editingMember.memberId}`,
          json("PUT", payload),
        );
        setFeedback(`'${form.name.trim()}' 회원 정보가 수정되었습니다.`);
      } else {
        await api("/members", json("POST", payload));
        setFeedback(`'${form.name.trim()}' 회원이 등록되었습니다.`);
      }
      await queryClient.invalidateQueries();
      setModalMode(null);
    } catch (err) {
      setError((err as Error).message || "회원 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(m: MemberResponse) {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 회원을 삭제할 수 있습니다.");
      return;
    }
    if (!confirm(`'${m.name}' 회원을 삭제하시겠습니까?`)) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api(`/members/${m.memberId}`, json("DELETE"));
      setFeedback(`'${m.name}' 회원이 삭제되었습니다.`);
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "회원 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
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
            disabled={!members.length}
          >
            CSV 내보내기
          </button>
          <button type="button" className="agot-btn primary" onClick={openCreate}>
            <Plus size={16} /> 회원 등록
          </button>
        </div>
      </div>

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

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>회원 목록 {members.length}명</h2>
        </div>

        <form
          className="agot-search-row"
          onSubmit={(e) => {
            e.preventDefault();
            void membersQuery.refetch();
          }}
        >
          <div className="field">
            <label htmlFor="member-search">이름 / 소속 / 부수 검색</label>
            <input
              id="member-search"
              aria-label="선수 이름 검색"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="회원 이름 또는 소속 입력"
            />
          </div>
          <button type="submit" className="agot-btn primary">
            조회
          </button>
          <button
            type="button"
            className="agot-btn"
            onClick={() => setSearchInput("")}
          >
            초기화
          </button>
        </form>

        <QueryState
          pending={membersQuery.isPending}
          error={membersQuery.error}
          retry={() => membersQuery.refetch()}
        >
          {members.length === 0 ? (
            <div className="agot-notice-box">
              등록된 회원이 없습니다. 우측 상단의 <strong>+ 회원 등록</strong> 버튼으로
              선수 정보를 등록하세요.
            </div>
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
                  {members.map((m) => (
                    <tr key={m.memberId}>
                      <td>
                        <strong>{m.name}</strong>
                      </td>
                      <td>{m.gender === "F" ? "여" : "남"}</td>
                      <td>{m.division}</td>
                      <td>{m.clubName || "-"}</td>
                      <td>{m.birthYear || "-"}</td>
                      <td>
                        {m.isLocal ? (
                          <span className="agot-pill teal">관내</span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td>
                        {m.isHopeEligible ? (
                          <span className="agot-pill blue">대상</span>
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
                            disabled={busy}
                            onClick={() => void handleDelete(m)}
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
        </QueryState>
      </section>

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
                  maxLength={30}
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
                  maxLength={50}
                  value={form.clubName}
                  onChange={(e) =>
                    setForm({ ...form, clubName: e.target.value })
                  }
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
                  min={1900}
                  max={new Date().getFullYear()}
                  value={form.birthYear}
                  onChange={(e) =>
                    setForm({ ...form, birthYear: e.target.value })
                  }
                  placeholder="예: 1965"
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
                    checked={form.isHopeEligible}
                    onChange={(e) =>
                      setForm({ ...form, isHopeEligible: e.target.checked })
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
                  maxLength={200}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="예시 회원"
                />
              </div>
            </div>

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
