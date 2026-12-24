import {
  api,
  apiBlob,
  apiEnvelope,
  ApiError,
  json,
  queryString,
  type ApiMeta,
} from "./api";

export interface ClubResponse {
  clubId: number;
  name: string;
  region: string | null;
  representativeName: string | null;
  contact: string | null;
  memberCount: number;
  establishedDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClubRequest {
  name: string;
  region?: string | null;
  representativeName?: string | null;
  contact?: string | null;
  memberCount?: number;
  establishedDate?: string | null;
}

export type ClubPatchRequest = Partial<ClubRequest>;

export interface ClubUploadError {
  rowNumber: number;
  clubName: string | null;
  message: string;
}

export interface ClubUploadResponse {
  totalCount: number;
  successCount: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  errors: ClubUploadError[];
}

export type ClubUploadDuplicatePolicy = "UPSERT" | "SKIP" | "FAIL";

export interface ClubListParams {
  keyword?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export interface ClubListResult {
  items: ClubResponse[];
  meta: ApiMeta;
}

export const CLUB_DEFAULT_PAGE_SIZE = 50;
export const CLUB_DEFAULT_SORT = "name,asc";

export async function fetchClubs(
  params: ClubListParams = {},
  signal?: AbortSignal,
): Promise<ClubListResult> {
  const page = params.page ?? 0;
  const size = params.size ?? CLUB_DEFAULT_PAGE_SIZE;
  const sort = params.sort ?? CLUB_DEFAULT_SORT;
  const keyword = params.keyword?.trim() || undefined;

  const qs = queryString({
    keyword,
    page,
    size,
    sort,
  });

  const envelope = await apiEnvelope<ClubResponse[]>(`/clubs${qs}`, { signal });
  const items = Array.isArray(envelope.data) ? envelope.data : [];
  const meta: ApiMeta = {
    page: envelope.meta?.page ?? page,
    size: envelope.meta?.size ?? size,
    total: envelope.meta?.total ?? items.length,
  };

  return { items, meta };
}

export async function fetchClub(clubId: number): Promise<ClubResponse> {
  return api<ClubResponse>(`/clubs/${clubId}`);
}

export async function createClub(payload: ClubRequest): Promise<ClubResponse> {
  return api<ClubResponse>("/clubs", json("POST", payload));
}

export async function updateClub(
  clubId: number,
  payload: ClubRequest,
): Promise<ClubResponse> {
  return api<ClubResponse>(`/clubs/${clubId}`, json("PUT", payload));
}

export async function patchClub(
  clubId: number,
  payload: ClubPatchRequest,
): Promise<ClubResponse> {
  return api<ClubResponse>(`/clubs/${clubId}`, json("PATCH", payload));
}

export async function deleteClub(clubId: number): Promise<void> {
  await api<void>(`/clubs/${clubId}`, json("DELETE"));
}

export async function exportClubsCsv(params: {
  keyword?: string;
  sort?: string;
}): Promise<Blob> {
  const qs = queryString({
    keyword: params.keyword?.trim() || undefined,
    sort: params.sort ?? CLUB_DEFAULT_SORT,
  });
  return apiBlob(`/clubs/export${qs}`, { method: "GET" });
}

export async function downloadClubsTemplateCsv(): Promise<Blob> {
  return apiBlob("/clubs/template", { method: "GET" });
}

export async function uploadClubsCsv(
  file: File,
  onDuplicate: ClubUploadDuplicatePolicy = "UPSERT",
): Promise<ClubUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const qs = queryString({ onDuplicate });
  return api<ClubUploadResponse>(`/clubs/upload${qs}`, {
    method: "POST",
    body: formData,
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatClubApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const fieldDetails = Object.values(err.fieldErrors ?? {}).filter(Boolean);
    const detailSuffix =
      fieldDetails.length > 0 ? ` (${fieldDetails.join(", ")})` : "";

    if (err.message && err.message !== "요청을 처리하지 못했습니다.") {
      return `${err.message}${detailSuffix}`;
    }

    switch (err.status) {
      case 400:
        return `입력값 또는 CSV 형식이 올바르지 않습니다.${detailSuffix}`;
      case 401:
        return "로그인이 필요하거나 인증이 만료되었습니다. 다시 로그인해주세요.";
      case 403:
        return "관리자(ADMIN) 권한이 필요합니다.";
      case 404:
        return "요청한 클럽/동호회/단체 정보를 찾을 수 없습니다.";
      case 409:
        return "이미 등록된 클럽/동호회/단체명입니다.";
      default:
        return `${err.message || fallback}${detailSuffix}`;
    }
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}
