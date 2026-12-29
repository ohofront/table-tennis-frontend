"use client";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api, json } from "@/lib/api";
import { useActiveTournament } from "@/store/agot";
import type { NormalizedAgotTournament } from "@/lib/agotData";
import { QueryState } from "@/components/common/QueryState";
import { AgotPagination } from "@/components/common/AgotPagination";
import { Modal } from "@/components/common/Modal";
import { useClientPagination } from "@/hooks/usePagination";
import { useAuth } from "@/store/auth";

interface TournamentFormState {
  name: string;
  date: string;
  region: string;
  hostName: string;
  venue: string;
  notes: string;
}

const emptyForm = (): TournamentFormState => ({
  name: "",
  date: new Date().toISOString().slice(0, 10),
  region: "마포구",
  hostName: "AGOT",
  venue: "",
  notes: "",
});

export function AgotTournaments() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  const {
    tournamentsQuery,
    tournaments,
    activeTournament,
    selectTournament,
  } = useActiveTournament(false);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingTarget, setEditingTarget] =
    useState<NormalizedAgotTournament | null>(null);
  const [form, setForm] = useState<TournamentFormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const pagination = useClientPagination(tournaments);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditingTarget(null);
      setForm(emptyForm());
      setError("");
      setModalMode("create");
      router.replace("/tournaments");
    }
  }, [searchParams, router]);

  function openCreate() {
    setEditingTarget(null);
    setForm(emptyForm());
    setError("");
    setModalMode("create");
  }

  function openEdit(t: NormalizedAgotTournament) {
    setEditingTarget(t);
    setForm({
      name: t.name,
      date: t.startDate || new Date().toISOString().slice(0, 10),
      region: t.region || "",
      hostName: t.hostName || "",
      venue: t.venue === "-" ? "" : t.venue,
      notes: t.notes || "",
    });
    setError("");
    setModalMode("edit");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대회를 등록하거나 수정할 수 있습니다.");
      return;
    }
    if (!form.name.trim() || !form.date) {
      setError("대회명과 대회일은 필수 항목입니다.");
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");

    const year =
      Number(form.date.slice(0, 4)) ||
      editingTarget?.year ||
      new Date().getFullYear();
    const payload = {
      tournamentYear: editingTarget ? editingTarget.year : year,
      tournamentName: form.name.trim(),
      startDate: form.date,
      endDate: form.date,
      region: form.region.trim() || undefined,
      hostName: form.hostName.trim() || undefined,
      location: form.venue.trim() || undefined,
      notes: form.notes.trim() || undefined,
      status: editingTarget?.status ?? "SCHEDULED",
    };

    try {
      if (modalMode === "edit" && editingTarget) {
        await api(
          `/tournaments/${editingTarget.year}/${editingTarget.tournamentId}`,
          json("PUT", payload),
        );
        setFeedback(`'${form.name.trim()}' 대회 정보가 수정되었습니다.`);
      } else {
        const created = await api<{
          tournamentId?: number | string;
          tournamentYear?: number;
        }>("/tournaments", json("POST", payload));
        if (created?.tournamentId) {
          selectTournament(
            `${created.tournamentYear ?? year}/${created.tournamentId}`,
          );
        }
        setFeedback(`'${form.name.trim()}' 대회가 등록되었습니다.`);
      }
      await queryClient.invalidateQueries();
      setModalMode(null);
    } catch (err) {
      setError((err as Error).message || "대회 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(t: NormalizedAgotTournament) {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 대회를 삭제할 수 있습니다.");
      return;
    }
    if (!confirm(`'${t.name}' 대회를 삭제하시겠습니까?`)) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await api(
        `/tournaments/${t.year}/${t.tournamentId}`,
        json("DELETE"),
      );
      setFeedback(`'${t.name}' 대회가 삭제되었습니다.`);
      await queryClient.invalidateQueries();
    } catch (err) {
      setError((err as Error).message || "대회 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>대회 관리</h1>
          <p>대회 기본정보와 운영 종목을 등록하고 관리합니다.</p>
        </div>
        <div className="agot-header-actions">
          <button type="button" className="agot-btn primary" onClick={openCreate}>
            <Plus size={16} /> 신규 대회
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

      <QueryState
        pending={tournamentsQuery.isPending}
        error={tournamentsQuery.error}
        retry={() => tournamentsQuery.refetch()}
      >
        <section className="agot-card">
          <div className="agot-card-header">
            <h2>등록 대회 {tournaments.length}건</h2>
          </div>

          {tournaments.length === 0 ? (
            <div className="agot-notice-box">
              등록된 대회가 없습니다. 우측 상단의 <strong>+ 신규 대회</strong> 버튼을 눌러
              대회를 생성하세요.
            </div>
          ) : (
            <div className="agot-table-wrap">
              <table className="agot-table">
                <thead>
                  <tr>
                    <th>대회명</th>
                    <th>대회일</th>
                    <th>지역 / 장소</th>
                    <th>종목</th>
                    <th>진행률</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((t) => {
                    const isSelected = activeTournament?.key === t.key;
                    const placeLabel =
                      [t.region, t.venue !== "-" ? t.venue : ""]
                        .filter(Boolean)
                        .join(" / ") || "-";

                    return (
                      <tr key={t.key}>
                        <td>
                          <div className="flex items-center gap-2 flex-wrap">
                            <strong>{t.name}</strong>
                            {isSelected && (
                              <span className="agot-pill teal">선택됨</span>
                            )}
                          </div>
                        </td>
                        <td>{t.startDate || "-"}</td>
                        <td>{placeLabel}</td>
                        <td>{t.competitionCount}</td>
                        <td>{t.progressRate}%</td>
                        <td>
                          <div className="agot-row-actions">
                            <button
                              type="button"
                              className="agot-btn sm"
                              disabled={isSelected}
                              onClick={() => selectTournament(t.key)}
                            >
                              선택
                            </button>
                            <button
                              type="button"
                              className="agot-btn sm"
                              onClick={() => openEdit(t)}
                            >
                              수정
                            </button>
                            <button
                              type="button"
                              className="agot-btn sm danger-outline"
                              disabled={busy}
                              onClick={() => void handleDelete(t)}
                            >
                              삭제
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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
            ariaLabel="대회 목록 페이지 이동"
          />
        </section>
      </QueryState>

      {modalMode && (
        <Modal
          titleId="agot-tournament-modal-title"
          wide
          onClose={() => setModalMode(null)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-tournament-modal-title">
              {modalMode === "edit" ? "대회 수정" : "신규 대회 등록"}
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
            <div className="field">
              <label htmlFor="t-name">대회명 *</label>
              <input
                id="t-name"
                type="text"
                required
                maxLength={100}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="예: AGOT 친선 탁구대회"
              />
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="t-date">대회일 *</label>
                <input
                  id="t-date"
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="t-region">지역</label>
                <input
                  id="t-region"
                  type="text"
                  maxLength={50}
                  value={form.region}
                  onChange={(e) => setForm({ ...form, region: e.target.value })}
                  placeholder="마포구"
                />
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="t-host">동호회 / 주최</label>
                <input
                  id="t-host"
                  type="text"
                  maxLength={50}
                  value={form.hostName}
                  onChange={(e) =>
                    setForm({ ...form, hostName: e.target.value })
                  }
                  placeholder="AGOT"
                />
              </div>
              <div className="field">
                <label htmlFor="t-venue">장소</label>
                <input
                  id="t-venue"
                  type="text"
                  maxLength={100}
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  placeholder="AGOT 탁구장"
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="t-notes">비고</label>
              <textarea
                id="t-notes"
                rows={3}
                maxLength={500}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="대회 안내 및 특이사항을 입력하세요."
              />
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
