"use client";

import { Modal } from "@/components/common/Modal";
import type { ClubUploadResponse } from "@/lib/clubs";

export function ClubUploadResultModal({
  fileName,
  result,
  onClose,
}: {
  fileName: string;
  result: ClubUploadResponse;
  onClose: () => void;
}) {
  const errors = result.errors ?? [];

  return (
    <Modal titleId="agot-club-upload-result-title" wide onClose={onClose}>
      <div className="agot-modal-header">
        <h2 id="agot-club-upload-result-title">CSV 일괄 업로드 결과</h2>
        <button
          type="button"
          className="agot-modal-close"
          aria-label="닫기"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div
        className="agot-pill-row"
        style={{ marginTop: 0, marginBottom: 14, flexWrap: "wrap" }}
      >
        {fileName && <span className="agot-pill">{fileName}</span>}
        <span className="agot-pill blue">
          전체 {result.totalCount.toLocaleString()}건
        </span>
        <span className="agot-pill teal">
          성공 {result.successCount.toLocaleString()}건
        </span>
        <span className="agot-pill teal">
          신규 {result.createdCount.toLocaleString()}건
        </span>
        <span className="agot-pill blue">
          갱신 {result.updatedCount.toLocaleString()}건
        </span>
        {result.skippedCount > 0 && (
          <span className="agot-pill amber">
            건너뜀 {result.skippedCount.toLocaleString()}건
          </span>
        )}
        <span className={result.failedCount > 0 ? "agot-pill red" : "agot-pill"}>
          실패 {result.failedCount.toLocaleString()}건
        </span>
      </div>

      {errors.length === 0 ? (
        <div
          className="agot-notice-box"
          style={{ marginTop: 0, marginBottom: 14 }}
        >
          오류 없이 모든 행이 정상 처리되었습니다.
        </div>
      ) : (
        <>
          <p
            className="muted"
            style={{ margin: "0 0 8px", fontSize: 13 }}
          >
            실패 행 상세 ({errors.length.toLocaleString()}건)
          </p>
          <div
            className="agot-table-wrap"
            style={{
              maxHeight: 320,
              overflowY: "auto",
              border: "1px solid #e2e8f0",
              borderRadius: 8,
              marginBottom: 14,
            }}
          >
            <table className="agot-table">
              <thead>
                <tr>
                  <th>행 번호</th>
                  <th>클럽/동호회/단체명</th>
                  <th>실패 사유</th>
                </tr>
              </thead>
              <tbody>
                {errors.map((err, idx) => (
                  <tr key={`${err.rowNumber}-${idx}`}>
                    <td>{err.rowNumber}</td>
                    <td>{err.clubName || "-"}</td>
                    <td>{err.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="agot-modal-footer">
        <button type="button" className="agot-btn primary" onClick={onClose}>
          확인
        </button>
      </div>
    </Modal>
  );
}
