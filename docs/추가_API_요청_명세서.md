# 탁구대회 운영 화면(AGOT형) 추가 백엔드 API 요청 명세서

> 작성일: 2026-12-23  
> 대상: `table-tennis-api` 백엔드 (`https://table-tennis-api-production.up.railway.app`)  
> 기준 스펙: `/v3/api-docs` (2026-12-22 조회본)  
> 목적: 첨부된 "AGOT 탁구대회 통합 운영 시스템" 화면을 프론트엔드에 적용하기 위해, **현재 API로 가능한 부분과 새로 만들어야 할 API**를 정리합니다.

---

## 0. 요약

| 메뉴 | 현재 API로 가능 | 추가/변경 필요 |
|---|---|---|
| 대시보드 | 일부 (대회 목록·경기 수) | **대회 요약 API** (종목별 운영 현황, 진행 단계 집계) |
| 대회 관리 | 대부분 (`/tournaments` CRUD) | 대회 필드 `region`, `hostName` 추가 |
| 회원 및 선수 관리 | 조회·수정만 가능 | **계정 없는 선수 등록**, **선수 삭제**, 부수·관내·희망부·출생연도 필드 |
| 종목 및 참가 기준 | 없음 | **종목 기준(25종) 마스터 API** + 공통 기준 |
| 종목별 참가 등록 | 종목 생성만 가능 (참가자는 대회 단위) | **종목 단위 참가(엔트리) API**, 복식 2인 엔트리, 자격 확인, **출석** |
| 조 편성 및 대진표 | 조 자동배정·대진 생성이 분리됨 | **대진 생성/조회/초기화 통합 API** (출석 엔트리 기준, 세트 방식·탁구대 수) |
| 경기 진행 및 기록 | 경기 목록·세트 입력 가능 | 목록 필터(단계/조/상태), 경기번호, **세트 승수만으로 결과 입력**, 요약 집계 |
| 순위 및 입상자 관리 | 조 순위 조회 (응답 스키마 미정의) | **순위 응답 스키마 정의**, 종목 전체 순위, 동률 수동 확정, **입상자 API** |
| 데이터 백업 관리 | 없음 | **대회 백업 내보내기/복원 API** |
| 사용매뉴얼 | 프론트 정적 화면 | 없음 |

---

## 1. 공통 규칙

- Base path: `/api/v1`
- 응답 래퍼 (기존과 동일)
  ```json
  { "success": true, "data": { }, "meta": { "page": 0, "size": 20, "totalElements": 0, "totalPages": 0 } }
  { "success": false, "error": { "code": "CONFLICT", "message": "이미 등록된 참가자입니다.", "fieldErrors": { "memberId": "..." } } }
  ```
- 권한: 조회 `GET`은 공개(또는 로그인), 등록/수정/삭제/결과입력은 **`ADMIN`** 만 허용.
- 에러 코드: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`(중복·상태 충돌), `422 INVALID_STATE`(대진 생성 후 참가자 변경 등).
- 목록 정렬은 기존 형식 `sort=필드,방향` (예: `sort=name,asc`) 유지.

### 공통 코드값

| 코드 | 값 |
|---|---|
| `EventType` 경기 유형 | `SINGLES`(개인단식), `DOUBLES`(개인복식), `MIXED_DOUBLES`(혼합복식) |
| `RegionScope` 지역 | `OPEN`(오픈), `LOCAL`(관내) |
| `Division` 부수 | `ACE`, `1`~`9`, `HOPE`(희망부) — ACE는 핸디 계산 시 `-1` |
| `Gender` | `M`, `F` |
| `EligibilityStatus` 자격 확인 | `PENDING`, `CONFIRMED`, `REJECTED` |
| `DrawFormat` 경기 방식 | `GROUP_THEN_KNOCKOUT`(조별리그+토너먼트), `ROUND_ROBIN`(풀리그), `SINGLE_ELIMINATION`(토너먼트) |
| `BestOf` 세트 방식 | `3`(3전 2선승), `5`(5전 3선승), `7`(7전 4선승) |
| `MatchStage` | `GROUP`, `KNOCKOUT` |

---

## 2. 대시보드

### 2.1 [신규] 대회 운영 요약
`GET /tournaments/{year}/{id}/summary`

```json
{
  "success": true,
  "data": {
    "tournament": { "tournamentYear": 2026, "tournamentId": 1, "tournamentName": "AGOT 친선 탁구대회", "startDate": "2026-12-22", "region": "마포구", "location": "AGOT 탁구장" },
    "memberCount": 14,
    "entryCount": 10,
    "competitionCount": 3,
    "totalMatches": 20,
    "completedMatches": 1,
    "progressRate": 5.0,
    "competitions": [
      { "competitionId": 11, "competitionName": "남자6부(오픈)", "eventType": "SINGLES", "entryCount": 10, "totalMatches": 20, "completedMatches": 1, "progressRate": 5.0, "status": "IN_PROGRESS" }
    ],
    "pipeline": { "memberRegistered": 14, "entriesRegistered": 10, "drawsGenerated": 1, "resultsCompleted": 1 }
  }
}
```
- `status`: `READY`(준비) / `IN_PROGRESS`(진행) / `COMPLETED`(완료)

---

## 3. 대회 관리

기존 `GET/POST /tournaments`, `GET/PUT/DELETE /tournaments/{year}/{id}` 사용.

### 3.1 [변경] `TournamentRequest` / `TournamentResponse` 필드 추가

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `region` | string(50) | N | 지역 (예: 마포구) |
| `hostName` | string(50) | N | 동호회 / 주최 (예: AGOT) — 기존 `organizerId`(int)는 사용자 FK라 화면 입력값과 맞지 않음 |

- 화면 입력 매핑: 대회명→`tournamentName`, 대회일→`startDate`=`endDate`, 지역→`region`, 동호회/주최→`hostName`, 장소→`location`, 비고→`notes`, `tournamentYear`는 대회일의 연도.
- 응답에 `competitionCount`(종목 수), `progressRate`(진행률 %) 추가 요청.

---

## 4. 회원 및 선수 관리

현재 선수는 `/auth/signup`(이메일·비밀번호 필수)으로만 생성되고 삭제 API가 없어, 관리자가 현장에서 선수를 등록·삭제할 수 없습니다.

### 4.1 [신규] 선수(회원) 리소스 — 로그인 계정 없이 관리자 등록
기존 `users`를 확장하거나 별도 `members` 테이블을 둘 수 있습니다. **권장: 별도 `members`** (계정 유무와 무관하게 대회 참가 단위로 사용, 계정이 있으면 `userId` 연결).

| Method | Path | 설명 |
|---|---|---|
| GET | `/members?keyword=&division=&gender=&clubName=&page=&size=&sort=name,asc` | 목록 (keyword: 이름·소속) |
| POST | `/members` | 등록 (ADMIN) |
| GET | `/members/{memberId}` | 상세 |
| PUT | `/members/{memberId}` | 수정 (ADMIN) |
| DELETE | `/members/{memberId}` | 삭제 (ADMIN). 참가 이력 있으면 `409` 또는 soft delete |
| GET | `/members/export?format=csv` | CSV 내보내기 (`text/csv; charset=UTF-8`, BOM 포함) |

`MemberRequest`
```json
{
  "name": "김민준",
  "gender": "M",
  "division": "6",
  "clubName": "AGOT",
  "birthYear": 1965,
  "isLocal": true,
  "isHopeEligible": false,
  "notes": "예시 회원",
  "userId": null
}
```
| 필드 | 타입 | 필수 | 검증 |
|---|---|---|---|
| `name` | string(30) | Y | |
| `gender` | `M`\|`F` | Y | |
| `division` | Division | Y | |
| `clubName` | string(50) | N | |
| `birthYear` | int | N | 1900~현재 |
| `isLocal` | boolean | N | 관내 거주/직장 자격 |
| `isHopeEligible` | boolean | N | 희망부 대상(초보·출전 이력 확인) |
| `notes` | string(200) | N | |
| `userId` | int | N | 로그인 계정 연결 시 |

`MemberResponse` = 위 필드 + `memberId`, `createdAt`, `updatedAt`.

---

## 5. 종목 및 참가 기준

### 5.1 [신규] 종목 기준 마스터 (25종)
| Method | Path | 설명 |
|---|---|---|
| GET | `/event-criteria?eventType=SINGLES` | 목록 (eventType 생략 시 전체) |
| GET | `/event-criteria/{criteriaId}` | 상세 |
| POST/PUT/DELETE | `/event-criteria[/{criteriaId}]` | 관리 (ADMIN, 선택) |
| GET | `/event-criteria/common-rules` | 공통 기준 문구 목록 |

`EventCriteriaResponse`
```json
{
  "criteriaId": 3,
  "eventType": "SINGLES",
  "name": "남자6부(오픈)",
  "gender": "M",
  "regionScope": "OPEN",
  "divisionMin": "6",
  "divisionMax": "6",
  "handicapSumMin": null,
  "handicapSumMax": null,
  "maxHandicap": null,
  "description": "서울시 대회 6부 동호인",
  "displayOrder": 3
}
```
- 복식은 `handicapSumMin/Max`(부수 합계, 예: 5~12), 혼합복식은 `maxHandicap`(최대 핸디 3점) 사용.
- 초기 데이터: 첨부 요강의 개인단식 16종 + 개인복식 6종 + 혼합복식 3종 = **25종** 시드.
- 공통 기준 예: "20세 이상 참가 가능", "개인복식 참가자는 혼합복식 중복 참가 불가", "이질러버는 남녀 선수부~6부만 가능, 공격형 돌출러버는 남녀 7~8부 가능, 희망부는 평면러버만 가능".

---

## 6. 종목별 참가 등록

현재 참가자는 **대회 단위**(`/tournaments/{year}/{id}/participants`)로만 관리되어, 종목별 참가·복식 페어·출석을 표현할 수 없습니다.

### 6.1 [변경] 종목 추가 시 기준 연결
`POST /tournaments/{year}/{id}/competitions` 의 `CompetitionRequest`에 필드 추가:

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `criteriaId` | int | N | 종목 기준 ID. 지정 시 `competitionName`, `matchFormat`을 서버가 기준에서 채움 |
| `eventType` | EventType | N | `MIXED_DOUBLES` 구분용 (기존 `matchFormat`은 SINGLES/DOUBLES/TEAM만 있음) |

- 같은 대회에 같은 `criteriaId` 중복 추가 시 `409`.
- 종목 삭제는 기존 `DELETE /competitions/{id}` 사용 (대진 생성 후에는 `422` 또는 확인 파라미터 `?force=true`).

### 6.2 [신규] 종목 참가(엔트리)
| Method | Path | 설명 |
|---|---|---|
| GET | `/competitions/{competitionId}/entries` | 참가 목록 |
| POST | `/competitions/{competitionId}/entries` | 참가자(팀) 추가 (ADMIN) |
| PATCH | `/competitions/{competitionId}/entries/{entryId}` | 자격 확인·출석·시드 변경 (ADMIN) |
| DELETE | `/competitions/{competitionId}/entries/{entryId}` | 삭제 (ADMIN) |
| PATCH | `/competitions/{competitionId}/entries/attendance` | 출석 일괄 변경 `{ "entryIds": [1,2], "attended": true }` |

`EntryRequest`
```json
{ "memberIds": [1], "seedNumber": null, "notes": "" }
```
- 단식 1명, 복식·혼합복식 2명. 혼합복식은 남+여 검증.
- 서버 검증: 종목 기준(성별·부수·관내·핸디 합계), 개인복식↔혼합복식 중복 참가 불가, 동일 종목 중복 참가 `409`.
- 자동 검증 결과를 `eligibilityStatus`로 반환하고, 통과 못 해도 관리자가 등록 가능하도록 `PENDING` + `eligibilityMessage` 제공.

`EntryResponse`
```json
{
  "entryId": 1,
  "entryNo": 1,
  "displayName": "김민준",
  "members": [ { "memberId": 1, "name": "김민준", "division": "6", "clubName": "AGOT", "gender": "M" } ],
  "divisionLabel": "6부",
  "handicapSum": 6,
  "clubName": "AGOT",
  "eligibilityStatus": "CONFIRMED",
  "eligibilityMessage": null,
  "attended": true,
  "seedNumber": null
}
```
- 목록 응답 `meta`에 `{ "entryCount": 10, "attendedCount": 10 }` 포함 요청.

`EntryPatchRequest`: `{ "attended": true, "eligibilityStatus": "CONFIRMED", "seedNumber": 1 }` (모두 선택)

---

## 7. 조 편성 및 대진표

현재 `groups/auto-assign`, `bracket/generate`, `matches/schedule/auto`가 분리되어 있고 대회 참가자 기준입니다. 화면은 **출석 확인된 엔트리** 기준으로 한 번에 생성·재생성·초기화합니다.

### 7.1 [신규] 대진 생성/재생성
`POST /competitions/{competitionId}/draw`
```json
{
  "format": "GROUP_THEN_KNOCKOUT",
  "groupCount": 2,
  "qualifyPerGroup": 2,
  "bestOf": 5,
  "tableCount": 2,
  "assignMode": "RANDOM",
  "spreadSameClub": true,
  "regenerate": true
}
```
- `attended=true` 엔트리만 포함. 2명 미만이면 `422`.
- `regenerate=true`: 기존 조·경기(결과 포함) 삭제 후 재생성. 결과 입력된 경기가 있으면 `409` 응답 후 `force=true`로 재요청.
- 조별 리그 경기 자동 생성 + 회전(라운드)·탁구대 자동 배정 + 경기번호(`L-01`, 본선 `K-01`) 부여.
- `ROUND_ROBIN`은 `groupCount=1`과 동일, `SINGLE_ELIMINATION`은 조 편성 없이 토너먼트 생성.

### 7.2 [신규] 대진 조회
`GET /competitions/{competitionId}/draw`
```json
{
  "settings": { "format": "GROUP_THEN_KNOCKOUT", "groupCount": 2, "qualifyPerGroup": 2, "bestOf": 5, "tableCount": 2 },
  "attendedEntryCount": 10,
  "generatedAt": "2026-12-22T10:00:00+09:00",
  "groups": [
    { "groupId": 1, "groupName": "A조", "entries": [ { "slot": 1, "entryId": 1, "displayName": "김민준" } ] }
  ],
  "knockout": { "size": 4, "rounds": [ { "round": 1, "roundName": "준결승", "matches": [ { "matchId": 31, "matchCode": "K-01", "sideA": "A조 1위", "sideB": "B조 2위" } ] } ] }
}
```
- 대진 미생성 시 `data: null` 또는 `groups: []`.

### 7.3 [신규] 대진 초기화
`DELETE /competitions/{competitionId}/draw` — 조·경기·결과 삭제 (ADMIN). 결과가 있으면 `?force=true` 필요.

---

## 8. 경기 진행 및 기록

### 8.1 [변경] 경기 목록 필터·필드 추가
`GET /competitions/{competitionId}/matches?stage=GROUP&groupId=1&status=SCHEDULED&sort=matchOrder,asc`

`MatchResponse` 추가 필드:

| 필드 | 설명 |
|---|---|
| `matchCode` | 경기번호 (`L-01`, `K-01`) |
| `stage` | `GROUP` / `KNOCKOUT` |
| `groupName` | `A조` |
| `roundLabel` | `1R`, `준결승`, `결승` |
| `rotation` | 회전 번호 (1회전…) |
| `courtNumber` | 탁구대 번호 (기존 필드) |
| `bestOf` | 세트 방식 |
| `sideA` / `sideB` | `{ entryId, displayName }` — 현재 `participants` 배열에서 프론트가 조합하지 않도록 |
| `winnerEntryId`, `winnerName` | 승자 |

- 목록 `meta`에 `{ "totalMatches": 20, "completedMatches": 1, "pendingMatches": 19, "progressRate": 5.0 }` (부전승 제외) 포함 요청.

### 8.2 [신규] 경기 결과 입력 (세트 승수 필수, 세트 점수 선택)
`PUT /matches/{matchId}/result`
```json
{
  "sideASets": 3,
  "sideBSets": 1,
  "sets": [
    { "setNumber": 1, "sideAScore": 11, "sideBScore": 7 },
    { "setNumber": 2, "sideAScore": 9, "sideBScore": 11 }
  ]
}
```
- `sideASets`, `sideBSets` 필수. `bestOf` 기준 승리 세트 수 검증 (5전 3선승이면 한쪽이 정확히 3).
- `sets`는 선택. 입력하면 **진행한 모든 세트**를 보내야 하며 11점·듀스 2점 차 규칙과 세트 승수 일치 검증.
- 저장 시 승자 확정, `status=COMPLETED`, 본선 다음 경기 자동 진출, 조 순위 재계산.
- 수정도 같은 API (본선에서 다음 경기가 이미 진행됐으면 `409`).
- 기존 `POST /matches/{id}/sets` + `POST /matches/{id}/finalize`는 그대로 유지 가능.

### 8.3 [신규] 경기 목록 CSV
`GET /competitions/{competitionId}/matches/export?format=csv`

---

## 9. 순위 및 입상자 관리

### 9.1 [변경] 조 순위 응답 스키마 정의
기존 `GET /groups/{id}/ranking` 응답 스키마가 `{}`로 정의되어 있지 않습니다. 아래 형태로 정의 요청:
```json
{
  "groupId": 1,
  "groupName": "A조",
  "finalized": false,
  "tieUnresolved": false,
  "rows": [
    { "rank": 1, "entryId": 2, "displayName": "박성호", "played": 1, "wins": 1, "losses": 0, "setsWon": 3, "setsLost": 0, "setRatio": null, "pointsWon": 33, "pointsLost": 20, "status": "PROVISIONAL" }
  ]
}
```
- `setRatio`: 세트 실점 0이면 `null`(화면 ∞ 표시).
- 순위 기준: 승수 → 동률자 간 승수 → 동률자 간 세트 득실률 → (세트 점수 모두 입력 시) 동률자 간 점수 득실률. 미해결 동률은 `tieUnresolved=true`.
- `status`: `PROVISIONAL`(잠정) / `CONFIRMED`(확정).

### 9.2 [신규] 종목 전체 순위 한번에 조회
`GET /competitions/{competitionId}/standings` → `{ "groups": [ 9.1 형식 ... ], "knockoutCompleted": false }`

### 9.3 [신규] 동률 수동 확정
`PUT /groups/{groupId}/ranking/manual` → `{ "orderedEntryIds": [2, 5, 1, 3, 4], "reason": "추첨" }`
- 조 확정은 기존 `POST /groups/{id}/finalize`, 해제는 `POST /groups/{id}/unfinalize` 사용.
- 모든 조 확정 시 본선 대진에 진출자 자동 배치 (`qualifyPerGroup` 기준).

### 9.4 [신규] 입상자
| Method | Path | 설명 |
|---|---|---|
| GET | `/competitions/{competitionId}/awards` | 입상자 (본선 결과 기반 자동 산출) |
| PUT | `/competitions/{competitionId}/awards` | 수동 확정/수정 (ADMIN) |

```json
{ "awards": [ { "place": 1, "entryId": 2, "displayName": "박성호" }, { "place": 2, "entryId": 6, "displayName": "한상민" }, { "place": 3, "entryId": 1, "displayName": "김민준" }, { "place": 3, "entryId": 7, "displayName": "윤지훈" } ], "confirmed": false }
```

### 9.5 [신규] 순위 CSV
`GET /competitions/{competitionId}/standings/export?format=csv`

---

## 10. 데이터 백업 관리

| Method | Path | 설명 |
|---|---|---|
| GET | `/tournaments/{year}/{id}/backup` | 대회 전체(대회·종목·엔트리·대진·경기·결과·입상자) JSON 다운로드 (ADMIN) |
| POST | `/tournaments/restore` | 백업 JSON 업로드로 대회 복원 (ADMIN, `multipart/form-data` 또는 JSON). 같은 대회 존재 시 `409`, `?mode=overwrite|copy` |
| GET | `/members/backup` | 회원 전체 JSON 다운로드 (ADMIN) |
| POST | `/members/restore` | 회원 복원 (ADMIN) |

- 백업 JSON에 `schemaVersion`, `exportedAt` 포함.
- 기존 `GET /tournaments/{year}/{id}/audit-logs`는 백업 화면의 변경 이력 표시에 활용.

---

## 11. 프론트엔드 적용 계획 (백엔드 API 준비 후)

1. 사이드바를 AGOT 메뉴 구성으로 변경: 운영 현황(대시보드, 대회 관리, 회원 및 선수 관리) / 대회 준비(종목별 참가 등록, 조 편성 및 대진표, 종목 및 참가 기준) / 경기 진행(경기 진행 및 기록, 순위 및 입상자 관리) / 시스템(데이터 백업 관리, 사용매뉴얼).
2. 상단 "현재 선택 대회"는 프론트에서 보관(localStorage), 모든 화면의 대회·종목 선택 기본값으로 사용.
3. 현재 API로 가능한 화면(대회 관리, 대시보드 일부)부터 먼저 적용하고, 신규 API는 배포 순서대로 연결.
4. 각 신규 API는 배포 후 `/v3/api-docs`와 Swagger "Try it out"으로 필드명·sort 허용값을 재확인하고 반영.

### 권장 백엔드 개발 순서
1. 회원(members) CRUD + 종목 기준 마스터(시드 25종)
2. 종목 추가(`criteriaId`) + 종목 엔트리·출석
3. 대진 생성/조회/초기화
4. 경기 목록 필터 + 결과 입력
5. 순위 스키마·종목 전체 순위·입상자
6. 대회 요약, 백업/복원, CSV
