"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { QueryState } from "@/components/common/QueryState";
import { AgotPagination } from "@/components/common/AgotPagination";
import { useApi } from "@/hooks/useApi";
import { ApiError, queryString } from "@/lib/api";
import { useDebounce } from "@/hooks/useDebounce";
import { useClientPagination } from "@/hooks/usePagination";
import { useAuth } from "@/store/auth";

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

interface ApiPageMeta {
    page?: number;
    size?: number;
    total?: number;
}

interface ApiResponsePage {
    success?: boolean;
    data?: UserAccountResponse[];
    meta?: ApiPageMeta;
}

function normalizeUsers(
    data:
        | UserAccountResponse[]
        | UserAccountPageResponse
        | ApiResponsePage
        | undefined,
) {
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

    if ("data" in data && Array.isArray(data.data)) {
        return {
            users: data.data,
            count:
                typeof data.meta?.total === "number"
                    ? data.meta.total
                    : data.data.length,
        };
    }

    if ("content" in data && Array.isArray(data.content)) {
        return {
            users: data.content,
            count:
                typeof data.totalElements === "number"
                    ? data.totalElements
                    : data.content.length,
        };
    }

    return {
        users: [],
        count: 0,
    };
}

function getApiStatus(error: unknown): number | undefined {
    return error instanceof ApiError ? error.status : undefined;
}

export function AgotUserAccounts() {
    const session = useAuth((state) => state.session);
    const isAdmin = session?.user?.role === "ADMIN";

    const [searchInput, setSearchInput] = useState("");
    const debouncedKeyword = useDebounce(searchInput, 300);

    const usersPath = `/users${queryString({
        page: 1,
        size: 100,
        sort: "reg_date,desc",
        keyword: debouncedKeyword.trim() || undefined,
    })}`;

    const usersQuery = useApi<
        UserAccountResponse[] | UserAccountPageResponse | ApiResponsePage
    >(
        usersPath,
        Boolean(isAdmin),
    );

    const { users, count } = useMemo(
        () => normalizeUsers(usersQuery.data),
        [usersQuery.data],
    );

    const pagination = useClientPagination(users, {
        resetKey: debouncedKeyword.trim(),
    });

    const errorStatus = getApiStatus(usersQuery.error);

    if (!session) {
        return (
            <div>
                <div className="agot-page-header">
                    <div>
                        <h1>사용자 계정 관리</h1>
                        <p>로그인 계정, 권한, 계정 상태를 관리합니다.</p>
                    </div>
                </div>

                <section className="agot-card">
                    <div className="agot-notice-box" role="alert">
                        로그인이 필요합니다.
                        <br />
                        사용자 계정 관리는 ADMIN 권한으로 로그인한 사용자만 접근할 수
                        있습니다.
                    </div>

                    <div style={{ marginTop: 14 }}>
                        <Link href="/login" className="agot-btn primary">
                            로그인으로 이동
                        </Link>
                    </div>
                </section>
            </div>
        );
    }

    if (!isAdmin) {
        return (
            <div>
                <div className="agot-page-header">
                    <div>
                        <h1>사용자 계정 관리</h1>
                        <p>로그인 계정, 권한, 계정 상태를 관리합니다.</p>
                    </div>
                </div>

                <section className="agot-card">
                    <div className="agot-notice-box" role="alert">
                        사용자 계정 관리 권한이 없습니다.
                    </div>
                </section>
            </div>
        );
    }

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

                {errorStatus === 401 ? (
                    <div className="agot-notice-box" role="alert">
                        로그인이 만료되었거나 인증 정보가 없습니다.
                        <br />
                        다시 로그인해 주세요.
                        <div style={{ marginTop: 14 }}>
                            <Link href="/login" className="agot-btn primary">
                                로그인으로 이동
                            </Link>
                        </div>
                    </div>
                ) : errorStatus === 403 ? (
                    <div className="agot-notice-box" role="alert">
                        사용자 계정 관리 권한이 없습니다.
                    </div>
                ) : (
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
                                    {pagination.pageItems.map((user) => (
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
                        <AgotPagination
                            page={pagination.page}
                            pageSize={pagination.pageSize}
                            totalItems={pagination.totalItems}
                            totalPages={pagination.totalPages}
                            onPageChange={pagination.setPage}
                            onPageSizeChange={pagination.setPageSize}
                            ariaLabel="사용자 계정 목록 페이지 이동"
                        />
                    </QueryState>
                )}
            </section>
        </div>
    );
}