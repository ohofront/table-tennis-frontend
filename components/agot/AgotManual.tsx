"use client";
import Link from "next/link";

const WORKFLOW_STEPS = [
  {
    step: "1단계",
    title: "대회 및 회원 등록",
    href: "/tournaments",
    linkLabel: "대회 관리 이동 →",
    items: [
      "대회 관리 메뉴에서 [+ 신규 대회] 버튼을 눌러 대회명, 대회일, 지역, 주최, 장소를 등록하고 운영할 대회를 [선택]합니다.",
      "회원 및 선수 관리 메뉴에서 참가 선수들의 이름, 성별, 관내부수(-3부~13부), 오픈부수(ACE~9부/희망부), 소속, 출생연도, 관내 자격을 확인·정비합니다.",
    ],
  },
  {
    step: "2단계",
    title: "운영 종목 추가 및 참가 · 출석 등록",
    href: "/entries",
    linkLabel: "종목별 참가 등록 이동 →",
    items: [
      "종목별 참가 등록 메뉴에서 [+ 종목 추가]를 눌러 25종 표준 종목 중 이번 대회에서 운영할 종목을 추가합니다.",
      "[+ 참가자 추가]로 해당 종목에 출전할 선수(또는 팀)를 배정하고 현장 도착 시 [출석] 체크박스를 확인합니다.",
      "종목별 세부 부수·부수합·관내 자격은 [종목 및 참가 기준] 메뉴에서 언제든 조회할 수 있습니다.",
    ],
  },
  {
    step: "3단계",
    title: "조 편성 및 대진표 생성",
    href: "/draws",
    linkLabel: "조 편성 및 대진표 이동 →",
    items: [
      "출석 확인된 참가팀을 기준으로 경기 방식(조별리그+토너먼트 / 풀리그 / 단일 토너먼트), 조 수, 본선 진출팀 수, 세트 방식(5전 3선승 등), 탁구대 수를 설정합니다.",
      "[대진표 다시 생성]을 실행하면 조 편성과 예선 경기 순서·탁구대가 배정됩니다. 참가자 변경이 필요하면 [대진 초기화] 후 다시 생성합니다.",
    ],
  },
  {
    step: "4단계",
    title: "경기 진행 및 결과 입력",
    href: "/match-records",
    linkLabel: "경기 진행 및 기록 이동 →",
    items: [
      "경기 목록에서 단계(예선/본선) 또는 조별 필터로 경기를 찾고 우측 [입력] 버튼을 클릭합니다.",
      "A/B 세트 승수와 세트별 점수(11점 선승, 10:10 이후 듀스 2점 차)를 입력해 저장하면 승자와 진행률이 즉시 반영됩니다.",
    ],
  },
  {
    step: "5단계",
    title: "순위 확인 및 입상자 관리",
    href: "/standings",
    linkLabel: "순위 및 입상자 관리 이동 →",
    items: [
      "조별 경기 결과에 따라 승수 → 동률자 간 승수 → 세트 득실률 → 점수 득실률 순으로 잠정 순위가 자동 계산됩니다.",
      "모든 예선 경기가 끝나면 관리자가 [조 순위 확정]을 실행하고 본선 결과에 따른 최종 입상자를 확인·인쇄 또는 CSV로 내보냅니다.",
    ],
  },
];

export function AgotManual() {
  return (
    <div>
      <div className="agot-page-header">
        <div>
          <h1>사용매뉴얼</h1>
          <p>
            AGOT 탁구대회 통합 운영 시스템의 단계별 운영 순서와 경기 규칙 안내입니다.
          </p>
        </div>
      </div>

      <section className="agot-card">
        <div className="agot-card-header">
          <h2>권한 및 로그인 안내</h2>
        </div>
        <div className="agot-notice-box" style={{ marginTop: 0 }}>
          대시보드, 대진표, 경기 진행 현황, 조별 순위 조회는 누구나 열람할 수 있으며,{" "}
          <strong>대회 생성/수정, 종목 및 참가자 관리, 대진표 생성, 경기 결과 입력, 순위 확정</strong>은
          상단 우측에서 <strong>관리자(ADMIN)</strong> 계정으로 로그인한 뒤 실행할 수 있습니다.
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
            <Link href={s.href} className="agot-btn sm">
              {s.linkLabel}
            </Link>
          </div>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.85, fontSize: 13 }}>
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
