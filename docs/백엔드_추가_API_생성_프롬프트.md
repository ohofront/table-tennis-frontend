# 백엔드 추가 API 생성 요청 프롬프트 (복사·붙여넣기용)

아래 코드 블록 전체를 복사하여 **백엔드(Spring Boot + PostgreSQL) 작업 프롬프트**에 그대로 붙여넣어 요청하세요.

---

````markdown
현재 운영 중인 탁구대회 백엔드(`Spring Boot + JPA/PostgreSQL`, Base Path `/api/v1`)에 프론트엔드(AGOT 탁구대회 통합 운영 시스템 화면) 연동을 위한 신규 API 추가 및 기존 DTO 보강을 구현해줘.

## 공통 준수 규칙
1. 기존 응답 래퍼 구조 `ApiResponse<T>` (`{ "success": true, "data": ..., "meta": ... }` / `{ "success": false, "error": { "code": "...", "message": "...", "fieldErrors": {...} } }`)를 그대로 유지해줘.
2. OpenAPI(`/v3/api-docs`)에서 응답 스키마가 `ApiResponseObject`(`data: {}`)로 뭉개지지 않도록 컨트롤러 반환 타입을 반드시 구체 제네릭 타입(`ApiResponse<MemberResponse>`, `ApiResponse<List<EventCriteriaResponse>>` 등)으로 명시해줘.
3. 권한 규칙:
   - 모든 조회(`GET`) API는 비로그인(PermitAll) 허용
   - 등록/수정/삭제/대진 생성/결과 입력/순위 확정/복원(`POST`, `PUT`, `PATCH`, `DELETE`)은 `ROLE_ADMIN` 권한 필수
4. 목록 정렬 파라미터는 기존 `sort=필드,방향` 형식을 유지하고 허용되지 않은 정렬 필드가 들어오면 500이 아닌 기본 정렬 또는 400으로 안전하게 처리해줘.

---

## 구현할 API 목록 (우선순위 순)

### 1. 대회(`Tournament`) DTO 필드 보강 + 대시보드 요약 API
1) 기존 `POST /api/v1/tournaments`, `PUT /api/v1/tournaments/{year}/{id}`, `GET /api/v1/tournaments`의 Request/Response DTO에 아래 필드를 추가해줘:
   - `region` (`String`, 최대 50자, nullable): 개최 지역 (예: `"마포구"`)
   - `hostName` (`String`, 최대 50자, nullable): 동호회 / 주최명 (예: `"AGOT"`)
   - Response 추가 집계 필드: `competitionCount` (`int`), `progressRate` (`double`, 소수점 1자리)

2) **[신규] 대시보드 대회 운영 요약 조회**
   - `GET /api/v1/tournaments/{year}/{id}/summary`
   - Response `data`:
     ```json
     {
       "tournamentYear": 2026,
       "tournamentId": 1,
       "tournamentName": "AGOT 친선 탁구대회",
       "startDate": "2026-12-22",
       "region": "마포구",
       "hostName": "AGOT",
       "location": "AGOT 탁구장",
       "memberCount": 14,
       "entryCount": 10,
       "competitionCount": 3,
       "totalMatches": 20,
       "completedMatches": 1,
       "progressRate": 5.0,
       "competitions": [
         {
           "competitionId": 11,
           "competitionName": "남자6부(오픈)",
           "eventType": "SINGLES",
           "entryCount": 10,
           "totalMatches": 20,
           "completedMatches": 1,
           "progressRate": 5.0,
           "status": "IN_PROGRESS"
         }
       ],
       "pipeline": {
         "memberRegistered": 14,
         "entriesRegistered": 10,
         "drawsGenerated": 1,
         "resultsCompleted": 1
       }
     }
     ```

---

### 2. 회원 및 선수 관리 (`Members` — 로그인 계정 없이 관리자 현장 등록/수정/삭제 지원)
현재 `/api/v1/auth/signup`은 이메일·비밀번호가 필수이고 삭제 API가 없어 현장 선수 관리가 불가능해. 이메일 계정 없이도 관리할 수 있는 `/api/v1/members` 리소스를 새로 추가해줘(선택적으로 기존 `user_id` FK nullable 연결 가능).

- `GET /api/v1/members?keyword=&division=&gender=&isLocal=&page=0&size=50&sort=name,asc`
  - `keyword`는 `name`, `clubName`, `division` 부분 일치 검색
- `POST /api/v1/members` (ADMIN)
- `GET /api/v1/members/{memberId}`
- `PUT /api/v1/members/{memberId}` (ADMIN)
- `DELETE /api/v1/members/{memberId}` (ADMIN — 대회 참가 엔트리에 사용 중이면 `409 CONFLICT`와 안내 메시지 반환)

**`MemberRequest`**
```json
{
  "name": "김민준",
  "gender": "M",
  "division": "6부",
  "clubName": "AGOT",
  "birthYear": 1965,
  "isLocal": true,
  "isHopeEligible": false,
  "notes": "예시 회원",
  "userId": null
}
```
- 필수: `name` (1~30자), `gender` (`"M"` | `"F"`), `division` (`"ACE"`, `"1부"`~`"9부"`, `"희망부"`)
- 선택: `clubName` (50자), `birthYear` (1900~현재연도), `isLocal` (boolean, 기본 false), `isHopeEligible` (boolean, 기본 false), `notes` (200자), `userId` (Long/Integer nullable)
- **`MemberResponse`**: 위 필드 전체 + `memberId`, `createdAt`, `updatedAt`.

---

### 3. 종목 및 참가 기준 마스터 (25종 초기 시드 포함)
- `GET /api/v1/event-criteria?category=` (`category`: `"SINGLES"` | `"DOUBLES"` | `"MIXED_DOUBLES"`, 생략 시 전체 25종 `displayOrder` 오름차순 반환)
- `GET /api/v1/event-criteria/{criteriaId}`

**`EventCriteriaResponse`**
```json
{
  "criteriaId": 3,
  "category": "SINGLES",
  "categoryLabel": "개인단식",
  "name": "남자6부(오픈)",
  "gender": "M",
  "regionScope": "OPEN",
  "divisionRange": "6부",
  "handicapSumMin": null,
  "handicapSumMax": null,
  "maxHandicap": null,
  "description": "서울시 대회 6부 동호인",
  "displayOrder": 3
}
```
애플리케이션 기동 시(Flyway 또는 DataInitializer) 테이블이 비어 있으면 아래 **표준 25종**을 시드해줘:
- **개인단식 (`SINGLES`, 16종)**:
  1. `남자ACE~3부(오픈)` (OPEN, `ACE ~ 3부`, 서울시 대회 ACE~3부 동호인)
  2. `남자4~5부(오픈)` (OPEN, `4부 ~ 5부`, 서울시 대회 4~5부 동호인)
  3. `남자6부(오픈)` (OPEN, `6부`, 서울시 대회 6부 동호인)
  4. `남자6부(관내)` (LOCAL, `6부`, 서울시대회 6부·전마포구대회 6부 참가자 및 7부 입상자, 마포구민만 참가)
  5. `남자7부(관내)` (LOCAL, `7부`, 마포구 대회 7부 동호인, 마포구민만 참가)
  6. `남자8부(관내)` (LOCAL, `8부`, 마포구 대회 8부 동호인, 마포구민만 참가)
  7. `남자희망부(관내)` (LOCAL, `희망부`, 1년 미만 초보 동호인·1회 출전만 가능, 마포구민만 참가)
  8. `남자실버부(오픈)` (OPEN, `1~7부`, 서울시대회 1~7부 통합·1960년 이전 출생, 연령 핸디 적용)
  9. `여자1~3부(오픈)` ~ 16. `여자실버부(오픈)` (남자 8종과 동일 구조 여자부 8종, 단 9번은 `여자1~3부(오픈)`)
- **개인복식 (`DOUBLES`, 6종, 최대 핸디 3점)**:
  17. `남자오픈복식 부수합 5~12(오픈)` (OPEN, `5 ~ 12`, ACE(-1)~6부(6))
  18. `남자 상위부 부수합 10~15(관내)` (LOCAL, `10 ~ 15`, 5부~9부)
  19. `남자 하위부 부수합 14~18(관내)` (LOCAL, `14 ~ 18`, 7부~9부)
  20. `여자오픈복식 부수합 5~12(오픈)` (OPEN, `5 ~ 12`, ACE(-1)~6부(6))
  21. `여자 상위부 부수합 10~15(관내)` (LOCAL, `10 ~ 15`, 5부~9부)
  22. `여자 하위부 부수합 14~18(관내)` (LOCAL, `14 ~ 18`, 7부~9부)
- **혼합복식 (`MIXED_DOUBLES`, 3종, 최대 핸디 3점)**:
  23. `혼합복식 부수합 4~12(오픈)` (OPEN, `4 ~ 12`, 남+여, ACE(-1), 1~6부)
  24. `혼합복식 부수합 10~18(관내)` (LOCAL, `10 ~ 18`, 남+여, 4~9부)
  25. `실버혼성복식(오픈)` (OPEN, `1~7부`, 1960년생 포함 이전 출생, 남+남/남+여/여+여 가능)

---

### 4. 종목별 참가 엔트리 · 자격 확인 · 출석 API
현재 참가자가 대회 단위(`/tournaments/{year}/{id}/participants`)로만 되어 있어 종목별 참가·복식 2인 페어·출석 관리가 필요해.

1) `POST /api/v1/tournaments/{year}/{tournamentId}/competitions` 보강:
   - `criteriaId` (`Integer`, optional) 전달 시 해당 기준의 `name`, `category`(`eventType`), `description`, `matchFormat`을 자동 세팅. 같은 대회 내 동일 종목명 중복 시 `409 CONFLICT`.

2) **[신규] 종목별 엔트리 CRUD**
   - `GET /api/v1/competitions/{competitionId}/entries`
   - `POST /api/v1/competitions/{competitionId}/entries` (ADMIN)
     - Body: `{ "memberIds": [1], "seedNumber": null, "notes": "" }` (단식은 1명, 복식/혼합복식은 2명)
     - 검증: 동일 종목 내 중복 선수 출전 시 `409 CONFLICT`, 동일 대회 내 개인복식↔혼합복식 중복 출전 시 `409 CONFLICT`.
     - 자격 자동 판정(성별·관내·부수/부수합) 결과를 `eligibilityStatus` (`"CONFIRMED"` | `"WARNING"`), `eligibilityMessage`로 저장·반환.
   - `PATCH /api/v1/competitions/{competitionId}/entries/{entryId}` (ADMIN)
     - Body: `{ "attended": true, "eligibilityStatus": "CONFIRMED", "seedNumber": 1 }` (부분 수정)
   - `DELETE /api/v1/competitions/{competitionId}/entries/{entryId}` (ADMIN)

**`EntryResponse`**
```json
{
  "entryId": 101,
  "entryNo": 1,
  "displayName": "김민준",
  "members": [
    { "memberId": 1, "name": "김민준", "gender": "M", "division": "6부", "clubName": "AGOT", "isLocal": true }
  ],
  "divisionLabel": "6부",
  "clubLabel": "AGOT",
  "eligibilityStatus": "CONFIRMED",
  "eligibilityMessage": null,
  "attended": true,
  "seedNumber": null
}
```

---

### 5. 조 편성 및 대진표 통합 생성 · 조회 · 초기화 API
출석 확인(`attended = true`)된 엔트리만 대상으로 조 편성, 리그 경기 생성, 회전·탁구대 배정을 한 번에 처리하는 통합 API를 추가해줘.

- `POST /api/v1/competitions/{competitionId}/draw` (ADMIN)
  ```json
  {
    "format": "GROUP_THEN_KNOCKOUT",
    "groupCount": 2,
    "qualifyPerGroup": 2,
    "bestOf": 5,
    "tableCount": 2,
    "spreadSameClub": true,
    "regenerate": true,
    "force": false
  }
  ```
  - `attended = true` 엔트리가 2팀 미만이면 `422 UNPROCESSABLE_ENTITY`.
  - 이미 완료된(`COMPLETED`) 경기가 있을 때 `force=false`이면 `409 CONFLICT` 반환, `force=true`이면 기존 조·경기·세트 삭제 후 재생성.
  - 조별 풀리그 경기 생성 시 경기번호 `L-01`, `L-02`... 및 `tableCount` 기준 회전(`rotation`)과 탁구대(`courtNumber`) 자동 배정. 본선 경기는 `T-01`... 부여.
- `GET /api/v1/competitions/{competitionId}/draw`: 현재 설정(`settings`), 출석 엔트리 수(`attendedEntryCount`), 조별 엔트리 목록(`groups`), 본선 브래킷(`knockout`) 반환.
- `DELETE /api/v1/competitions/{competitionId}/draw?force=false` (ADMIN): 해당 종목의 조·경기·세트 전체 초기화.

---

### 6. 경기 목록 필터 보강 및 경기 결과(세트 승수 + 선택적 세트 점수) 입력 API
1) `GET /api/v1/competitions/{competitionId}/matches` 쿼리 파라미터 및 응답 보강:
   - 필터 파라미터 추가: `stage` (`GROUP` | `KNOCKOUT`), `groupId`, `status` (`SCHEDULED` | `COMPLETED`)
   - `MatchResponse` 필드 보강: `matchCode` (`"L-01"`), `stage` (`"GROUP"` | `"KNOCKOUT"`), `groupName` (`"A조"`), `roundLabel` (`"A조 1R"`), `rotation` (`1`), `bestOf` (`5`), `sideAName`, `sideBName`, `winnerName`.

2) **[신규] 경기 결과 저장/수정 통합 API**
   - `PUT /api/v1/matches/{matchId}/result` (ADMIN)
   ```json
   {
     "sideASets": 3,
     "sideBSets": 1,
     "sets": [
       { "setNumber": 1, "sideAPoint": 11, "sideBPoint": 7 },
       { "setNumber": 2, "sideAPoint": 8, "sideBPoint": 11 },
       { "setNumber": 3, "sideAPoint": 11, "sideBPoint": 9 },
       { "setNumber": 4, "sideAPoint": 12, "sideBPoint": 10 }
     ]
   }
   ```
   - `sideASets`, `sideBSets`는 필수 (`bestOf` 선승 조건 검증: 5전 3선승이면 승자는 정확히 3, 패자는 0~2).
   - `sets`는 **선택(optional / 빈 배열 허용)**:
     - `sets`가 비어 있으면 세트 승수(`sideASets`, `sideBSets`)만으로 즉시 승자 확정 및 `status = COMPLETED` 처리!
     - `sets`가 전달되면 11점제·10:10 이후 듀스 2점 차 규칙과 세트 승수 합계 일치 여부를 검증 후 세트 저장 및 `status = COMPLETED` 처리.
   - 본선 토너먼트 경기 완료 시 `nextMatchId` / `nextMatchSlot`에 승자 자동 진출 반영.

---

### 7. 조별 순위 응답 스키마 명확화 및 입상자 관리 API
1) `GET /api/v1/competitions/{competitionId}/standings` (신규) 및 `GET /api/v1/groups/{id}/ranking` (스키마 명확화):
   - 순위 산정 순서: **승수 → 동률자 간 승수 → 동률자 간 세트 득실률(`setsWon / setsLost`) → (세트 점수가 모두 입력된 경우) 동률자 간 점수 득실률**.
   - `setsLost == 0 && setsWon > 0`일 때 `setRatio`는 `null`, `setRatioDisplay`는 `"∞"`로 내려줘.
   - 응답 구조:
     ```json
     {
       "groups": [
         {
           "groupId": 1,
           "groupName": "A조",
           "finalized": false,
           "tieUnresolved": false,
           "rows": [
             {
               "rank": 1,
               "entryId": 102,
               "displayName": "박성호",
               "played": 1,
               "wins": 1,
               "losses": 0,
               "setsWon": 3,
               "setsLost": 0,
               "setRatio": null,
               "setRatioDisplay": "∞",
               "status": "PROVISIONAL"
             }
           ]
         }
       ]
     }
     ```
2) **[신규] 종목별 입상자 조회 및 확정**
   - `GET /api/v1/competitions/{competitionId}/awards`
   - `PUT /api/v1/competitions/{competitionId}/awards` (ADMIN)
     - Body: `{ "awards": [ { "place": 1, "entryId": 102 }, { "place": 2, "entryId": 106 }, { "place": 3, "entryId": 101 }, { "place": 3, "entryId": 107 } ], "confirmed": true }`

---

### 8. 대회 데이터 백업 / 복원 API
- `GET /api/v1/tournaments/{year}/{id}/backup` (ADMIN): 대회·종목·엔트리·조·경기·세트·입상자·참가 회원 전체를 단일 JSON(`schemaVersion: "agot-1.0"`)으로 반환.
- `POST /api/v1/tournaments/restore?mode=copy|overwrite` (ADMIN): 위 백업 JSON을 받아 트랜잭션으로 복원.

구현 완료 후 전체 단위/통합 테스트를 통과시키고 `/v3/api-docs`에 신규 엔드포인트와 Response DTO 스키마가 모두 정상 노출되는지 확인해줘.
````
