"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/common/Modal";
import {
  createClub,
  formatClubApiError,
  updateClub,
  type ClubRequest,
  type ClubResponse,
} from "@/lib/clubs";

interface ClubFormState {
  name: string;
  region: string;
  representativeName: string;
  contact: string;
  memberCount: string;
  establishedDate: string;
}

function createInitialForm(club: ClubResponse | null): ClubFormState {
  if (!club) {
    return {
      name: "",
      region: "",
      representativeName: "",
      contact: "",
      memberCount: "",
      establishedDate: "",
    };
  }

  return {
    name: club.name ?? "",
    region: club.region ?? "",
    representativeName: club.representativeName ?? "",
    contact: club.contact ?? "",
    memberCount:
      typeof club.memberCount === "number" ? String(club.memberCount) : "0",
    establishedDate: club.establishedDate ?? "",
  };
}

export function ClubFormModal({
  mode,
  club,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  club: ClubResponse | null;
  onClose: () => void;
  onSaved: (saved: ClubResponse, mode: "create" | "edit") => void;
}) {
  const [form, setForm] = useState<ClubFormState>(() =>
    createInitialForm(mode === "edit" ? club : null),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setForm(createInitialForm(mode === "edit" ? club : null));
    setError("");
  }, [mode, club]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError("클럽/동호회/단체명은 필수 입력 항목입니다.");
      return;
    }
    if (trimmedName.length > 100) {
      setError("클럽/동호회/단체명은 최대 100자까지 입력할 수 있습니다.");
      return;
    }

    const rawMemberCount = form.memberCount.trim();
    let parsedMemberCount = 0;
    if (rawMemberCount !== "") {
      parsedMemberCount = Number(rawMemberCount);
      if (!Number.isInteger(parsedMemberCount) || parsedMemberCount < 0) {
        setError("인원은 0 이상의 정수로 입력해주세요.");
        return;
      }
    }

    const payload: ClubRequest = {
      name: trimmedName,
      region: form.region.trim() || null,
      representativeName: form.representativeName.trim() || null,
      contact: form.contact.trim() || null,
      memberCount: parsedMemberCount,
      establishedDate: form.establishedDate.trim() || null,
    };

    setBusy(true);
    setError("");

    try {
      const saved =
        mode === "edit" && club
          ? await updateClub(club.clubId, payload)
          : await createClub(payload);
      onSaved(saved, mode);
    } catch (err) {
      setError(
        formatClubApiError(err, "클럽/동호회/단체 정보 저장에 실패했습니다."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      titleId="agot-club-modal-title"
      wide
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="agot-modal-header">
        <h2 id="agot-club-modal-title">
          {mode === "edit"
            ? "클럽/동호회/단체 수정"
            : "클럽/동호회/단체 신규 등록"}
        </h2>
        <button
          type="button"
          className="agot-modal-close"
          aria-label="닫기"
          disabled={busy}
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="agot-select-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label htmlFor="club-name">클럽/동호회/단체명 *</label>
            <input
              id="club-name"
              type="text"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="예: AGOT 탁구클럽"
            />
          </div>

          <div className="field">
            <label htmlFor="club-region">지역</label>
            <input
              id="club-region"
              type="text"
              maxLength={100}
              value={form.region}
              onChange={(e) => setForm({ ...form, region: e.target.value })}
              placeholder="예: 서울 강남구"
            />
          </div>
        </div>

        <div className="agot-select-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label htmlFor="club-representative">회장/대표</label>
            <input
              id="club-representative"
              type="text"
              maxLength={50}
              value={form.representativeName}
              onChange={(e) =>
                setForm({ ...form, representativeName: e.target.value })
              }
              placeholder="예: 홍길동"
            />
          </div>

          <div className="field">
            <label htmlFor="club-contact">연락처</label>
            <input
              id="club-contact"
              type="text"
              maxLength={50}
              value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })}
              placeholder="예: 010-1234-5678"
            />
          </div>
        </div>

        <div className="agot-select-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label htmlFor="club-member-count">인원</label>
            <input
              id="club-member-count"
              type="number"
              min={0}
              step={1}
              value={form.memberCount}
              onChange={(e) =>
                setForm({ ...form, memberCount: e.target.value })
              }
              placeholder="0"
            />
          </div>

          <div className="field">
            <label htmlFor="club-established-date">설립일자</label>
            <input
              id="club-established-date"
              type="date"
              value={form.establishedDate}
              onChange={(e) =>
                setForm({ ...form, establishedDate: e.target.value })
              }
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
            disabled={busy}
            onClick={onClose}
          >
            취소
          </button>

          <button type="submit" className="agot-btn primary" disabled={busy}>
            {busy ? "저장 중…" : "저장"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
