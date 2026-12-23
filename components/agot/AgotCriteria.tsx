"use client";
import { useState } from "react";
import { useList } from "@/hooks/useApi";
import { queryString } from "@/lib/api";
import {
  COMMON_CRITERIA_RULES,
  type EventCriteriaResponse,
} from "@/lib/agotData";
import { QueryState } from "@/components/common/QueryState";

export function AgotCriteria() {
  const [categoryFilter, setCategoryFilter] = useState<
    "" | "SINGLES" | "DOUBLES" | "MIXED_DOUBLES"
  >("");

  const criteriaPath = `/event-criteria${queryString({
    category: categoryFilter || undefined,
  })}`;
  const criteriaQuery = useList<EventCriteriaResponse>(criteriaPath);
  const items = criteriaQuery.data ?? [];

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>종목 및 참가 기준</h1>
          <p>첨부하신 대회 종목표를 운영 기준으로 정리했습니다.</p>
        </div>
      </div>

      <div className="agot-notice-box" style={{ marginTop: 0, marginBottom: 16 }}>
        참가 자격은 일부 자동 검사하며, 세부 경기 이력 · 러버 조건 · 핸디캡은 운영자가
        원본 대회 요강을 확인하여 적용해야 합니다.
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
              setCategoryFilter(
                e.target.value as "" | "SINGLES" | "DOUBLES" | "MIXED_DOUBLES",
              )
            }
          >
            <option value="">전체</option>
            <option value="SINGLES">개인단식</option>
            <option value="DOUBLES">개인복식</option>
            <option value="MIXED_DOUBLES">혼합복식</option>
          </select>
        </div>

        <QueryState
          pending={criteriaQuery.isPending}
          error={criteriaQuery.error}
          empty={!items.length}
          retry={() => criteriaQuery.refetch()}
        >
          <div className="agot-table-wrap">
            <table className="agot-table">
              <thead>
                <tr>
                  <th>유형</th>
                  <th>종목</th>
                  <th>지역</th>
                  <th>부수 / 합계</th>
                  <th>참가 기준 및 특이사항</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isLocal = item.regionScope === "LOCAL";
                  const regionLabel = isLocal ? "관내" : "오픈";
                  return (
                    <tr key={item.criteriaId}>
                      <td>{item.categoryLabel}</td>
                      <td>
                        <strong>{item.name}</strong>
                      </td>
                      <td>
                        <span className={`agot-pill ${isLocal ? "teal" : ""}`}>
                          {regionLabel}
                        </span>
                      </td>
                      <td>{item.divisionRange}</td>
                      <td>{item.description}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </QueryState>
      </section>

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>공통 기준</h2>
        </div>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.85, fontSize: 13 }}>
          {COMMON_CRITERIA_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
