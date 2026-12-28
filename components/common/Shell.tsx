"use client";

import { recentPages } from "@/lib/recentPages";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpenCheck,
  Building2,
  CalendarRange,
  Download,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Network,
  PlayCircle,
  Trophy,
  UserCog,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, json } from "@/lib/api";
import { clearStoredRefreshToken } from "@/lib/token";
import { useAuth } from "@/store/auth";

const navGroups = [
  {
    group: "운영 현황",
    items: [
      { href: "/", label: "대시보드", icon: LayoutDashboard },
      { href: "/tournaments", label: "대회 관리", icon: CalendarRange },
    ],
  },
  {
    group: "대회 준비",
    items: [
      { href: "/players", label: "선수 명부 관리", icon: Users },
      { href: "/clubs", label: "클럽/동호회/단체 관리", icon: Building2 },
      { href: "/entries", label: "종목별 참가 등록", icon: ListChecks },
      { href: "/draws", label: "조 편성 및 대진표", icon: Network },
      { href: "/criteria", label: "종목 및 참가 기준", icon: BookOpenCheck },
    ],
  },
  {
    group: "경기 진행",
    items: [
      { href: "/match-records", label: "경기 진행 및 기록", icon: PlayCircle },
      { href: "/standings", label: "순위 및 입상자 관리", icon: Trophy },
    ],
  },
  {
    group: "시스템",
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
          group: navGroup.group,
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

  const labels: Record<string, string> = {
    teams: "팀 관리", notices: "공지사항", boards: "게시판",
    competitions: "조 관리", rankings: "랭킹",
  };
  return { group: "대회 운영관리", label: labels[path.split("/")[1]] ?? "대회 운영" };
}

function RecentTabs({ path, storageKey, isAdmin }: {
  path: string;
  storageKey: string;
  isAdmin: boolean;
}) {
  const [pages, setPages] = useState<string[]>([]);

  useEffect(() => {
    let saved: unknown = [];
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    } catch {
      // Use in-memory navigation when storage is unavailable.
    }
    setPages((prev) => recentPages(path, prev.length ? prev : saved, isAdmin));
  }, [path, storageKey, isAdmin]);

  useEffect(() => {
    if (pages[0] !== path) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(pages));
    } catch {
      // Storage may be disabled.
    }
  }, [pages, path, storageKey]);

  return (
    <nav className="agot-recent" aria-label="최근 방문 화면">
      {recentPages(path, pages, isAdmin).map((href) => {
        const active = href === path;
        const { label } = resolveBreadcrumb(href);
        const title = href.split("/").length > 2 ? label + " · " + href.split("/").pop() : label;
        return (
          <div className="agot-recent-tab" key={href}>
            <Link href={href} aria-current={active ? "page" : undefined} title={title}>
              {title}
            </Link>
            {!active && (
              <button type="button" aria-label={title + " 탭 닫기"}
                onClick={() => setPages((prev) => prev.filter((p) => p !== href))}>
                <X size={14} />
              </button>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const session = useAuth((state) => state.session);
  const queryClient = useQueryClient();

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = session?.user?.role === "ADMIN";
  const currentBreadcrumb = resolveBreadcrumb(path);
  const recentKey = "agot_recent_v1:" + (session?.user.userId ?? "guest");

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [path]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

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
        {mobileMenuOpen && (
          <div
            className="agot-mobile-backdrop"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        <aside
          className={
            mobileMenuOpen
              ? "sidebar agot-sidebar is-menu-open"
              : "sidebar agot-sidebar"
          }
        >
          <div className="agot-sidebar-header">
            <Link
              href="/"
              className="brand agot-brand"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span className="agot-logo-circle" aria-hidden="true">
                <span className="agot-paddle" />
              </span>
              <span>
                AGOT
                <small>PING PONG · 대회관리</small>
              </span>
            </Link>

            <button
              type="button"
              className="agot-menu-toggle"
              aria-label={mobileMenuOpen ? "메뉴 닫기" : "메뉴 열기"}
              aria-expanded={mobileMenuOpen}
              aria-controls="agot-mobile-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>

          <nav id="agot-mobile-nav" aria-label="주 메뉴" className="agot-nav">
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
                              onClick={() => setMobileMenuOpen(false)}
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
              {(path === "/login" || path === "/signup") && <strong>{currentBreadcrumb.label}</strong>}
            </div>

            {path !== "/login" && path !== "/signup" && (
              <RecentTabs key={recentKey} storageKey={recentKey} path={path} isAdmin={isAdmin} />
            )}
            <div className="account agot-topbar-right">

              <Link href="/manual" className="agot-top-btn">
                사용매뉴얼
              </Link>

              {session ? (
                  <>
                    <Link href="/mypage" className="agot-user-chip">
                      <span className="agot-user-name">
                        {session.user.nickname || session.user.name}
                      </span>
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
                    <Link href="/signup" className="agot-top-btn">
                      회원가입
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