import { describe, expect, it } from "vitest";
import {
  MEMBER_TEMPLATE_HEADERS,
  mapBulkResponseToRowResults,
  normalizeBooleanFlag,
  normalizeGender,
  normalizeLocalDivision,
  normalizeOpenDivision,
  parseMemberSheetRows,
} from "@/lib/memberExcel";

describe("선수 엑셀 정규화 헬퍼", () => {
  it("성별 한글/영문 값을 M/F로 정규화한다", () => {
    expect(normalizeGender("남")).toBe("M");
    expect(normalizeGender("남성")).toBe("M");
    expect(normalizeGender("m")).toBe("M");
    expect(normalizeGender("여")).toBe("F");
    expect(normalizeGender("여성")).toBe("F");
    expect(normalizeGender("F")).toBe("F");
    expect(normalizeGender("기타")).toBeNull();
  });

  it("관내부수는 -3부~13부 및 숫자 입력을 허용한다", () => {
    expect(normalizeLocalDivision("-3부")).toBe("-3부");
    expect(normalizeLocalDivision("-3")).toBe("-3부");
    expect(normalizeLocalDivision("0")).toBe("0부");
    expect(normalizeLocalDivision("6부")).toBe("6부");
    expect(normalizeLocalDivision("13")).toBe("13부");
    expect(normalizeLocalDivision("ACE")).toBeNull();
    expect(normalizeLocalDivision("희망부")).toBeNull();
    expect(normalizeLocalDivision("14부")).toBeNull();
    expect(normalizeLocalDivision("-4부")).toBeNull();
  });

  it("오픈부수는 빈칸/미등록을 null로, ACE/1~9부/희망부를 정상 변환한다", () => {
    expect(normalizeOpenDivision("")).toEqual({ valid: true, value: null });
    expect(normalizeOpenDivision("미등록")).toEqual({ valid: true, value: null });
    expect(normalizeOpenDivision("ace")).toEqual({ valid: true, value: "ACE" });
    expect(normalizeOpenDivision("5")).toEqual({ valid: true, value: "5부" });
    expect(normalizeOpenDivision("희망부")).toEqual({
      valid: true,
      value: "희망부",
    });
    expect(normalizeOpenDivision("-1부").valid).toBe(false);
    expect(normalizeOpenDivision("10부").valid).toBe(false);
  });

  it("불리언 플래그를 Y/N/예/아니오/빈칸으로 변환한다", () => {
    expect(normalizeBooleanFlag("Y")).toEqual({ valid: true, value: true });
    expect(normalizeBooleanFlag("예")).toEqual({ valid: true, value: true });
    expect(normalizeBooleanFlag("관내")).toEqual({ valid: true, value: true });
    expect(normalizeBooleanFlag("N")).toEqual({ valid: true, value: false });
    expect(normalizeBooleanFlag("아니오")).toEqual({ valid: true, value: false });
    expect(normalizeBooleanFlag("")).toEqual({ valid: true, value: false });
    expect(normalizeBooleanFlag("모름").valid).toBe(false);
  });
});

describe("parseMemberSheetRows", () => {
  it("정상 행들을 payload로 변환하고 빈 행은 무시한다", () => {
    const rows = [
      [...MEMBER_TEMPLATE_HEADERS],
      ["홍길동", "남", -3, "ace", "AGOT", 1988, "Y", "N", "주장"],
      ["", "", "", "", "", "", "", "", ""],
      ["김영희", "여", "13부", "미등록", "성산클럽", "1995", "아니오", "예", ""],
    ];

    const parsed = parseMemberSheetRows(rows, [], 2026);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].rowNumber).toBe(2);
    expect(parsed[0].errors).toEqual([]);
    expect(parsed[0].payload).toEqual({
      name: "홍길동",
      gender: "M",
      division: "-3부",
      openDivision: "ACE",
      clubName: "AGOT",
      birthYear: 1988,
      isLocal: true,
      isHopeEligible: false,
      notes: "주장",
    });

    expect(parsed[1].rowNumber).toBe(4);
    expect(parsed[1].errors).toEqual([]);
    expect(parsed[1].payload).toEqual({
      name: "김영희",
      gender: "F",
      division: "13부",
      openDivision: null,
      clubName: "성산클럽",
      birthYear: 1995,
      isLocal: false,
      isHopeEligible: true,
      notes: undefined,
    });
  });

  it("유효하지 않은 필드에 대해 행별 오류를 수집한다", () => {
    const rows = [
      [...MEMBER_TEMPLATE_HEADERS],
      ["", "X", "14부", "-1부", "A".repeat(51), 1850, "?", "?", "B".repeat(201)],
    ];

    const parsed = parseMemberSheetRows(rows, [], 2026);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].payload).toBeNull();
    expect(parsed[0].errors.length).toBeGreaterThanOrEqual(7);
  });

  it("예시 데이터 행 표시 및 기존/파일 내 중복 경고를 감지한다", () => {
    const rows = [
      [...MEMBER_TEMPLATE_HEADERS],
      ["홍길동", "남", "5부", "4부", "AGOT", 1988, "Y", "N", "예시 데이터 (삭제 후 입력)"],
      ["박민수", "남", "6부", "", "마포클럽", 1990, "Y", "N", ""],
      ["박민수", "남", "7부", "", "마포클럽", 1992, "Y", "N", ""],
    ];

    const parsed = parseMemberSheetRows(
      rows,
      [{ name: "박민수", clubName: "마포클럽" }],
      2026,
    );

    expect(parsed[0].isSample).toBe(true);
    expect(parsed[0].payload).not.toBeNull();
    expect(parsed[1].warnings).toContain("기존 등록 선수와 이름·소속이 같습니다.");
    expect(parsed[2].warnings).toContain("기존 등록 선수와 이름·소속이 같습니다.");
    expect(parsed[2].warnings).toContain(
      "파일 내 3행과 이름·소속이 중복됩니다.",
    );
  });

  it("헤더 순서가 바뀌거나 별칭 헤더를 써도 정상 매핑한다", () => {
    const rows = [
      ["성별", "이름", "부수", "오픈부수 (선택)", "소속"],
      ["여", "이수진", "0", "희망부", "연남클럽"],
    ];

    const parsed = parseMemberSheetRows(rows, [], 2026);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].errors).toEqual([]);
    expect(parsed[0].payload).toEqual({
      name: "이수진",
      gender: "F",
      division: "0부",
      openDivision: "희망부",
      clubName: "연남클럽",
      birthYear: undefined,
      isLocal: false,
      isHopeEligible: false,
      notes: undefined,
    });
  });
});

describe("mapBulkResponseToRowResults", () => {
  const sampleRows = parseMemberSheetRows(
    [
      [...MEMBER_TEMPLATE_HEADERS],
      ["홍길동", "남", "5부", "4부", "AGOT", 1988, "Y", "N", ""],
      ["김영희", "여", "10부", "", "성산클럽", 1995, "N", "Y", ""],
      ["박민수", "남", "6부", "", "마포클럽", 1990, "Y", "N", ""],
    ],
    [],
    2026,
  );

  it("전체 성공 시 모든 행을 success로 매핑한다", () => {
    const mapped = mapBulkResponseToRowResults(sampleRows, {
      totalCount: 3,
      createdCount: 3,
      skippedCount: 0,
      failedCount: 0,
      created: [
        { memberId: 1, name: "홍길동", gender: "M", division: "5부", clubName: "AGOT" },
        { memberId: 2, name: "김영희", gender: "F", division: "10부", clubName: "성산클럽" },
        { memberId: 3, name: "박민수", gender: "M", division: "6부", clubName: "마포클럽" },
      ],
      errors: [],
    });

    expect(mapped[2].status).toBe("success");
    expect(mapped[3].status).toBe("success");
    expect(mapped[4].status).toBe("success");
  });

  it("부분 실패 및 중복 SKIP 혼합 응답을 행별로 정확히 매핑한다", () => {
    const mapped = mapBulkResponseToRowResults(sampleRows, {
      totalCount: 3,
      createdCount: 1,
      skippedCount: 1,
      failedCount: 1,
      created: [
        { memberId: 1, name: "홍길동", gender: "M", division: "5부", clubName: "AGOT" },
      ],
      errors: [{ index: 2, name: "박민수", message: "관내부수 오류" }],
    });

    expect(mapped[2]).toEqual({ status: "success" });
    expect(mapped[3]).toEqual({
      status: "skipped",
      message: "중복 선수 건너뜀",
    });
    expect(mapped[4]).toEqual({ status: "failed", message: "관내부수 오류" });
  });
});
