"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { QueryState } from "@/components/common/QueryState";
import { useList } from "@/hooks/useApi";
import { useDebounce } from "@/hooks/useDebounce";
import { api, json, queryString } from "@/lib/api";
import {
  DIVISION_OPTIONS,
  OPEN_DIVISION_OPTIONS,
  downloadCsv,
  type MemberRequest,
  type MemberResponse,
} from "@/lib/agotData";
import { useAuth } from "@/store/auth";

interface MemberFormState {
  name: string;
  gender: "M" | "F";
  division: string;
  openDivision: string;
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
  openDivision: "",
  clubName: "AGOT",
  birthYear: "",
  isLocal: false,
  isHopeEligible: false,
  notes: "",
});

const hasDivisionOption = (value: string) =>
  DIVISION_OPTIONS.some((option) => option.value === value);

const hasOpenDivisionOption = (value: string) =>
  OPEN_DIVISION_OPTIONS.some((option) => option.value === value);

export function AgotMembers() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((state) => state.session?.user.role === "ADMIN");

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

  function openEdit(member: MemberResponse) {
    setEditingMember(member);
    setForm({
      name: member.name,
      gender: member.gender === "F" ? "F" : "M",
      division: member.division || "6부",
      openDivision: member.openDivision || "",
      clubName: member.clubName || "",
      birthYear: member.birthYear ? String(member.birthYear) : "",
      isLocal: Boolean(member.isLocal),
      isHopeEligible: Boolean(member.isHopeEligible),
      notes: member.notes || "",
    });
    setError("");
    setModalMode("edit");
  }

  function handleExportCsv() {
    downloadCsv(
        `AGOT_선수명부_${new Date().toISOString().slice(0, 10)}.csv`,
        ["이름", "성별", "관내부수", "오픈부수", "소속 클럽", "출생연도", "관내", "희망부", "비고"],
        members.map((member) => [
          member.name,
          member.gender === "F" ? "여" : "남",
          member.division,
          member.openDivision || "-",
          member.clubName || "-",
          member.birthYear ? String(member.birthYear) : "-",
          member.isLocal ? "관내" : "-",
          member.isHopeEligible ? "대상" : "-",
          member.notes || "",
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
      setError("관리자(ADMIN) 로그인 후 선수 정보를 등록하거나 수정할 수 있습니다.");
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
      openDivision: form.openDivision || null,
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
        await api(`/members/${editingMember.memberId}`, json("PUT", payload));
        setFeedback(`'${form.name.trim()}' 선수 정보가 수정되었습니다.`);
      } else {
        await api("/members", json("POST", payload));
        setFeedback(`'${form.name.trim()}' 선수가 등록되었습니다.`);
      }

      await queryClient.invalidateQueries();
      setModalMode(null);
    } catch (err) {
      setError((err as Error).message || "선수 정보 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(member: MemberResponse) {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 선수를 삭제할 수 있습니다.");
      return;
    }

    if (!confirm(`'${member.name}' 선수를 삭제하시겠습니까?`)) {
      return;
    }

    setBusy(true);
    setError("");
    setFeedback("");

    try {
      await api(`/members/${member.memberId}`, json("DELETE"));
      setFeedback(`'${member.name}' 선수가 삭제되었습니다.`);
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "선수 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
      <div>
        <div className="agot-page-header">
          <div>
            <h1>선수 명부 관리</h1>
            <p>
              대회 참가 선수의 이름, 소속 클럽, 관내부수, 오픈부수, 성별, 참가 자격을
              관리합니다.
            </p>
          </div>

          <div className="agot-header-actions">
            <button
                type="button"
                className="agot-btn"
                onClick={handleExportCsv}
                disabled={!members.length}
            >
              선수 CSV 내보내기
            </button>

            <button type="button" className="agot-btn primary" onClick={openCreate}>
              <Plus size={16} /> 선수 등록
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
            <h2>선수 목록 {members.length}명</h2>
          </div>

          <form
              className="agot-search-row"
              onSubmit={(e) => {
                e.preventDefault();
                void membersQuery.refetch();
              }}
          >
            <div className="field">
              <label htmlFor="member-search">선수 이름 또는 소속 검색</label>
              <input
                  id="member-search"
                  aria-label="선수 이름 또는 소속 검색"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="선수 이름 또는 소속 입력"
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
                  등록된 선수가 없습니다. 우측 상단의{" "}
                  <strong>+ 선수 등록</strong> 버튼으로 선수 정보를 등록하세요.
                </div>
            ) : (
                <div className="agot-table-wrap">
                  <table className="agot-table">
                    <thead>
                    <tr>
                      <th>이름</th>
                      <th>성별</th>
                      <th>관내부수</th>
                      <th>오픈부수</th>
                      <th>소속 클럽</th>
                      <th>출생연도</th>
                      <th>관내</th>
                      <th>희망부</th>
                      <th>관리</th>
                    </tr>
                    </thead>
                    <tbody>
                    {members.map((member) => (
                        <tr key={member.memberId}>
                          <td>
                            <strong>{member.name}</strong>
                          </td>
                          <td>{member.gender === "F" ? "여" : "남"}</td>
                          <td>{member.division}</td>
                          <td>{member.openDivision || "-"}</td>
                          <td>{member.clubName || "-"}</td>
                          <td>{member.birthYear || "-"}</td>
                          <td>
                            {member.isLocal ? (
                                <span className="agot-pill teal">관내</span>
                            ) : (
                                "-"
                            )}
                          </td>
                          <td>
                            {member.isHopeEligible ? (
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
                                  onClick={() => openEdit(member)}
                              >
                                수정
                              </button>
                              <button
                                  type="button"
                                  className="agot-btn sm danger-outline"
                                  disabled={busy}
                                  onClick={() => void handleDelete(member)}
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
                  {modalMode === "edit" ? "선수 수정" : "선수 등록"}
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
                    <label htmlFor="m-division">관내부수</label>
                    <select
                        id="m-division"
                        value={form.division}
                        onChange={(e) =>
                            setForm({ ...form, division: e.target.value })
                        }
                    >
                      {form.division && !hasDivisionOption(form.division) && (
                          <option value={form.division}>
                            {form.division} (기존 값)
                          </option>
                      )}
                      {DIVISION_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="m-open-division">오픈부수 (선택)</label>
                    <select
                        id="m-open-division"
                        value={form.openDivision}
                        onChange={(e) =>
                            setForm({ ...form, openDivision: e.target.value })
                        }
                    >
                      <option value="">미등록</option>
                      {form.openDivision &&
                          !hasOpenDivisionOption(form.openDivision) && (
                              <option value={form.openDivision}>
                                {form.openDivision} (기존 값)
                              </option>
                          )}
                      {OPEN_DIVISION_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="agot-select-grid" style={{ marginBottom: 14 }}>
                  <div className="field">
                    <label htmlFor="m-club">소속 클럽</label>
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
                </div>

                <div className="agot-select-grid" style={{ marginBottom: 14 }}>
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
                </div>

                <div className="agot-select-grid" style={{ marginBottom: 10 }}>
                  <div className="field">
                    <label htmlFor="m-notes">비고</label>
                    <input
                        id="m-notes"
                        type="text"
                        maxLength={200}
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        placeholder="선수 특이사항"
                    />
                  </div>
                </div>

                <p
                    className="muted"
                    style={{
                      margin: "0 0 14px",
                      fontSize: 12.5,
                      lineHeight: 1.5,
                    }}
                >
                  오픈 종목에는 오픈부수를 적용합니다. 미등록 시 관내부수가 적용되며,
                  관내 종목에는 관내부수가 적용됩니다.
                </p>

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