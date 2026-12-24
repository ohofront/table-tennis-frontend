"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Upload } from "lucide-react";
import { ClubFormModal } from "@/components/agot/ClubFormModal";
import { ClubUploadResultModal } from "@/components/agot/ClubUploadResultModal";
import { QueryState } from "@/components/common/QueryState";
import {
  CLUB_DEFAULT_PAGE_SIZE,
  CLUB_DEFAULT_SORT,
  deleteClub,
  downloadClubsTemplateCsv,
  exportClubsCsv,
  fetchClubs,
  formatClubApiError,
  triggerBlobDownload,
  uploadClubsCsv,
  type ClubResponse,
  type ClubUploadResponse,
} from "@/lib/clubs";

export function AgotClubs() {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [page, setPage] = useState(0);
  const [sort] = useState(CLUB_DEFAULT_SORT);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingClub, setEditingClub] = useState<ClubResponse | null>(null);

  const [busyAction, setBusyAction] = useState<
    null | "export" | "template" | "upload" | "delete"
  >(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadResult, setUploadResult] = useState<{
    fileName: string;
    data: ClubUploadResponse;
  } | null>(null);

  const clubsQuery = useQuery({
    queryKey: ["clubs", appliedKeyword, page, CLUB_DEFAULT_PAGE_SIZE, sort],
    queryFn: ({ signal }) =>
      fetchClubs(
        {
          keyword: appliedKeyword || undefined,
          page,
          size: CLUB_DEFAULT_PAGE_SIZE,
          sort,
        },
        signal,
      ),
  });

  const clubs = clubsQuery.data?.items ?? [];
  const meta = clubsQuery.data?.meta ?? {
    page,
    size: CLUB_DEFAULT_PAGE_SIZE,
    total: 0,
  };
  const totalPages = Math.max(1, Math.ceil(meta.total / meta.size));

  useEffect(() => {
    if (clubsQuery.data && page > 0 && page >= totalPages) {
      setPage(totalPages - 1);
    }
  }, [clubsQuery.data, page, totalPages]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextKeyword = searchInput.trim();
    setError("");
    if (nextKeyword === appliedKeyword && page === 0) {
      void clubsQuery.refetch();
      return;
    }
    setAppliedKeyword(nextKeyword);
    setPage(0);
  }

  function handleResetSearch() {
    setError("");
    setSearchInput("");
    if (appliedKeyword === "" && page === 0) {
      void clubsQuery.refetch();
      return;
    }
    setAppliedKeyword("");
    setPage(0);
  }

  async function handleExportCsv() {
    setError("");
    setFeedback("");
    setBusyAction("export");
    try {
      const blob = await exportClubsCsv({
        keyword: appliedKeyword || undefined,
        sort,
      });
      triggerBlobDownload(blob, "clubs.csv");
    } catch (err) {
      setError(formatClubApiError(err, "CSV 내보내기에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadTemplate() {
    setError("");
    setFeedback("");
    setBusyAction("template");
    try {
      const blob = await downloadClubsTemplateCsv();
      triggerBlobDownload(blob, "clubs_template.csv");
    } catch (err) {
      setError(formatClubApiError(err, "샘플 양식 다운로드에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  function handleTriggerUpload() {
    setError("");
    setFeedback("");
    fileInputRef.current?.click();
  }

  async function handleUploadFileChange(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setFeedback("");
    setBusyAction("upload");

    try {
      const result = await uploadClubsCsv(file, "UPSERT");
      setUploadResult({ fileName: file.name, data: result });
      setFeedback(
        `CSV 일괄 업로드 완료: 성공 ${result.successCount.toLocaleString()}건 (신규 ${result.createdCount.toLocaleString()}건, 갱신 ${result.updatedCount.toLocaleString()}건), 실패 ${result.failedCount.toLocaleString()}건`,
      );
      await queryClient.invalidateQueries({ queryKey: ["clubs"] });
    } catch (err) {
      setError(formatClubApiError(err, "CSV 일괄 업로드에 실패했습니다."));
    } finally {
      setBusyAction(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function openCreateModal() {
    setError("");
    setFeedback("");
    setEditingClub(null);
    setModalMode("create");
  }

  function openEditModal(club: ClubResponse) {
    setError("");
    setFeedback("");
    setEditingClub(club);
    setModalMode("edit");
  }

  async function handleSaved(saved: ClubResponse, mode: "create" | "edit") {
    setModalMode(null);
    setEditingClub(null);
    setFeedback(
      mode === "edit"
        ? `'${saved.name}' 정보가 수정되었습니다.`
        : `'${saved.name}'이(가) 등록되었습니다.`,
    );
    await queryClient.invalidateQueries({ queryKey: ["clubs"] });
  }

  async function handleDelete(club: ClubResponse) {
    if (
      !confirm(`'${club.name}' 클럽/동호회/단체를 삭제하시겠습니까?`)
    ) {
      return;
    }

    setError("");
    setFeedback("");
    setBusyAction("delete");

    try {
      await deleteClub(club.clubId);
      setFeedback(`'${club.name}'이(가) 삭제되었습니다.`);
      await queryClient.invalidateQueries({ queryKey: ["clubs"] });
    } catch (err) {
      setError(formatClubApiError(err, "클럽/동호회/단체 삭제에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>클럽/동호회/단체</h1>
          <p>클럽/동호회/단체 정보를 등록하고 관리합니다</p>
        </div>

        <div className="agot-header-actions">
          <button
            type="button"
            className="agot-btn"
            disabled={busyAction !== null}
            onClick={() => void handleExportCsv()}
          >
            <Download size={15} />
            {busyAction === "export" ? "내보내는 중…" : "CSV 내보내기"}
          </button>

          <button
            type="button"
            className="agot-btn primary"
            disabled={busyAction !== null}
            onClick={openCreateModal}
          >
            <Plus size={16} /> 신규 등록
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className="agot-notice-box"
          role="status"
          style={{ marginBottom: 14 }}
        >
          {feedback}
        </div>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>클럽/동호회/단체 목록 {meta.total.toLocaleString()}건</h2>
        </div>

        <form className="agot-search-row" onSubmit={handleSearchSubmit}>
          <div className="field">
            <label htmlFor="club-search">클럽/동호회/단체 명 검색</label>
            <input
              id="club-search"
              aria-label="클럽/동호회/단체 명 검색"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="클럽/동호회/단체명 입력"
            />
          </div>

          <button
            type="button"
            className="agot-btn"
            disabled={busyAction !== null}
            onClick={() => void handleDownloadTemplate()}
          >
            <Download size={15} />
            {busyAction === "template" ? "다운로드 중…" : "다운로드"}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            style={{ display: "none" }}
            onChange={(e) => void handleUploadFileChange(e)}
          />

          <button
            type="button"
            className="agot-btn"
            disabled={busyAction !== null}
            onClick={handleTriggerUpload}
          >
            <Upload size={15} />
            {busyAction === "upload" ? "업로드 중…" : "업로드"}
          </button>

          <button type="submit" className="agot-btn primary">
            조회
          </button>

          <button
            type="button"
            className="agot-btn"
            onClick={handleResetSearch}
          >
            초기화
          </button>
        </form>

        <QueryState
          pending={clubsQuery.isPending}
          error={clubsQuery.error}
          retry={() => clubsQuery.refetch()}
        >
          {clubs.length === 0 ? (
            <div className="agot-notice-box">
              {appliedKeyword
                ? `'${appliedKeyword}'에 해당하는 클럽/동호회/단체가 없습니다.`
                : "등록된 클럽/동호회/단체가 없습니다. 우측 상단의 신규 등록 버튼으로 정보를 등록하세요."}
            </div>
          ) : (
            <>
              <div className="agot-table-wrap">
                <table className="agot-table">
                  <thead>
                    <tr>
                      <th>클럽/동호회/단체</th>
                      <th>지역</th>
                      <th>회장/대표</th>
                      <th>연락처</th>
                      <th>인원</th>
                      <th>설립일자</th>
                      <th>관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clubs.map((club) => (
                      <tr key={club.clubId}>
                        <td>
                          <strong>{club.name}</strong>
                        </td>
                        <td>{club.region || "-"}</td>
                        <td>{club.representativeName || "-"}</td>
                        <td>{club.contact || "-"}</td>
                        <td>{(club.memberCount ?? 0).toLocaleString()}명</td>
                        <td>{club.establishedDate || "-"}</td>
                        <td>
                          <div className="agot-row-actions">
                            <button
                              type="button"
                              className="agot-btn sm"
                              disabled={busyAction !== null}
                              onClick={() => openEditModal(club)}
                            >
                              수정
                            </button>
                            <button
                              type="button"
                              className="agot-btn sm danger-outline"
                              disabled={busyAction !== null}
                              onClick={() => void handleDelete(club)}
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

              {totalPages > 1 && (
                <nav
                  className="pagination"
                  aria-label="클럽/동호회/단체 목록 페이지 이동"
                  style={{ marginTop: 16 }}
                >
                  <button
                    type="button"
                    disabled={page === 0 || clubsQuery.isFetching}
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  >
                    이전
                  </button>
                  <span>
                    {page + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages || clubsQuery.isFetching}
                    onClick={() =>
                      setPage((prev) => Math.min(totalPages - 1, prev + 1))
                    }
                  >
                    다음
                  </button>
                </nav>
              )}
            </>
          )}
        </QueryState>
      </section>

      {modalMode && (
        <ClubFormModal
          mode={modalMode}
          club={editingClub}
          onClose={() => {
            setModalMode(null);
            setEditingClub(null);
          }}
          onSaved={(saved, mode) => void handleSaved(saved, mode)}
        />
      )}

      {uploadResult && (
        <ClubUploadResultModal
          fileName={uploadResult.fileName}
          result={uploadResult.data}
          onClose={() => setUploadResult(null)}
        />
      )}
    </div>
  );
}
