"use client";
import { SelectAll } from "@/components/common/SelectAll";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Upload } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { AgotPagination } from "@/components/common/AgotPagination";
import { QueryState } from "@/components/common/QueryState";
import { useList } from "@/hooks/useApi";
import { useDebounce } from "@/hooks/useDebounce";
import { useClientPagination } from "@/hooks/usePagination";
import { api, json, queryString } from "@/lib/api";
import {
  DIVISION_OPTIONS,
  OPEN_DIVISION_OPTIONS,
  downloadCsv,
  type MemberBulkDuplicatePolicy,
  type MemberBulkRequest,
  type MemberBulkResponse,
  type MemberRequest,
  type MemberResponse,
} from "@/lib/agotData";
import {
  MEMBER_BULK_MAX_BATCH,
  downloadMemberExcelTemplate,
  mapBulkResponseToRowResults,
  parseMemberUploadFile,
  type MemberBulkRowOutcome,
  type ParsedMemberUploadRow,
} from "@/lib/memberExcel";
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
  const pagination = useClientPagination(members, {
    resetKey: debouncedKeyword.trim(),
  });

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingMember, setEditingMember] = useState<MemberResponse | null>(
      null,
  );
  const [form, setForm] = useState<MemberFormState>(emptyMemberForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadRows, setUploadRows] = useState<ParsedMemberUploadRow[]>([]);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<Set<number>>(
      () => new Set(),
  );
  const [uploadRowResults, setUploadRowResults] = useState<
      Record<number, MemberBulkRowOutcome>
  >({});
  const [duplicatePolicy, setDuplicatePolicy] =
      useState<MemberBulkDuplicatePolicy>("SKIP");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [templateBusy, setTemplateBusy] = useState(false);

  const selectableRows = uploadRows.filter((row) => {
    const status = uploadRowResults[row.rowNumber]?.status;
    return row.payload !== null && status !== "success" && status !== "skipped";
  });
  const validRowCount = uploadRows.filter((row) => row.payload !== null).length;
  const errorRowCount = uploadRows.filter((row) => row.errors.length > 0).length;
  const selectedRows = selectableRows.filter((row) =>
      selectedRowNumbers.has(row.rowNumber),
  );
  async function handleDownloadTemplate() {
    setError("");
    setTemplateBusy(true);
    try {
      await downloadMemberExcelTemplate();
    } catch (err) {
      setError(
          (err as Error).message || "엑셀 서식 다운로드에 실패했습니다.",
      );
    } finally {
      setTemplateBusy(false);
    }
  }

  function handleTriggerUpload() {
    setError("");
    setFeedback("");
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 엑셀 일괄 업로드를 실행할 수 있습니다.");
      return;
    }
    fileInputRef.current?.click();
  }

  async function handleUploadFileChange(
      e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setFeedback("");
    setUploadError("");

    try {
      const parsed = await parseMemberUploadFile(file, members);
      if (parsed.length === 0) {
        setError(
            "업로드한 파일에 등록할 선수 데이터가 없습니다. 서식의 2행부터 선수 정보를 입력해주세요.",
        );
        return;
      }

      const defaultSelected = new Set(
          parsed
              .filter((row) => row.payload !== null && !row.isSample)
              .map((row) => row.rowNumber),
      );

      setUploadFileName(file.name);
      setUploadRows(parsed);
      setSelectedRowNumbers(defaultSelected);
      setUploadRowResults({});
      setBulkProgress(null);
      setUploadModalOpen(true);
    } catch (err) {
      setError(
          (err as Error).message ||
              "엑셀 파일을 읽는 중 오류가 발생했습니다. 서식(.xlsx 또는 .csv)을 확인해주세요.",
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function closeUploadModal() {
    if (bulkBusy) return;
    setUploadModalOpen(false);
    setUploadFileName("");
    setUploadRows([]);
    setSelectedRowNumbers(new Set());
    setUploadRowResults({});
    setBulkProgress(null);
    setUploadError("");
  }

  function handleToggleRow(rowNumber: number) {
    setSelectedRowNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(rowNumber)) next.delete(rowNumber);
      else next.add(rowNumber);
      return next;
    });
  }

  async function handleBulkRegister() {
    if (!isAdmin) {
      setUploadError(
          "관리자(ADMIN) 로그인 후 엑셀 일괄 업로드를 실행할 수 있습니다.",
      );
      return;
    }

    const targets = selectedRows.filter((row) => row.payload !== null);
    if (targets.length === 0) {
      setUploadError("등록할 선수를 1명 이상 선택해주세요.");
      return;
    }

    setBulkBusy(true);
    setUploadError("");
    setBulkProgress({ done: 0, total: targets.length });

    let createdCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const nextResults: Record<number, MemberBulkRowOutcome> = {
      ...uploadRowResults,
    };
    const nextSelected = new Set(selectedRowNumbers);

    for (let offset = 0; offset < targets.length; offset += MEMBER_BULK_MAX_BATCH) {
      const chunk = targets.slice(offset, offset + MEMBER_BULK_MAX_BATCH);
      const requestBody: MemberBulkRequest = {
        members: chunk.map((row) => row.payload!),
        onDuplicate: duplicatePolicy,
      };

      try {
        const response = await api<MemberBulkResponse>(
            "/members/bulk",
            json("POST", requestBody),
        );
        const mapped = mapBulkResponseToRowResults(chunk, response);
        Object.assign(nextResults, mapped);
        for (const row of chunk) {
          const outcome = mapped[row.rowNumber]?.status;
          if (outcome === "success" || outcome === "skipped") {
            nextSelected.delete(row.rowNumber);
          }
        }
        createdCount += response.createdCount ?? 0;
        skippedCount += response.skippedCount ?? 0;
        failedCount += response.failedCount ?? 0;
      } catch (err) {
        const message = (err as Error).message || "일괄 등록 요청에 실패했습니다.";
        for (const row of chunk) {
          nextResults[row.rowNumber] = { status: "failed", message };
        }
        failedCount += chunk.length;
      }

      setUploadRowResults({ ...nextResults });
      setBulkProgress({
        done: Math.min(offset + chunk.length, targets.length),
        total: targets.length,
      });
    }

    setSelectedRowNumbers(nextSelected);
    await queryClient.invalidateQueries();
    setBulkBusy(false);
    setBulkProgress(null);

    const summaryParts = [`${createdCount}명 등록 완료`];
    if (skippedCount > 0) summaryParts.push(`${skippedCount}명 중복 건너뜀`);
    if (failedCount > 0) summaryParts.push(`${failedCount}명 실패`);

    if (failedCount === 0) {
      setFeedback(`엑셀 일괄 등록 완료: ${summaryParts.join(", ")}`);
      setUploadModalOpen(false);
      setUploadFileName("");
      setUploadRows([]);
      setSelectedRowNumbers(new Set());
      setUploadRowResults({});
    } else {
      setUploadError(
          `${summaryParts.join(", ")}. 실패 사유를 확인해주세요.`,
      );
      if (createdCount > 0 || skippedCount > 0) {
        setFeedback(`엑셀 일괄 등록 일부 완료: ${summaryParts.join(", ")}`);
      }
    }
  }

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

            <button
                type="button"
                className="agot-btn"
                disabled={templateBusy}
                onClick={() => void handleDownloadTemplate()}
            >
              <Download size={15} />
              {templateBusy ? "생성 중…" : "엑셀 서식 다운로드"}
            </button>

            <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                style={{ display: "none" }}
                onChange={(e) => void handleUploadFileChange(e)}
            />

            <button
                type="button"
                className="agot-btn"
                disabled={bulkBusy}
                onClick={handleTriggerUpload}
            >
              <Upload size={15} />
              일괄 업로드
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
                    {pagination.pageItems.map((member) => (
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
            <AgotPagination
                page={pagination.page}
                pageSize={pagination.pageSize}
                totalItems={pagination.totalItems}
                totalPages={pagination.totalPages}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                ariaLabel="선수 명부 페이지 이동"
            />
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

        {uploadModalOpen && (
            <Modal
                titleId="agot-member-upload-modal-title"
                wide
                onClose={closeUploadModal}
            >
              <div className="agot-modal-header">
                <h2 id="agot-member-upload-modal-title">
                  선수 엑셀 일괄 업로드 미리보기
                </h2>
                <button
                    type="button"
                    className="agot-modal-close"
                    aria-label="닫기"
                    disabled={bulkBusy}
                    onClick={closeUploadModal}
                >
                  ×
                </button>
              </div>

              <div
                  style={{
                    display: "flex",
                    alignItems: "flex-end",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                    marginBottom: 12,
                  }}
              >
                <div className="agot-pill-row" style={{ marginTop: 0 }}>
                  <span className="agot-pill">{uploadFileName}</span>
                  <span className="agot-pill blue">전체 {uploadRows.length}행</span>
                  <span className="agot-pill teal">등록 가능 {validRowCount}명</span>
                  <span className="agot-pill teal">선택 {selectedRows.length}명</span>
                  {errorRowCount > 0 && (
                      <span className="agot-pill red">오류 {errorRowCount}행</span>
                  )}
                </div>

                <div className="field" style={{ marginBottom: 0, minWidth: 220 }}>
                  <label htmlFor="m-bulk-duplicate-policy">중복 처리 방식</label>
                  <select
                      id="m-bulk-duplicate-policy"
                      value={duplicatePolicy}
                      disabled={bulkBusy}
                      onChange={(e) =>
                          setDuplicatePolicy(
                              e.target.value as MemberBulkDuplicatePolicy,
                          )
                      }
                  >
                    <option value="SKIP">중복 선수 건너뛰기 (권장)</option>
                    <option value="ALLOW">중복 허용 (모두 등록)</option>
                    <option value="FAIL">중복 시 실패 처리</option>
                  </select>
                </div>
              </div>

              {uploadRows.some((row) => row.isSample) && (
                  <div
                      className="agot-notice-box"
                      style={{ marginTop: 0, marginBottom: 12 }}
                  >
                    예시 데이터 행은 기본 선택에서 제외되었습니다. 등록이 필요한
                    경우에만 직접 체크해주세요.
                  </div>
              )}

              {bulkProgress && (
                  <div
                      className="agot-notice-box"
                      role="status"
                      style={{ marginTop: 0, marginBottom: 12 }}
                  >
                    선수 일괄 등록 중… ({bulkProgress.done} / {bulkProgress.total})
                  </div>
              )}

              <div
                  className="agot-table-wrap"
                  style={{
                    maxHeight: 380,
                    overflowY: "auto",
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    marginBottom: 12,
                  }}
              >
                <table className="agot-table">
                  <thead>
                  <tr>
                    <th>
                      <SelectAll
                        ids={selectableRows.map((row) => row.rowNumber)}
                        selected={Array.from(selectedRowNumbers)}
                        disabled={bulkBusy}
                        onChange={(ids) => setSelectedRowNumbers(new Set(ids))}
                      />
                    </th>
                    <th>행</th>
                    <th>이름</th>
                    <th>성별</th>
                    <th>관내부수</th>
                    <th>오픈부수</th>
                    <th>소속 클럽</th>
                    <th>출생연도</th>
                    <th>관내</th>
                    <th>희망부</th>
                    <th>상태</th>
                  </tr>
                  </thead>
                  <tbody>
                  {uploadRows.map((row) => {
                    const result = uploadRowResults[row.rowNumber];
                    const isDone =
                        result?.status === "success" ||
                        result?.status === "skipped";
                    const canSelect = row.payload !== null && !isDone;
                    const checked = selectedRowNumbers.has(row.rowNumber);

                    return (
                        <tr key={row.rowNumber}>
                          <td>
                            <input
                                type="checkbox"
                                aria-label={`${row.rowNumber}행 선택`}
                                checked={checked}
                                disabled={bulkBusy || !canSelect}
                                onChange={() => handleToggleRow(row.rowNumber)}
                                style={{
                                  width: 16,
                                  height: 16,
                                  accentColor: "#0f766e",
                                }}
                            />
                          </td>
                          <td>{row.rowNumber}</td>
                          <td>
                            <strong>{row.raw.name || "-"}</strong>
                          </td>
                          <td>
                            {row.payload
                                ? row.payload.gender === "F"
                                    ? "여"
                                    : "남"
                                : row.raw.gender || "-"}
                          </td>
                          <td>{row.payload?.division || row.raw.division || "-"}</td>
                          <td>
                            {row.payload
                                ? row.payload.openDivision || "-"
                                : row.raw.openDivision || "-"}
                          </td>
                          <td>{row.payload?.clubName || row.raw.clubName || "-"}</td>
                          <td>{row.payload?.birthYear || row.raw.birthYear || "-"}</td>
                          <td>
                            {row.payload
                                ? row.payload.isLocal
                                    ? "관내"
                                    : "-"
                                : row.raw.isLocal || "-"}
                          </td>
                          <td>
                            {row.payload
                                ? row.payload.isHopeEligible
                                    ? "대상"
                                    : "-"
                                : row.raw.isHopeEligible || "-"}
                          </td>
                          <td>
                            {result?.status === "success" ? (
                                <span className="agot-pill teal">등록 완료</span>
                            ) : result?.status === "skipped" ? (
                                <>
                                  <span className="agot-pill amber">중복 건너뜀</span>
                                  {result.message && (
                                      <span className="agot-table-sub">
                                        {result.message}
                                      </span>
                                  )}
                                </>
                            ) : result?.status === "failed" ? (
                                <>
                                  <span className="agot-pill red">등록 실패</span>
                                  <span className="agot-table-sub">
                                    {result.message}
                                  </span>
                                </>
                            ) : row.errors.length > 0 ? (
                                <>
                                  <span className="agot-pill red">오류</span>
                                  <span className="agot-table-sub">
                                    {row.errors.join(" / ")}
                                  </span>
                                </>
                            ) : row.isSample ? (
                                <span className="agot-pill">예시 행</span>
                            ) : row.warnings.length > 0 ? (
                                <>
                                  <span className="agot-pill amber">중복 주의</span>
                                  <span className="agot-table-sub">
                                    {row.warnings.join(" / ")}
                                  </span>
                                </>
                            ) : (
                                <span className="agot-pill teal">등록 가능</span>
                            )}
                          </td>
                        </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>

              {uploadError && (
                  <p className="alert" role="alert">
                    {uploadError}
                  </p>
              )}

              <div className="agot-modal-footer">
                <button
                    type="button"
                    className="agot-btn"
                    disabled={bulkBusy}
                    onClick={closeUploadModal}
                >
                  취소
                </button>
                <button
                    type="button"
                    className="agot-btn primary"
                    disabled={bulkBusy || selectedRows.length === 0}
                    onClick={() => void handleBulkRegister()}
                >
                  {bulkBusy
                      ? `등록 중… (${bulkProgress?.done ?? 0}/${bulkProgress?.total ?? selectedRows.length})`
                      : `${selectedRows.length}명 일괄 등록`}
                </button>
              </div>
            </Modal>
        )}
      </div>
  );
}