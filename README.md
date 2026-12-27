# AGOT PING PONG · 탁구 대회 통합 운영 관리

Next.js 14 App Router와 TypeScript로 구현한 **탁구 대회 통합 운영 관리 프론트엔드**입니다.  
실제 배포된 백엔드 OpenAPI v3 서버(`ApiResponse<T>` 래퍼 구조)와 연동하여 대회 준비부터 선수·클럽 관리, 참가 등록, 조 편성·대진표, 경기 기록·채점, 순위·입상자, 데이터 백업까지 전체 대회 운영 흐름을 지원합니다.

---

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| Framework | Next.js 14.2.35 (App Router), React 18, TypeScript 5.9 |
| Data & State | TanStack React Query v5, Zustand v5, React Hook Form + Zod |
| UI & Chart | Tailwind CSS 3, Lucide React, Recharts |
| Excel / CSV | `read-excel-file`, `write-excel-file`, UTF-8 BOM CSV Blob 입출력 |
| Test & Lint | Vitest, Playwright, ESLint, Prettier |

---

## 실행 방법

```sh
pnpm install
cp .env.example .env.local
pnpm dev
```

브라우저에서 `http://localhost:3000`으로 접속합니다.

### 환경 변수 (`.env.local`)

```env
# 백엔드 API Origin (비워두면 same-origin rewrite 사용)
NEXT_PUBLIC_API_BASE_URL=https://table-tennis-api-production.up.railway.app

# 백엔드에서 발급하는 httpOnly refresh token 쿠키 이름
AUTH_REFRESH_COOKIE_NAME=refreshToken
```

### 주요 스크립트

```sh
pnpm dev        # 개발 서버 실행
pnpm build      # 프로덕션 빌드
pnpm typecheck  # TypeScript 타입 검사 (tsc --noEmit)
pnpm lint       # ESLint 검사 (next lint)
pnpm test       # Vitest 단위 테스트 실행
pnpm test:e2e   # Playwright E2E 테스트 실행
pnpm format     # Prettier 코드 포맷팅
```

> E2E 테스트 최초 실행 전 `pnpm exec playwright install chromium`이 필요할 수 있습니다. E2E 테스트는 Playwright 내에서 AGOT API 응답을 가로채 검증하므로 별도의 로컬 백엔드 없이 실행 가능합니다.

---

## 주요 기능

### 1. 공통 레이아웃 및 UX (`Shell`)
- **사이드바 내비게이션 & 브레드크럼**: `운영 현황` / `대회 준비` / `경기 진행` / `시스템` 그룹 구조와 현재 메뉴의 그룹명을 그대로 반영하는 상단 브레드크럼.
- **최근 방문 탭**: 현재 화면을 포함해 최근 방문한 화면 최대 5개를 탭으로 저장하고 빠른 이동·닫기 지원.
- **상단바 & 와이드 레이아웃**: 계정 영역 간소화(닉네임 기반 마이페이지 링크 및 로그아웃), 본문 최대 너비 제한 제거 및 PC/모바일 여백 최적화.
- **공통 전체 선택 체크박스**: 전체 선택·부분 선택(`indeterminate`) 상태와 접근성 라벨을 공통 컴포넌트로 통일해 선수 등록, 참가 등록, 팀 편성, 경기 일정 등에 일관 적용.

### 2. 운영 현황
- **대시보드 (`/`)**: 백엔드 `/summary` API 기반 대회 진행 현황·파이프라인 요약 표시, 통계 카드와 운영 현황 항목 클릭 시 관련 관리 화면으로 바로 이동.
- **대회 관리 (`/tournaments`)**: 대회 생성·수정·조회, 대회 확장 필드(연도·지역·주최·장소 등), 종목(개인단식·개인복식·혼합복식·단체전) 및 종목별 세트 방식 관리.

### 3. 대회 준비
- **선수 명부 관리 (`/players`)**: 현장 회원(`/members`) CRUD, **관내부수·오픈부수 분리 관리**, 엑셀 서식 다운로드 및 일괄 업로드 벌크 API 연동, 선수 CSV 내보내기.
- **클럽/동호회/단체 관리 (`/clubs`)**: 클럽 CRUD, 서버 페이징(`size=50`) 및 단체명 검색, CSV 내보내기(`GET /export`), 샘플 양식 다운로드(`GET /template`), CSV 일괄 업로드(`POST /upload?onDuplicate=UPSERT`) 및 행별 실패 사유 모달.
- **종목별 참가 등록 (`/entries`)**: 종목별 엔트리(`/entries`) 등록·관리, **단체전 개인 선등록 및 수동 팀 등록 분리**, 전체 선택·출석 일괄 변경 및 저장 실패 건수 안내.
- **조 편성 및 대진표 (`/draws`)**: 통합 대진 생성/조회(`/draw`), 단체전 `playAllSets` 설정 연동, **단체전 자동 팀 편성(2~12명 인원 선택)** 현황 표시 및 **수동 팀 편성**(종목별 편성 상태 유지, 양쪽 목록 높이 통일·독립 스크롤, 출석 변경 캐시 동기화).
- **종목 및 참가 기준 (`/criteria`)**: 25종 종목 기준(`/event-criteria`) 조회·등록·수정·삭제 및 단체전 유형 지원.

### 4. 경기 진행
- **경기 진행 및 기록 (`/match-records`, `/matches/[matchId]`)**:
  - 경기 결과 통합 입력(`/result`) 및 세트별 점수 기록.
  - 단체전 **7~9세트 채점** 및 세트 수 확장, **예선 무승부 처리** 지원.
  - 세트별 점수 및 세트 수 변경 시 **팀명별 양측 승수 자동 집계** 및 점수표 하단 집계 안내.
- **순위 및 입상자 관리 (`/standings`)**: 조별 순위(`/standings`) 및 입상자(`/awards`) 조회·관리.

### 5. 시스템 및 인증
- **사용자 계정 관리 (`/users`)**: ADMIN 권한 전용 계정 목록 조회 및 401/403 보안 정책 처리.
- **데이터 백업 관리 (`/backup`)**: 대회 데이터 백업 및 복원 API 연동.
- **사용매뉴얼 (`/manual`)**: 운영자·사용자 매뉴얼 안내.
- **인증 (`/login`, `/signup`, `/mypage`)**: 메모리 Access Token + httpOnly Refresh Cookie 자동 갱신, 회원가입 이메일 중복 사전 검증 및 `409` 에러 메시지 표시, `middleware.ts` 및 권한 기반 접근 제어.

---

## 프로젝트 구조

```text
├── app/
│   ├── (public)/          # 대시보드, 대회, 선수, 클럽, 참가등록, 대진표, 종목기준, 경기기록, 순위, 계정, 백업, 매뉴얼
│   ├── (admin)/           # 관리자 전용 생성/편집 라우트
│   ├── login/ · signup/ · mypage/ · matches/[matchId]/
├── components/
│   ├── agot/              # AGOT 대회 운영 핵심 화면 및 모달 (AgotDashboard, AgotMembers, AgotClubs, AgotEntries, AgotDraws, AgotMatches 등)
│   ├── common/            # Shell, Modal, DataTable, QueryState, SelectAllCheckbox 등 공통 컴포넌트
│   ├── match/ · ranking/ · screens/
├── hooks/                 # React Query 훅(useApi), useDebounce
├── lib/                   # API 클라이언트(api.ts), 도메인 모듈(clubs.ts, agotData.ts, memberExcel.ts, scoring.ts, auth.ts 등)
├── store/                 # Zustand 전역 스토어 (auth.ts, agot.ts)
├── styles/                # globals.css (AGOT 디자인 시스템)
├── tests/                 # Vitest 단위 테스트 (API, 인증, 채점, 엑셀, 자동/수동 팀 편성, 전체 선택, 최근 방문 탭 등)
└── docs/                  # 개발 명세서, 추가 API 명세서, 사용자 운영 매뉴얼, 테스트 체크리스트
```

---

## API 연동 및 참고 문서

- **API 클라이언트 ([lib/api.ts](lib/api.ts))**: `ApiResponse<T>` 언래핑(`api`), `meta` 포함 응답 처리(`apiEnvelope`), 파일 다운로드(`apiBlob`), `FormData` 업로드, `401` 토큰 자동 재발급을 공통 처리합니다.
- **문서 목록 (`docs/`)**:
  - [프론트엔드 개발명세서](docs/02_프론트엔드_개발명세서.md)
  - [프론트엔드 확장기능 개발명세서](docs/04_프론트엔드_확장기능_개발명세서.md)
  - [프론트엔드 보완기능 개발명세서](docs/06_프론트엔드_보완기능_개발명세서.md)
  - [추가 API 요청 명세서](docs/추가_API_요청_명세서.md)
  - [사용자 운영 매뉴얼](docs/사용자_운영_메뉴얼.md)
  - [테스트 체크리스트](docs/테스트_체크리스트.md)

---

## 보안 참고 사항

현재 프로젝트는 `Next.js 14.2.35`를 사용하고 있습니다. 운영 배포 전 [Next.js 보안 공지](https://vercel.com/changelog/next-js-may-2026-security-release)에 따라 지원되는 최신 패치 버전(15.x / 16.x 이상)으로 업그레이드하는 것을 권장합니다.
