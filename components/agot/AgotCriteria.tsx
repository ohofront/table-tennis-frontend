"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { AgotPagination } from "@/components/common/AgotPagination";
import { QueryState } from "@/components/common/QueryState";
import { useList } from "@/hooks/useApi";
import { useClientPagination } from "@/hooks/usePagination";
import { api, json, queryString } from "@/lib/api";
import {
  COMMON_CRITERIA_RULES,
  EVENT_CRITERIA_CATEGORY_OPTIONS,
  EVENT_CRITERIA_GENDER_OPTIONS,
  type EventCriteriaCategory,
  type EventCriteriaGender,
  type EventCriteriaRegionScope,
  type EventCriteriaRequest,
  type EventCriteriaResponse,
} from "@/lib/agotData";
import { useAuth } from "@/store/auth";

interface CriteriaFormState {
  category: EventCriteriaCategory;
  name: string;
  regionScope: EventCriteriaRegionScope;
  gender: EventCriteriaGender;
  divisionRange: string;
  displayOrder: string;
  handicapSumMin: string;
  handicapSumMax: string;
  maxHandicap: string;
  description: string;
}

const emptyCriteriaForm = (
  defaultCategory: EventCriteriaCategory = "SINGLES",
): CriteriaFormState => ({
  category: defaultCategory,
  name: "",
  regionScope: "OPEN",
  gender: "ANY",
  divisionRange: "",
  displayOrder: "",
  handicapSumMin: "",
  handicapSumMax: "",
  maxHandicap: "",
  description: "",
});

const CATEGORY_VALUES = new Set<string>(
  EVENT_CRITERIA_CATEGORY_OPTIONS.map((option) => option.value),
);
const GENDER_VALUES = new Set<string>(
  EVENT_CRITERIA_GENDER_OPTIONS.map((option) => option.value),
);

function formatCriteriaError(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function parseOptionalInt(
  raw: string,
  label: string,
  minValue = -2_147_483_648,
): { valid: boolean; value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: null };
  if (!/^-?\d+$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: `${label} 항목은 정수로 입력해주세요.`,
    };
  }
  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < minValue ||
    parsed > 2_147_483_647
  ) {
    return {
      valid: false,
      value: null,
      error: `${label} 항목은 ${minValue} 이상 2147483647 이하로 입력해주세요.`,
    };
  }
  return { valid: true, value: parsed };
}

export function AgotCriteria() {
  const queryClient = useQueryClient();
  const isAdmin = useAuth((state) => state.session?.user.role === "ADMIN");

  const [categoryFilter, setCategoryFilter] = useState<
    "" | EventCriteriaCategory
  >("");

  const criteriaPath = `/event-criteria${queryString({
    category: categoryFilter || undefined,
  })}`;
  const criteriaQuery = useList<EventCriteriaResponse>(criteriaPath);
  const items = criteriaQuery.data ?? [];
  const pagination = useClientPagination(items, { resetKey: categoryFilter });

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingItem, setEditingItem] = useState<EventCriteriaResponse | null>(
    null,
  );
  const [form, setForm] = useState<CriteriaFormState>(() =>
    emptyCriteriaForm(),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  function openCreate() {
    setEditingItem(null);
    setForm(emptyCriteriaForm(categoryFilter || "SINGLES"));
    setError("");
    setModalMode("create");
  }

  function openEdit(item: EventCriteriaResponse) {
    setEditingItem(item);
    setForm({
      category: CATEGORY_VALUES.has(item.category)
        ? (item.category as EventCriteriaCategory)
        : "SINGLES",
      name: item.name || "",
      regionScope: item.regionScope === "LOCAL" ? "LOCAL" : "OPEN",
      gender:
        item.gender && GENDER_VALUES.has(item.gender)
          ? (item.gender as EventCriteriaGender)
          : "ANY",
      divisionRange: item.divisionRange || "",
      displayOrder:
        item.displayOrder !== undefined && item.displayOrder !== null
          ? String(item.displayOrder)
          : "",
      handicapSumMin:
        item.handicapSumMin !== undefined && item.handicapSumMin !== null
          ? String(item.handicapSumMin)
          : "",
      handicapSumMax:
        item.handicapSumMax !== undefined && item.handicapSumMax !== null
          ? String(item.handicapSumMax)
          : "",
      maxHandicap:
        item.maxHandicap !== undefined && item.maxHandicap !== null
          ? String(item.maxHandicap)
          : "",
      description: item.description || "",
    });
    setError("");
    setModalMode("edit");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();

    if (!form.name.trim()) {
      setError("종목명은 필수 입력 항목입니다.");
      return;
    }

    if (!form.divisionRange.trim()) {
      setError("부수 / 합계는 필수 입력 항목입니다.");
      return;
    }

    if (!isAdmin) {
      setError(
        "관리자(ADMIN) 로그인 후 종목 기준을 등록하거나 수정할 수 있습니다.",
      );
      return;
    }

    const displayOrderResult = parseOptionalInt(
      form.displayOrder,
      "표시 순서",
      1,
    );
    if (!displayOrderResult.valid) {
      setError(displayOrderResult.error!);
      return;
    }

    const handicapMinResult = parseOptionalInt(
      form.handicapSumMin,
      "최소 부수합",
    );
    if (!handicapMinResult.valid) {
      setError(handicapMinResult.error!);
      return;
    }

    const handicapMaxResult = parseOptionalInt(
      form.handicapSumMax,
      "최대 부수합",
    );
    if (!handicapMaxResult.valid) {
      setError(handicapMaxResult.error!);
      return;
    }

    if (
      handicapMinResult.value !== null &&
      handicapMaxResult.value !== null &&
      handicapMinResult.value > handicapMaxResult.value
    ) {
      setError("최소 부수합은 최대 부수합보다 클 수 없습니다.");
      return;
    }

    const maxHandicapResult = parseOptionalInt(
      form.maxHandicap,
      "최대 핸디캡",
      0,
    );
    if (!maxHandicapResult.valid) {
      setError(maxHandicapResult.error!);
      return;
    }

    const payload: EventCriteriaRequest = {
      category: form.category,
      name: form.name.trim(),
      gender: form.gender,
      regionScope: form.regionScope,
      divisionRange: form.divisionRange.trim(),
      handicapSumMin: handicapMinResult.value ?? undefined,
      handicapSumMax: handicapMaxResult.value ?? undefined,
      maxHandicap: maxHandicapResult.value ?? undefined,
      description: form.description.trim() || undefined,
      ...(displayOrderResult.value !== null
        ? { displayOrder: displayOrderResult.value }
        : {}),
    };

    setBusy(true);
    setError("");
    setFeedback("");

    try {
      if (modalMode === "edit" && editingItem) {
        await api<EventCriteriaResponse>(
          `/event-criteria/${editingItem.criteriaId}`,
          json("PUT", payload),
        );
        setFeedback(`'${form.name.trim()}' 종목 기준이 수정되었습니다.`);
      } else {
        await api<EventCriteriaResponse>(
          "/event-criteria",
          json("POST", payload),
        );
        setFeedback(`'${form.name.trim()}' 종목 기준이 등록되었습니다.`);
      }

      await queryClient.invalidateQueries();
      setModalMode(null);
    } catch (err) {
      setError(formatCriteriaError(err, "종목 기준 저장에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: EventCriteriaResponse) {
    if (!isAdmin) {
      setError("관리자(ADMIN) 로그인 후 종목 기준을 삭제할 수 있습니다.");
      return;
    }

    if (!confirm(`'${item.name}' 종목 기준을 삭제하시겠습니까?`)) {
      return;
    }

    setBusy(true);
    setError("");
    setFeedback("");

    try {
      await api<void>(`/event-criteria/${item.criteriaId}`, json("DELETE"));
      setFeedback(`'${item.name}' 종목 기준이 삭제되었습니다.`);
      await queryClient.invalidateQueries();
    } catch (err) {
      setError(formatCriteriaError(err, "종목 기준 삭제에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>종목 및 참가 기준</h1>
          <p>첨부하신 대회 종목표를 운영 기준으로 정리했습니다.</p>
        </div>

        <div className="agot-header-actions">
          <button
            type="button"
            className="agot-btn primary"
            onClick={openCreate}
          >
            <Plus size={16} /> 종목 기준 등록
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className="agot-notice-box"
          role="status"
          style={{ marginTop: 0, marginBottom: 14 }}
        >
          {feedback}
        </div>
      )}

      {error && !modalMode && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div
        className="agot-notice-box"
        style={{ marginTop: 0, marginBottom: 16 }}
      >
        참가 자격은 일부 자동 검사하며, 세부 경기 이력 · 러버 조건 · 핸디캡은
        운영자가 원본 대회 요강을 확인하여 적용해야 합니다.
      </div>

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>종목별 기준 {items.length}개</h2>
        </div>

        <div className="field" style={{ maxWidth: 320, marginBottom: 16 }}>
          <label htmlFor="criteria-category">경기 유형</label>
          <select
            id="criteria-category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "" | EventCriteriaCategory)
            }
          >
            <option value="">전체</option>
            {EVENT_CRITERIA_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <QueryState
          pending={criteriaQuery.isPending}
          error={criteriaQuery.error}
          retry={() => criteriaQuery.refetch()}
        >
          {items.length === 0 ? (
            <div className="agot-notice-box">
              등록된 종목 기준이 없습니다. 우측 상단의{" "}
              <strong>+ 종목 기준 등록</strong> 버튼으로 종목 기준을 등록하세요.
            </div>
          ) : (
            <div className="agot-table-wrap">
              <table className="agot-table">
                <thead>
                  <tr>
                    <th>유형</th>
                    <th>종목</th>
                    <th>지역</th>
                    <th>부수 / 합계</th>
                    <th>참가 기준 및 특이사항</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((item) => {
                    const isLocal = item.regionScope === "LOCAL";
                    const regionLabel = isLocal ? "관내" : "오픈";
                    return (
                      <tr key={item.criteriaId}>
                        <td>{item.categoryLabel}</td>
                        <td>
                          <strong>{item.name}</strong>
                        </td>
                        <td>
                          <span
                            className={`agot-pill ${isLocal ? "teal" : ""}`}
                          >
                            {regionLabel}
                          </span>
                        </td>
                        <td>{item.divisionRange}</td>
                        <td>{item.description}</td>
                        <td>
                          <div className="agot-row-actions">
                            <button
                              type="button"
                              className="agot-btn sm"
                              onClick={() => openEdit(item)}
                            >
                              수정
                            </button>
                            <button
                              type="button"
                              className="agot-btn sm danger-outline"
                              disabled={busy}
                              onClick={() => void handleDelete(item)}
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
            ariaLabel="종목 및 참가 기준 페이지 이동"
          />
        </QueryState>
      </section>

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>공통 기준</h2>
        </div>
        <ul
          style={{ margin: 0, paddingLeft: 20, lineHeight: 1.85, fontSize: 13 }}
        >
          {COMMON_CRITERIA_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>

      {modalMode && (
        <Modal
          titleId="agot-criteria-modal-title"
          wide
          onClose={() => setModalMode(null)}
        >
          <div className="agot-modal-header">
            <h2 id="agot-criteria-modal-title">
              {modalMode === "edit" ? "종목 기준 수정" : "종목 기준 등록"}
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
                <label htmlFor="c-category">경기 유형 *</label>
                <select
                  id="c-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as EventCriteriaCategory,
                    })
                  }
                >
                  {EVENT_CRITERIA_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="c-name">종목명 *</label>
                <input
                  id="c-name"
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="예: 남자 단체전(오픈)"
                />
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="c-region">지역 구분 *</label>
                <select
                  id="c-region"
                  value={form.regionScope}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      regionScope: e.target.value as EventCriteriaRegionScope,
                    })
                  }
                >
                  <option value="OPEN">오픈</option>
                  <option value="LOCAL">관내</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="c-gender">성별 구분</label>
                <select
                  id="c-gender"
                  value={form.gender}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      gender: e.target.value as EventCriteriaGender,
                    })
                  }
                >
                  {EVENT_CRITERIA_GENDER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="agot-select-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="c-division-range">부수 / 합계 *</label>
                <input
                  id="c-division-range"
                  type="text"
                  required
                  maxLength={100}
                  value={form.divisionRange}
                  onChange={(e) =>
                    setForm({ ...form, divisionRange: e.target.value })
                  }
                  placeholder="예: 1~6부 / 부수합 15 이하"
                />
              </div>

              <div className="field">
                <label htmlFor="c-display-order">표시 순서</label>
                <input
                  id="c-display-order"
                  type="number"
                  min={1}
                  value={form.displayOrder}
                  onChange={(e) =>
                    setForm({ ...form, displayOrder: e.target.value })
                  }
                  placeholder="미입력 시 자동 지정"
                />
              </div>
            </div>

            <div className="agot-select-grid3" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="c-handicap-min">최소 부수합</label>
                <input
                  id="c-handicap-min"
                  type="number"
                  value={form.handicapSumMin}
                  onChange={(e) =>
                    setForm({ ...form, handicapSumMin: e.target.value })
                  }
                  placeholder="선택"
                />
              </div>

              <div className="field">
                <label htmlFor="c-handicap-max">최대 부수합</label>
                <input
                  id="c-handicap-max"
                  type="number"
                  value={form.handicapSumMax}
                  onChange={(e) =>
                    setForm({ ...form, handicapSumMax: e.target.value })
                  }
                  placeholder="선택"
                />
              </div>

              <div className="field">
                <label htmlFor="c-max-handicap">최대 핸디캡</label>
                <input
                  id="c-max-handicap"
                  type="number"
                  min={0}
                  value={form.maxHandicap}
                  onChange={(e) =>
                    setForm({ ...form, maxHandicap: e.target.value })
                  }
                  placeholder="선택"
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="c-description">참가 기준 및 특이사항</label>
              <textarea
                id="c-description"
                rows={3}
                maxLength={500}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="참가 자격, 인원 구성, 핸디캡 기준 등을 입력하세요."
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

              <button
                type="submit"
                className="agot-btn primary"
                disabled={busy}
              >
                {busy ? "저장 중…" : "저장"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
