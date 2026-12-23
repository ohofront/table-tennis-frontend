"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useDebounce } from "@/hooks/useDebounce";
import { queryString } from "@/lib/api";
import { QueryState } from "@/components/common/QueryState";

interface UserAccountResponse {
    userId: string | number;
    userName?: string;
    realName?: string;
    clubName?: string;
    gender?: "M" | "F";
    openRanking?: number | null;
    regionRanking?: number | null;
    userType?: string;
    profileImage?: string | null;
}

interface UserAccountPageResponse {
    content?: UserAccountResponse[];
    totalElements?: number;
    totalPages?: number;
    number?: number;
    size?: number;
}

function normalizeUsers(data: UserAccountResponse[] | UserAccountPageResponse | undefined) {
    if (!data) {
        return {
            users: [],
            count: 0,
        };
    }

    if (Array.isArray(data)) {
        return {
            users: data,
            count: data.length,
        };
    }

    const users = Array.isArray(data.content) ? data.content : [];

    return {
        users,
        count: typeof data.totalElements === "number" ? data.totalElements : users.length,
    };
}

export function AgotUserAccounts() {
    const [searchInput, setSearchInput] = useState("");
    const debouncedKeyword = useDebounce(searchInput, 300);

    const usersPath = `/users${queryString({
        page: 1,
        size: 20,
        sort: "reg_date,desc",
        keyword: debouncedKeyword.trim() || undefined,
    })}`;

    const usersQuery = useApi<UserAccountResponse[] | UserAccountPageResponse>(usersPath);

    const { users, count } = useMemo(
        () => normalizeUsers(usersQuery.data),
        [usersQuery.data],
    );

    return (
        <div>
            <div className="agot-page-header">
                <div>
                    <h1>사용자 계정 관리</h1>
                    <p>로그인 계정, 권한, 계정 상태를 관리합니다.</p>
                </div>
                <div className="agot-header-actions">
                    <button type="button" className="agot-btn primary" disabled>
                        <Plus size={16} /> 사용자 등록
                    </button>
                </div>
            </div>

            <section className="agot-card">
                <div className="agot-card-header">
                    <h2>사용자 계정 목록 {count}명</h2>
                </div>

                <form
                    className="agot-search-row"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void usersQuery.refetch();
                    }}
                >
                    <div className="field">
                        <label htmlFor="user-account-search">사용자 계정 검색</label>
                        <input
                            id="user-account-search"
                            aria-label="사용자 계정 검색"
                            type="text"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="이름 또는 로그인 ID 검색"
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
                    pending={usersQuery.isPending}
                    error={usersQuery.error}
                    retry={() => usersQuery.refetch()}
                >
                    {users.length === 0 ? (
                        <div className="agot-notice-box">
                            등록된 사용자 계정이 없습니다.
                        </div>
                    ) : (
                        <div className="agot-table-wrap">
                            <table className="agot-table">
                                <thead>
                                <tr>
                                    <th>이름</th>
                                    <th>로그인 ID</th>
                                    <th>소속 클럽</th>
                                    <th>성별</th>
                                    <th>권한/유형</th>
                                    <th>오픈 랭킹</th>
                                    <th>지역 랭킹</th>
                                </tr>
                                </thead>
                                <tbody>
                                {users.map((user) => (
                                    <tr key={user.userId}>
                                        <td>
                                            <strong>{user.realName || "-"}</strong>
                                        </td>
                                        <td>{user.userName || "-"}</td>
                                        <td>{user.clubName || "-"}</td>
                                        <td>
                                            {user.gender === "F"
                                                ? "여"
                                                : user.gender === "M"
                                                    ? "남"
                                                    : "-"}
                                        </td>
                                        <td>{user.userType || "-"}</td>
                                        <td>{user.openRanking ?? "-"}</td>
                                        <td>{user.regionRanking ?? "-"}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </QueryState>
            </section>
        </div>
    );
}