import {
  DIVISION_OPTIONS,
  OPEN_DIVISION_OPTIONS,
  type MemberBulkResponse,
  type MemberRequest,
  type MemberResponse,
} from "./agotData";
import { parseCsv } from "./export";

export const MEMBER_EXCEL_FILENAME = "AGOT_선수등록_서식.xlsx";
export const MEMBER_BULK_MAX_BATCH = 500;

export type MemberBulkRowOutcome = {
  status: "success" | "skipped" | "failed";
  message?: string;
};

export const MEMBER_TEMPLATE_HEADERS = [
  "이름*",
  "성별*",
  "관내부수*",
  "오픈부수",
  "소속 클럽",
  "출생연도",
  "관내 해당",
  "희망부 대상",
  "비고",
] as const;

type MemberFieldKey =
  | "name"
  | "gender"
  | "division"
  | "openDivision"
  | "clubName"
  | "birthYear"
  | "isLocal"
  | "isHopeEligible"
  | "notes";

const DEFAULT_COLUMN_ORDER: MemberFieldKey[] = [
  "name",
  "gender",
  "division",
  "openDivision",
  "clubName",
  "birthYear",
  "isLocal",
  "isHopeEligible",
  "notes",
];

const HEADER_ALIASES: Record<string, MemberFieldKey> = {
  이름: "name",
  성명: "name",
  선수명: "name",
  name: "name",
  성별: "gender",
  gender: "gender",
  관내부수: "division",
  부수: "division",
  division: "division",
  오픈부수: "openDivision",
  오픈부수선택: "openDivision",
  opendivision: "openDivision",
  소속클럽: "clubName",
  소속: "clubName",
  동호회소속: "clubName",
  동호회: "clubName",
  클럽: "clubName",
  club: "clubName",
  clubname: "clubName",
  출생연도: "birthYear",
  출생년도: "birthYear",
  생년: "birthYear",
  birthyear: "birthYear",
  관내해당: "isLocal",
  관내: "isLocal",
  관내자격: "isLocal",
  islocal: "isLocal",
  희망부대상: "isHopeEligible",
  희망부: "isHopeEligible",
  ishopeeligible: "isHopeEligible",
  비고: "notes",
  메모: "notes",
  특이사항: "notes",
  notes: "notes",
};

const VALID_LOCAL_DIVISIONS = new Set<string>(
  DIVISION_OPTIONS.map((option) => option.value),
);

const VALID_OPEN_DIVISIONS = new Set<string>(
  OPEN_DIVISION_OPTIONS.map((option) => option.value),
);

const EMPTY_OPEN_DIVISION_TOKENS = new Set([
  "",
  "미등록",
  "없음",
  "선택안함",
  "-",
  "null",
  "none",
]);

const TRUE_TOKENS = new Set([
  "y",
  "yes",
  "예",
  "o",
  "○",
  "true",
  "1",
  "관내",
  "대상",
  "해당",
  "check",
  "checked",
]);

const FALSE_TOKENS = new Set([
  "",
  "n",
  "no",
  "아니오",
  "아니요",
  "x",
  "×",
  "false",
  "0",
  "-",
  "미해당",
  "비대상",
  "관외",
]);

export interface ParsedMemberRaw {
  name: string;
  gender: string;
  division: string;
  openDivision: string;
  clubName: string;
  birthYear: string;
  isLocal: string;
  isHopeEligible: string;
  notes: string;
}

export interface ParsedMemberUploadRow {
  rowNumber: number;
  payload: MemberRequest | null;
  errors: string[];
  warnings: string[];
  isSample: boolean;
  raw: ParsedMemberRaw;
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Y" : "N";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return String(value.getFullYear());
  }
  return String(value).trim();
}

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s*/_\-·]/g, "");
}

export function normalizeGender(raw: string): "M" | "F" | null {
  const token = raw.trim().toLowerCase();
  if (["남", "남자", "남성", "m", "male"].includes(token)) return "M";
  if (["여", "여자", "여성", "f", "female"].includes(token)) return "F";
  return null;
}

export function normalizeLocalDivision(raw: string): string | null {
  const token = raw.trim().replace(/\s+/g, "");
  if (!token) return null;
  const candidate = /^-?\d+$/.test(token) ? `${Number(token)}부` : token;
  if (VALID_LOCAL_DIVISIONS.has(candidate)) return candidate;
  return null;
}

export function normalizeOpenDivision(
  raw: string,
): { valid: boolean; value: string | null } {
  const token = raw.trim().replace(/\s+/g, "");
  if (EMPTY_OPEN_DIVISION_TOKENS.has(token.toLowerCase())) {
    return { valid: true, value: null };
  }
  if (token.toLowerCase() === "ace") {
    return { valid: true, value: "ACE" };
  }
  const candidate = /^\d+$/.test(token) ? `${Number(token)}부` : token;
  if (VALID_OPEN_DIVISIONS.has(candidate)) {
    return { valid: true, value: candidate };
  }
  return { valid: false, value: null };
}

export function normalizeBooleanFlag(
  raw: string,
): { valid: boolean; value: boolean } {
  const token = raw.trim().toLowerCase();
  if (TRUE_TOKENS.has(token)) return { valid: true, value: true };
  if (FALSE_TOKENS.has(token)) return { valid: true, value: false };
  return { valid: false, value: false };
}

function duplicateKey(name: string, clubName: string): string {
  return `${name.trim().toLowerCase()}::${clubName.trim().toLowerCase()}`;
}

export function parseMemberSheetRows(
  rawRows: unknown[][],
  existingMembers: Pick<MemberResponse, "name" | "clubName">[] = [],
  currentYear = new Date().getFullYear(),
): ParsedMemberUploadRow[] {
  const firstNonEmptyIdx = rawRows.findIndex((row) =>
    row.some((cell) => cellToString(cell) !== ""),
  );
  if (firstNonEmptyIdx === -1) return [];

  const headerRow = rawRows[firstNonEmptyIdx].map(cellToString);
  const detectedColumnMap = new Map<number, MemberFieldKey>();
  headerRow.forEach((header, colIdx) => {
    const mapped = HEADER_ALIASES[normalizeHeaderKey(header)];
    if (mapped && !Array.from(detectedColumnMap.values()).includes(mapped)) {
      detectedColumnMap.set(colIdx, mapped);
    }
  });

  const hasHeader =
    detectedColumnMap.size >= 2 &&
    Array.from(detectedColumnMap.values()).includes("name");

  const columnMap = hasHeader
    ? detectedColumnMap
    : new Map<number, MemberFieldKey>(
        DEFAULT_COLUMN_ORDER.map((field, idx) => [idx, field]),
      );

  const dataStartIdx = hasHeader ? firstNonEmptyIdx + 1 : firstNonEmptyIdx;

  const existingKeys = new Set(
    existingMembers.map((member) =>
      duplicateKey(member.name, member.clubName ?? ""),
    ),
  );
  const seenInFile = new Map<string, number>();

  const results: ParsedMemberUploadRow[] = [];

  for (let i = dataStartIdx; i < rawRows.length; i++) {
    const cells = rawRows[i] ?? [];
    if (!cells.some((cell) => cellToString(cell) !== "")) {
      continue;
    }

    const rowNumber = i + 1;
    const raw: ParsedMemberRaw = {
      name: "",
      gender: "",
      division: "",
      openDivision: "",
      clubName: "",
      birthYear: "",
      isLocal: "",
      isHopeEligible: "",
      notes: "",
    };

    columnMap.forEach((field, colIdx) => {
      raw[field] = cellToString(cells[colIdx]);
    });

    const errors: string[] = [];
    const warnings: string[] = [];

    const name = raw.name.trim();
    if (!name) {
      errors.push("이름은 필수 입력 항목입니다.");
    } else if (name.length > 30) {
      errors.push("이름은 30자 이하로 입력해주세요.");
    }

    const gender = normalizeGender(raw.gender);
    if (!gender) {
      errors.push(
        raw.gender
          ? `성별('${raw.gender}')이 올바르지 않습니다. (남/여/M/F)`
          : "성별은 필수 입력 항목입니다. (남/여/M/F)",
      );
    }

    const division = normalizeLocalDivision(raw.division);
    if (!division) {
      errors.push(
        raw.division
          ? `관내부수('${raw.division}')는 -3부~13부만 입력할 수 있습니다.`
          : "관내부수는 필수 입력 항목입니다. (-3부~13부)",
      );
    }

    const openDivisionResult = normalizeOpenDivision(raw.openDivision);
    if (!openDivisionResult.valid) {
      errors.push(
        `오픈부수('${raw.openDivision}')는 ACE, 1부~9부, 희망부 또는 미등록만 가능합니다.`,
      );
    }

    const clubName = raw.clubName.trim();
    if (clubName.length > 50) {
      errors.push("소속 클럽은 50자 이하로 입력해주세요.");
    }

    let birthYear: number | undefined;
    if (raw.birthYear.trim()) {
      const cleaned = raw.birthYear.trim().replace(/년$/, "");
      const parsed = Number(cleaned);
      if (
        !/^\d{4}$/.test(cleaned) ||
        !Number.isInteger(parsed) ||
        parsed < 1900 ||
        parsed > currentYear
      ) {
        errors.push(
          `출생연도('${raw.birthYear}')를 1900~${currentYear} 사이 4자리 숫자로 입력해주세요.`,
        );
      } else {
        birthYear = parsed;
      }
    }

    const localResult = normalizeBooleanFlag(raw.isLocal);
    if (!localResult.valid) {
      errors.push(
        `관내 해당('${raw.isLocal}')은 Y/N 또는 예/아니오로 입력해주세요.`,
      );
    }

    const hopeResult = normalizeBooleanFlag(raw.isHopeEligible);
    if (!hopeResult.valid) {
      errors.push(
        `희망부 대상('${raw.isHopeEligible}')은 Y/N 또는 예/아니오로 입력해주세요.`,
      );
    }

    const notes = raw.notes.trim();
    if (notes.length > 200) {
      errors.push("비고는 200자 이하로 입력해주세요.");
    }

    const isSample = notes.includes("예시 데이터");

    if (name) {
      const key = duplicateKey(name, clubName);
      if (existingKeys.has(key)) {
        warnings.push("기존 등록 선수와 이름·소속이 같습니다.");
      }
      const prevRow = seenInFile.get(key);
      if (prevRow !== undefined) {
        warnings.push(`파일 내 ${prevRow}행과 이름·소속이 중복됩니다.`);
      } else {
        seenInFile.set(key, rowNumber);
      }
    }

    const payload: MemberRequest | null =
      errors.length === 0 && gender && division
        ? {
            name,
            gender,
            division,
            openDivision: openDivisionResult.value,
            clubName: clubName || undefined,
            birthYear,
            isLocal: localResult.value,
            isHopeEligible: hopeResult.value,
            notes: notes || undefined,
          }
        : null;

    results.push({
      rowNumber,
      payload,
      errors,
      warnings,
      isSample,
      raw,
    });
  }

  return results;
}

export async function downloadMemberExcelTemplate(): Promise<void> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");

  const headerStyle = {
    fontWeight: "bold" as const,
    backgroundColor: "#E6F4F1",
    textColor: "#0F3D38",
    align: "center" as const,
    alignVertical: "center" as const,
    borderStyle: "thin" as const,
    borderColor: "#B7DBD4",
    height: 26,
  };

  const sampleStyle = {
    alignVertical: "center" as const,
    borderStyle: "thin" as const,
    borderColor: "#E2E8F0",
    height: 22,
  };

  const memberSheetData = [
    MEMBER_TEMPLATE_HEADERS.map((title) => ({
      ...headerStyle,
      type: String,
      value: title,
    })),
    [
      { ...sampleStyle, type: String, value: "홍길동" },
      { ...sampleStyle, type: String, value: "남" },
      { ...sampleStyle, type: String, value: "5부" },
      { ...sampleStyle, type: String, value: "4부" },
      { ...sampleStyle, type: String, value: "AGOT" },
      { ...sampleStyle, type: Number, value: 1988 },
      { ...sampleStyle, type: String, value: "Y" },
      { ...sampleStyle, type: String, value: "N" },
      { ...sampleStyle, type: String, value: "예시 데이터 (삭제 후 입력)" },
    ],
    [
      { ...sampleStyle, type: String, value: "김영희" },
      { ...sampleStyle, type: String, value: "여" },
      { ...sampleStyle, type: String, value: "10부" },
      { ...sampleStyle, type: String, value: "" },
      { ...sampleStyle, type: String, value: "성산탁구클럽" },
      { ...sampleStyle, type: Number, value: 1995 },
      { ...sampleStyle, type: String, value: "N" },
      { ...sampleStyle, type: String, value: "Y" },
      { ...sampleStyle, type: String, value: "예시 데이터 (삭제 후 입력)" },
    ],
  ];

  const guideSheetData = [
    [
      { ...headerStyle, type: String, value: "항목" },
      { ...headerStyle, type: String, value: "필수 여부" },
      { ...headerStyle, type: String, value: "입력 가능 값 / 안내" },
    ],
    [
      { ...sampleStyle, type: String, value: "이름*" },
      { ...sampleStyle, type: String, value: "필수" },
      { ...sampleStyle, type: String, value: "선수 이름 (최대 30자)" },
    ],
    [
      { ...sampleStyle, type: String, value: "성별*" },
      { ...sampleStyle, type: String, value: "필수" },
      { ...sampleStyle, type: String, value: "남 / 여 (또는 M / F)" },
    ],
    [
      { ...sampleStyle, type: String, value: "관내부수*" },
      { ...sampleStyle, type: String, value: "필수" },
      {
        ...sampleStyle,
        type: String,
        value:
          "-3부, -2부, -1부, 0부, 1부~9부, 10부, 11부, 12부, 13부 (숫자만 입력해도 자동 변환)",
      },
    ],
    [
      { ...sampleStyle, type: String, value: "오픈부수" },
      { ...sampleStyle, type: String, value: "선택" },
      {
        ...sampleStyle,
        type: String,
        value:
          "빈칸/미등록 또는 ACE, 1부~9부, 희망부 (미등록 시 오픈 종목에 관내부수 적용)",
      },
    ],
    [
      { ...sampleStyle, type: String, value: "소속 클럽" },
      { ...sampleStyle, type: String, value: "선택" },
      { ...sampleStyle, type: String, value: "클럽/동호회명 (최대 50자)" },
    ],
    [
      { ...sampleStyle, type: String, value: "출생연도" },
      { ...sampleStyle, type: String, value: "선택" },
      { ...sampleStyle, type: String, value: "4자리 숫자 (예: 1988)" },
    ],
    [
      { ...sampleStyle, type: String, value: "관내 해당" },
      { ...sampleStyle, type: String, value: "선택" },
      {
        ...sampleStyle,
        type: String,
        value: "Y / N (예/아니오 가능, 빈칸은 N)",
      },
    ],
    [
      { ...sampleStyle, type: String, value: "희망부 대상" },
      { ...sampleStyle, type: String, value: "선택" },
      {
        ...sampleStyle,
        type: String,
        value: "Y / N (예/아니오 가능, 빈칸은 N)",
      },
    ],
    [
      { ...sampleStyle, type: String, value: "비고" },
      { ...sampleStyle, type: String, value: "선택" },
      { ...sampleStyle, type: String, value: "특이사항 (최대 200자)" },
    ],
  ];

  await writeXlsxFile([
    {
      sheet: "선수등록",
      data: memberSheetData,
      columns: [
        { width: 14 },
        { width: 10 },
        { width: 13 },
        { width: 13 },
        { width: 18 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 30 },
      ],
      stickyRowsCount: 1,
    },
    {
      sheet: "작성안내",
      data: guideSheetData,
      columns: [{ width: 16 }, { width: 12 }, { width: 62 }],
      stickyRowsCount: 1,
    },
  ]).toFile(MEMBER_EXCEL_FILENAME);
}

export async function parseMemberUploadFile(
  file: File,
  existingMembers: Pick<MemberResponse, "name" | "clubName">[] = [],
): Promise<ParsedMemberUploadRow[]> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    const rows = await readSheet(file, 1);
    return parseMemberSheetRows(rows, existingMembers);
  }

  if (lowerName.endsWith(".csv")) {
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder("utf-8").decode(buffer);
    if (text.includes("\uFFFD")) {
      text = new TextDecoder("euc-kr").decode(buffer);
    }
    const parsedRows = parseCsv(text).map((row) => row.values);
    return parseMemberSheetRows(parsedRows, existingMembers);
  }

  throw new Error(".xlsx 또는 .csv 파일만 업로드할 수 있습니다.");
}

function createdMemberMatchKey(member: {
  name: string;
  clubName?: string | null;
  division: string;
}): string {
  return `${member.name.trim().toLowerCase()}::${(member.clubName ?? "").trim().toLowerCase()}::${member.division.trim()}`;
}

export function mapBulkResponseToRowResults(
  chunkRows: ParsedMemberUploadRow[],
  response: MemberBulkResponse,
): Record<number, MemberBulkRowOutcome> {
  const results: Record<number, MemberBulkRowOutcome> = {};
  const failedIndices = new Set<number>();

  for (const err of response.errors ?? []) {
    const row = chunkRows[err.index];
    if (row) {
      failedIndices.add(err.index);
      results[row.rowNumber] = {
        status: "failed",
        message: err.message || "등록 실패",
      };
    }
  }

  if ((response.skippedCount ?? 0) === 0) {
    chunkRows.forEach((row, index) => {
      if (!failedIndices.has(index)) {
        results[row.rowNumber] = { status: "success" };
      }
    });
    return results;
  }

  const createdCounts = new Map<string, number>();
  for (const member of response.created ?? []) {
    const key = createdMemberMatchKey(member);
    createdCounts.set(key, (createdCounts.get(key) ?? 0) + 1);
  }

  chunkRows.forEach((row, index) => {
    if (failedIndices.has(index)) return;
    const payload = row.payload;
    if (!payload) {
      results[row.rowNumber] = { status: "skipped", message: "중복 선수 건너뜀" };
      return;
    }
    const key = createdMemberMatchKey(payload);
    const remaining = createdCounts.get(key) ?? 0;
    if (remaining > 0) {
      createdCounts.set(key, remaining - 1);
      results[row.rowNumber] = { status: "success" };
    } else {
      results[row.rowNumber] = {
        status: "skipped",
        message: "중복 선수 건너뜀",
      };
    }
  });

  return results;
}
