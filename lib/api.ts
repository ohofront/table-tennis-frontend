import { useAuth } from "@/store/auth";
import type { LoginResponseData, Player, Role, Session } from "./types";
import { parseJwt, type JwtPayload } from "./jwt";
import {
  clearStoredRefreshToken,
  getStoredRefreshToken,
  setStoredRefreshToken,
} from "./token";

export interface ApiMeta {
  page: number;
  size: number;
  total: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: ApiMeta;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}
const origin = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? ""
).replace(/\/$/, "");
export function queryString(
  params: Record<string, string | number | undefined>,
) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  return search.size ? `?${search}` : "";
}
let refreshing: Promise<Session | null> | null = null;
async function decode<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      response.status,
      body?.message ?? body?.error?.message ?? "요청을 처리하지 못했습니다.",
      body?.fieldErrors ?? body?.error?.fieldErrors ?? {},
    );
  return (
    body && Object.prototype.hasOwnProperty.call(body, "data")
      ? body.data
      : body
  ) as T;
}

export function refreshSession() {
  if (!refreshing) {
    const previous = useAuth.getState().session;
    const tokenToRefresh = previous?.refreshToken ?? getStoredRefreshToken();

    const headers: Record<string, string> = {
      ...(tokenToRefresh ? { "Content-Type": "application/json" } : {}),
    };

    refreshing = fetch(`${origin}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers,
      ...(tokenToRefresh
        ? { body: JSON.stringify({ refreshToken: tokenToRefresh }) }
        : {}),
    })
      .then(decode<LoginResponseData | Session>)
      .then(async (result) => {
        const raw =
          (result as { data?: LoginResponseData })?.data ??
          (result as LoginResponseData);
        const accessToken = raw?.accessToken;
        if (!accessToken) throw new Error("인증 응답을 확인해주세요.");

        let user: (Player & { role: Role }) | undefined =
          (raw as Session).user ?? previous?.user;

        if (!user) {
          const payload = parseJwt<JwtPayload>(accessToken);
          const userId = payload?.sub;
          const role: Role = payload?.role === "ADMIN" ? "ADMIN" : "USER";
          if (userId) {
            try {
              const player = await api<Player & { role?: Role }>(
                `/users/${userId}`,
                { headers: { Authorization: `Bearer ${accessToken}` } },
                false,
              );
              const rawPlayer = player as unknown as Record<string, unknown>;
              user = {
                ...player,
                userId: String(rawPlayer.userId ?? userId),
                name:
                  (rawPlayer.realName as string) ||
                  player.name ||
                  payload?.name ||
                  "사용자",
                nickname:
                  (rawPlayer.userName as string) ||
                  player.nickname ||
                  payload?.nickname ||
                  "사용자",
                club: (rawPlayer.clubName as string) || player.club || "",
                phone: (rawPlayer.phoneNumber as string) || player.phone || "",
                gender: (rawPlayer.gender as "M" | "F") || player.gender || "M",
                role: player.role || role,
                totalMatches:
                  typeof rawPlayer.totalMatches === "number"
                    ? rawPlayer.totalMatches
                    : 0,
                winRate:
                  typeof rawPlayer.winRate === "number" ? rawPlayer.winRate : 0,
              };
            } catch {
              user = {
                userId,
                name: payload?.name || "사용자",
                nickname: payload?.nickname || "사용자",
                club: "",
                gender: "M",
                totalMatches: 0,
                winRate: 0,
                role,
              };
            }
          }
        }

        if (!user) throw new Error("인증 응답을 확인해주세요.");

        const nextRefreshToken =
          raw.refreshToken ?? tokenToRefresh ?? previous?.refreshToken;

        const session: Session = {
          accessToken,
          refreshToken: nextRefreshToken,
          user,
        };

        if (nextRefreshToken) {
          setStoredRefreshToken(nextRefreshToken);
        }

        if (useAuth.getState().session === previous)
          useAuth.getState().setSession(session);
        return useAuth.getState().session;
      })
      .catch(() => {
        clearStoredRefreshToken();
        if (useAuth.getState().session === previous)
          useAuth.getState().setSession(null);
        return useAuth.getState().session;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}
async function fetchWithAuth(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<Response> {
  const token = useAuth.getState().session?.accessToken;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${origin}/api/v1${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body && !isFormData
          ? { "Content-Type": "application/json" }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      "서버에 연결할 수 없습니다. API 주소와 백엔드 실행 상태를 확인해주세요.",
    );
  }
  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    if (await refreshSession()) return fetchWithAuth(path, options, false);
  }
  return response;
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const response = await fetchWithAuth(path, options, retry);
  return decode<T>(response);
}
export async function apiEnvelope<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<ApiEnvelope<T>> {
  const response = await fetchWithAuth(path, options, retry);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.message ?? body?.error?.message ?? "요청을 처리하지 못했습니다.",
      body?.fieldErrors ?? body?.error?.fieldErrors ?? {},
    );
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "data")) {
    return body as ApiEnvelope<T>;
  }
  return {
    success: true,
    data: body as T,
  };
}
export async function apiBlob(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<Blob> {
  const response = await fetchWithAuth(path, options, retry);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body?.message ?? body?.error?.message ?? "파일을 다운로드하지 못했습니다.",
      body?.fieldErrors ?? body?.error?.fieldErrors ?? {},
    );
  }
  return response.blob();
}
export async function list<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  type Page = { content: T[]; totalPages?: number; number?: number };
  const body = await api<T[] | Page>(path, { signal });
  if (Array.isArray(body)) return body;
  if (!body || !Array.isArray(body.content))
    throw new ApiError(
      502,
      "목록 응답 형식이 예상과 다릅니다. API 계약을 확인해주세요.",
    );
  const rows = [...body.content];
  if (body.totalPages && body.totalPages > 1) {
    const url = new URL(path, "http://api.local");
    for (let page = (body.number ?? 0) + 1; page < body.totalPages; page++) {
      url.searchParams.set("page", String(page));
      const next = await api<Page>(url.pathname + url.search, { signal });
      if (!Array.isArray(next.content))
        throw new ApiError(502, "페이지 응답 형식이 예상과 다릅니다.");
      rows.push(...next.content);
    }
  }
  return rows;
}
export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
