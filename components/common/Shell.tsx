"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpenCheck,
  CalendarRange,
  Download,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Network,
  PlayCircle,
  Trophy,
  UserCog,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, json } from "@/lib/api";
import { clearStoredRefreshToken } from "@/lib/token";
import { useAuth } from "@/store/auth";

const navGroups = [
  {
    group: "운영 현황",
    breadcrumb: "대회 운영관리",
    items: [
      { href: "/", label: "대시보드", icon: LayoutDashboard },
      { href: "/tournaments", label: "대회 관리", icon: CalendarRange },
    ],
  },
  {
    group: "대회 준비",
    breadcrumb: "대회 운영관리",
    items: [
      { href: "/players", label: "선수 명부 관리", icon: Users },
      { href: "/entries", label: "종목별 참가 등록", icon: ListChecks },
      { href: "/draws", label: "조 편성 및 대진표", icon: Network },
      { href: "/criteria", label: "종목 및 참가 기준", icon: BookOpenCheck },
    ],
  },
  {
    group: "경기 진행",
    breadcrumb: "대회 운영관리",
    items: [
      { href: "/match-records", label: "경기 진행 및 기록", icon: PlayCircle },
      { href: "/standings", label: "순위 및 입상자 관리", icon: Trophy },
    ],
  },
  {
    group: "시스템",
    breadcrumb: "시스템",
    items: [
      {
        href: "/users",
        label: "사용자 계정 관리",
        icon: UserCog,
        adminOnly: true,
      },
      { href: "/backup", label: "데이터 백업 관리", icon: Download },
      { href: "/manual", label: "사용매뉴얼", icon: HelpCircle },
    ],
  },
] as const;

function resolveBreadcrumb(path: string): { group: string; label: string } {
  for (const navGroup of navGroups) {
    for (const item of navGroup.items) {
      if (item.href === "/" ? path === "/" : path.startsWith(item.href)) {
        return {
          group: navGroup.breadcrumb,
          label: item.label,
        };
      }
    }
  }

  if (path.startsWith("/login")) {
    return { group: "시스템", label: "로그인" };
  }

  if (path.startsWith("/signup")) {
    return { group: "시스템", label: "회원가입" };
  }

  if (path.startsWith("/mypage")) {
    return { group: "시스템", label: "마이페이지" };
  }

  if (path.startsWith("/matches")) {
    return { group: "대회 운영관리", label: "경기 상세 / 점수 기록" };
  }

  return { group: "대회 운영관리", label: "대회 운영" };
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const session = useAuth((state) => state.session);
  const queryClient = useQueryClient();

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isAdmin = session?.user?.role === "ADMIN";
  const currentBreadcrumb = resolveBreadcrumb(path);

  async function logout() {
    setBusy(true);
    setError("");

    try {
      await api("/auth/logout", json("POST")).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      clearStoredRefreshToken();
      useAuth.getState().setSession(null);
      queryClient.clear();
      setBusy(false);
    }
  }

  return (
      <div className="app-shell agot-shell">
        <aside className="sidebar agot-sidebar">
          <Link href="/" className="brand agot-brand">
          <span className="agot-logo-circle" aria-hidden="true">
            <span className="agot-paddle" />
          </span>
            <span>
            AGOT
            <small>PING PONG · 대회관리</small>
          </span>
          </Link>

          <nav aria-label="주 메뉴" className="agot-nav">
            {navGroups.map(({ group, items }) => {
              const visibleItems = items.filter(
                  (item) => !("adminOnly" in item) || !item.adminOnly || isAdmin,
              );

              if (visibleItems.length === 0) {
                return null;
              }

              return (
                  <div className="agot-nav-group" key={group}>
                    <div className="nav-label agot-nav-label">{group}</div>
                    {visibleItems.map(({ href, label, icon: Icon }) => {
                      const isActive =
                          href === "/" ? path === "/" : path.startsWith(href);

                      return (
                          <Link
                              key={href}
                              href={href}
                              className={
                                isActive
                                    ? "nav-item agot-nav-item active"
                                    : "nav-item agot-nav-item"
                              }
                          >
                            <Icon size={17} />
                            <span>{label}</span>
                          </Link>
                      );
                    })}
                  </div>
              );
            })}
          </nav>

          <div className="sidebar-bottom agot-sidebar-bottom">
            AGOT PING PONG
            <span>탁구대회 통합 운영 시스템</span>
          </div>
        </aside>

        <div className="main-shell agot-main-shell">
          <header className="topbar agot-topbar">
            <div className="agot-breadcrumb">
              <span>{currentBreadcrumb.group}</span>
              <span className="agot-bc-sep">/</span>
              <strong>{currentBreadcrumb.label}</strong>
            </div>

            <div className="account agot-topbar-right">
            <span className="agot-sync-status">
              <span className="agot-sync-dot" />
              클라우드 연동 완료
            </span>

              <Link href="/manual" className="agot-top-btn">
                사용매뉴얼
              </Link>

              {session ? (
                  <>
                    <Link href="/mypage" className="agot-user-chip">
                  <span className="agot-avatar-circle">
                    {(session.user.name || session.user.nickname || "운").slice(
                        0,
                        1,
                    )}
                  </span>
                      <span className="agot-user-name">
                    {session.user.nickname || session.user.name}
                  </span>
                      {session.user?.role === "ADMIN" && (
                          <span className="agot-pill teal">관리자</span>
                      )}
                    </Link>

                    <button
                        aria-label="로그아웃"
                        className="agot-icon-btn"
                        disabled={busy}
                        onClick={logout}
                        title="로그아웃"
                    >
                      <LogOut size={16} />
                    </button>
                  </>
              ) : (
                  <>
                    <Link href="/login" className="agot-top-btn">
                      로그인
                    </Link>
                    <Link
                        href="/signup"
                        className="agot-avatar-circle"
                        title="회원가입"
                    >
                      운
                    </Link>
                  </>
              )}
            </div>
          </header>

          {error && (
              <p role="alert" className="alert">
                {error}
              </p>
          )}

          <main id="main" className="main-content agot-main-content">
            {children}
          </main>
        </div>
      </div>
  );
}