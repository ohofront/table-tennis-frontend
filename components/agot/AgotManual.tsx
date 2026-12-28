"use client";
import Link from "next/link";
import { useAuth } from "@/store/auth";

interface ManualStep {
  step: string;
  title: string;
  links: { href: string; label: string }[];
  items: string[];
}

const WORKFLOW_STEPS: ManualStep[] = [
  {
    step: "1단계",
    title: "대회 · 선수 · 클럽 기초 정보 등록",
    links: [
      { href: "/tournaments", label: "대회 관리 →" },
      { href: "/players", label: "선수 명부 관리 →" },
      { href: "/clubs", label: "클럽 관리 →" },
    ],
    items: [
      "대회 관리에서 [+ 신규 대회]를 눌러 대회명, 대회일, 지역, 주최, 장소, 비고를 등록하고 운영할 대회를 [선택]합니다.",
      "선수 명부 관리에서 [+ 선수 등록]으로 개별 등록하거나, [엑셀 서식 다운로드] 후 .xlsx/.csv 파일을 [일괄 업로드](중복 시 건너뛰기/덮어쓰기 선택)할 수 있습니다.",
      "선수 정보의 성별, 관내부수(-3부~13부), 오픈부수(ACE~9부/희망부), 소속 클럽, 출생연도, 관내/희망부 자격을 정비하고 필요 시 [선수 CSV 내보내기]로 내려받습니다.",
      "클럽/동호회/단체 관리에서 클럽 정보를 [+ 신규 등록]하거나 CSV 양식 [다운로드] → [업로드](일괄 신규/갱신), [CSV 내보내기]로 관리합니다.",
    ],
  },
  {
    step: "2단계",
    title: "종목 기준 확인 및 참가 · 출석 등록",
    links: [
      { href: "/criteria", label: "종목 및 참가 기준 →" },
      { href: "/entries", label: "종목별 참가 등록 →" },
    ],
    items: [
      "종목 및 참가 기준에서 경기 유형별 기준(관내/오픈, 부수 범위, 부수합·핸디캡 등)을 조회하고, 관리자는 [+ 종목 기준 등록]·수정·삭제로 운영 기준을 직접 관리할 수 있습니다.",
      "종목별 참가 등록에서 [+ 종목 추가]로 이번 대회에서 운영할 종목을 추가한 뒤, [+ 참가자 추가]로 단식(개인)·복식(2인 페어)·단체전(개인 선등록 또는 수동 팀)을 등록합니다.",
      "등록된 참가자의 자격 확인 배지(확인/확인 필요)를 검토하고, 현장 도착 시 개별 체크 또는 상단 전체 선택으로 [출석]을 확인합니다.",
    ],
  },
  {
    step: "3단계",
    title: "팀 편성 · 조 편성 및 대진표 생성",
    links: [{ href: "/draws", label: "조 편성 및 대진표 →" }],
    items: [
      "출석 확인된 참가자(팀)를 기준으로 경기 방식(조별리그+토너먼트 / 풀리그 / 단일 토너먼트), 조 수, 본선 진출팀 수, 세트 방식(3전 2선승·5전 3선승·7전 4선승·7/8/9세트 단체), 탁구대 수를 설정합니다.",
      "단체전 개인 선등록 모드에서는 [자동 팀 편성](부수·클럽 고려, 팀당 인원수 선택, 최소 4명) 또는 [수동 팀 편성](미배정 선수 검색·체크 배정·팀 이동, 최소 2팀·팀당 2명 이상)으로 팀을 구성할 수 있습니다.",
      "[대진표 생성](재생성 시 [대진표 다시 생성], 수동 편성 시 [수동 팀 편성으로 대진표 생성])을 실행하면 조 편성과 경기 순서·탁구대가 배정됩니다. 참가자 변경이 필요하면 [대진 초기화] 후 다시 생성하며, 우측 상단 [인쇄]로 출력할 수 있습니다.",
    ],
  },
  {
    step: "4단계",
    title: "경기 진행 및 결과 입력",
    links: [{ href: "/match-records", label: "경기 진행 및 기록 →" }],
    items: [
      "경기 상태/단계 필터(전체·대기·완료·예선 조별리그·본선 토너먼트)와 조 필터로 경기를 찾고 우측 [입력](완료 경기는 [수정]) 버튼을 클릭합니다.",
      "결과 입력 모달에서 세트 방식을 확인·변경할 수 있으며, 세트별 점수(11점 선승, 10:10 이후 듀스 2점 차)를 입력하면 A/B 세트 승수가 자동 집계됩니다. 필요 시 세트 승수만 직접 입력해 저장할 수도 있습니다.",
      "단체전 짝수 세트(8세트 단체)는 예선에서 무승부 입력이 가능하지만 본선 토너먼트에서는 무승부를 입력할 수 없습니다. 경기 목록은 [CSV 내보내기]와 [인쇄]를 지원합니다.",
    ],
  },
  {
    step: "5단계",
    title: "조별 순위 확정 및 입상자 관리",
    links: [{ href: "/standings", label: "순위 및 입상자 관리 →" }],
    items: [
      "조별리그 순위는 승수 → 동률자 간 승수 → 동률자 간 세트 득실률 → (세트별 점수가 모두 입력된 경우) 동률자 간 점수 득실률 순으로 자동 계산됩니다.",
      "예선 경기가 끝나면 관리자가 각 조에서 [조 순위 확정]을 실행하며, 재검토가 필요할 때 [확정 해제]할 수 있습니다.",
      "하단 종목 입상자 관리에서 [입상자 지정 / 확정]을 눌러 우승(1위)·준우승(2위)·공동 3위를 확정하고, 상단 [순위 CSV] 또는 [인쇄] 버튼으로 결과를 내보냅니다.",
    ],
  },
];

const SYSTEM_GUIDES: {
  title: string;
  href: string;
  linkLabel: string;
  adminOnly?: boolean;
  items: string[];
}[] = [
  {
    title: "데이터 백업 관리 및 변경 이력",
    href: "/backup",
    linkLabel: "데이터 백업 관리 →",
    items: [
      "선택한 대회의 기본정보, 회원, 종목, 엔트리, 대진, 경기 결과, 입상자 전체를 단일 JSON(agot-1.0) 파일로 다운로드할 수 있습니다.",
      "백업 JSON 파일을 불러와 미리보기를 확인한 뒤 새 대회로 복사 복원(copy) 또는 동일 대회 덮어쓰기(overwrite)로 복원합니다.",
      "화면 하단에서 해당 대회의 운영 변경 이력(일시, 작업자, 작업 내용, 대상, 사유)을 조회할 수 있습니다.",
    ],
  },
  {
    title: "사용자 계정 관리 (관리자 전용)",
    href: "/users",
    linkLabel: "사용자 계정 관리 →",
    adminOnly: true,
    items: [
      "관리자(ADMIN)로 로그인하면 좌측 시스템 메뉴에 [사용자 계정 관리]가 표시됩니다.",
      "이름 또는 로그인 ID로 등록된 사용자 계정을 검색하고 계정 목록을 조회할 수 있습니다.",
    ],
  },
];

export function AgotManual() {
  const isAdmin = useAuth((s) => s.session?.user.role === "ADMIN");

  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>사용매뉴얼</h1>
          <p>
            AGOT 탁구대회 통합 운영 시스템의 단계별 운영 순서와 메뉴별 기능 안내입니다.
          </p>
        </div>
      </div>

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>권한 및 화면 이용 안내</h2>
        </div>
        <div className="agot-notice-box" style={{ marginTop: 0 }}>
          대시보드, 대회·선수·클럽·종목 기준, 참가자, 대진표, 경기 진행 현황, 순위 및 입상자 조회는
          누구나 열람할 수 있습니다.{" "}
          <strong>
            대회·선수·클럽·종목 기준 등록/수정/삭제, 일괄 업로드, 참가자·출석 관리, 팀 편성 및
            대진표 생성/초기화, 경기 결과 입력, 순위·입상자 확정, 백업/복원, 사용자 계정 관리
          </strong>
          는 상단 우측에서 <strong>관리자(ADMIN)</strong> 계정으로 로그인한 뒤 실행할 수 있습니다.
          상단 헤더의 <strong>최근 방문 화면 탭</strong>을 이용하면 작업 중인 화면 사이를 빠르게
          오갈 수 있습니다.
        </div>
      </section>

      {WORKFLOW_STEPS.map((s) => (
        <section className="agot-card" key={s.step}>
          <div className="agot-card-header">
            <h2>
              <span className="agot-pill teal" style={{ marginRight: 8 }}>
                {s.step}
              </span>
              {s.title}
            </h2>
            <div className="agot-row-actions">
              {s.links.map((link) => (
                <Link key={link.href} href={link.href} className="agot-btn sm">
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.85, fontSize: 13 }}>
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}

      {SYSTEM_GUIDES.map((g) => (
        <section className="agot-card" key={g.title}>
          <div className="agot-card-header">
            <h2>
              <span className="agot-pill blue" style={{ marginRight: 8 }}>
                시스템
              </span>
              {g.title}
            </h2>
            {(!g.adminOnly || isAdmin) && (
              <Link href={g.href} className="agot-btn sm">
                {g.linkLabel}
              </Link>
            )}
          </div>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.85, fontSize: 13 }}>
            {g.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
