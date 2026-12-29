"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { loginSchema, profileSchema, signupSchema } from "@/lib/schemas";
import { Field, MutationError, applyErrors } from "@/components/common/Forms";
import { QueryState } from "@/components/common/QueryState";
import { useApi, useList, useWrite } from "@/hooks/useApi";
import { useDebounce } from "@/hooks/useDebounce";
import { processLoginResponse, type LoginResult } from "@/lib/auth";
import { useAuth } from "@/store/auth";
import type { Match, Player, Tournament } from "@/lib/types";
import { safeNext, date, names } from "@/lib/format";
import { normalizeAgotTournament } from "@/lib/agotData";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api, json, queryString } from "@/lib/api";
export function Login() {
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });
  const write = useWrite<LoginResult, z.infer<typeof loginSchema>>(
    "/auth/login",
  );
  return (
    <div className="auth-wrap">
      <p className="eyebrow">WELCOME BACK</p>
      <h1>다시 만나 반가워요.</h1>
      <p className="muted">로그인하고 나의 탁구 기록을 이어가세요.</p>
      <form
        className="panel form-panel"
        onSubmit={form.handleSubmit(async (values) => {
          try {
            const res = await write.mutateAsync(values);
            const session = await processLoginResponse(res);
            client.clear();
            useAuth.getState().setSession(session);
            router.replace(
              safeNext(new URLSearchParams(window.location.search).get("next")),
            );
          } catch (e) {
            applyErrors(e, form.setError);
          }
        })}
      >
        <Field label="이메일" error={form.formState.errors.email?.message}>
          <input
            type="email"
            autoComplete="email"
            {...form.register("email")}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="비밀번호" error={form.formState.errors.password?.message}>
          <input
            type="password"
            autoComplete="current-password"
            {...form.register("password")}
          />
        </Field>
        <MutationError error={write.error} />
        {form.formState.errors.root && (
          <p role="alert" className="alert">
            {form.formState.errors.root.message}
          </p>
        )}
        <button className="button full" disabled={write.isPending}>
          {write.isPending ? "로그인 중…" : "로그인"}
        </button>
        <p className="center muted">
          아직 계정이 없으신가요?{" "}
          <Link className="text-link" href="/signup">
            회원가입
          </Link>
        </p>
      </form>
    </div>
  );
}

function toUserUpdateRequest(values: {
  name: string;
  nickname: string;
  phone?: string;
  birthDate?: string;
  gender?: "M" | "F";
  club?: string;
}) {
  return {
    realName: values.name,
    userName: values.nickname,
    ...(values.phone ? { phoneNumber: values.phone } : {}),
    ...(values.birthDate ? { birthDate: values.birthDate } : {}),
    ...(values.gender ? { gender: values.gender } : {}),
    ...(values.club ? { clubName: values.club } : {}),
  };
}

const fields = [
  { name: "name", label: "실명", type: "text" },
  { name: "nickname", label: "닉네임", type: "text" },
  { name: "email", label: "이메일", type: "email" },
  { name: "phone", label: "연락처", type: "tel" },
  { name: "birthDate", label: "생년월일", type: "date" },
  { name: "club", label: "소속 클럽 (선택)", type: "text" },
] as const;
type EmailCheckResponse = {
  available: boolean;
  message?: string;
};
type EmailCheckState =
  | { status: "idle"; email: string; message?: string }
  | { status: "checking"; email: string; message?: string }
  | { status: "available"; email: string; message: string }
  | { status: "unavailable"; email: string; message: string }
  | { status: "error"; email: string; message: string };

export function Signup({ admin = false }: { admin?: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
  const emailId = useId();
  const [isPending, setIsPending] = useState(false);
  const [submitError, setSubmitError] = useState<Error | null>(null);
  const [emailCheck, setEmailCheck] = useState<EmailCheckState>({
    status: "idle",
    email: "",
  });
  const checkReqIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const form = useForm<z.infer<typeof signupSchema>>({
    resolver: zodResolver(signupSchema),
    defaultValues: { gender: "M", club: "" },
  });

  const watchedEmail = form.watch("email") ?? "";
  const trimmedEmail = watchedEmail.trim();
  const debouncedEmail = useDebounce(trimmedEmail, 400);
  const isEmailVerified =
    emailCheck.status === "available" && emailCheck.email === trimmedEmail;

  const verifyEmail = useCallback(
    async (rawEmail: string, options: { showEmptyError?: boolean } = {}) => {
      const target = rawEmail.trim();
      if (!target) {
        if (options.showEmptyError) {
          form.setError("email", {
            type: "manual",
            message: "이메일을 확인해주세요.",
          });
        }
        return;
      }

      const parsed = profileSchema.shape.email.safeParse(target);
      if (!parsed.success) {
        abortRef.current?.abort();
        checkReqIdRef.current += 1;
        setEmailCheck((prev) =>
          prev.status === "idle" && prev.email === ""
            ? prev
            : { status: "idle", email: "" },
        );
        form.setError("email", {
          type: "manual",
          message: parsed.error.issues[0]?.message ?? "이메일을 확인해주세요.",
        });
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++checkReqIdRef.current;

      setEmailCheck({ status: "checking", email: target });
      form.clearErrors("email");

      try {
        const res = await api<EmailCheckResponse>(
          `/auth/check-email${queryString({ email: target })}`,
          { signal: controller.signal },
        );
        if (reqId !== checkReqIdRef.current) return;

        if (res?.available) {
          form.clearErrors("email");
          setEmailCheck({
            status: "available",
            email: target,
            message: res.message || "사용 가능한 이메일입니다.",
          });
        } else {
          const msg = res?.message || "이미 사용 중인 이메일입니다.";
          setEmailCheck({
            status: "unavailable",
            email: target,
            message: msg,
          });
          form.setError("email", { type: "manual", message: msg });
        }
      } catch (err) {
        if (
          (err as Error)?.name === "AbortError" ||
          reqId !== checkReqIdRef.current
        ) {
          return;
        }
        const msg =
          err instanceof ApiError
            ? err.message
            : "이메일 중복 확인 중 오류가 발생했습니다.";
        setEmailCheck({ status: "error", email: target, message: msg });
        form.setError("email", { type: "server", message: msg });
      }
    },
    [form],
  );

  useEffect(() => {
    if (!debouncedEmail) return;
    if (
      emailCheck.email === debouncedEmail &&
      emailCheck.status !== "idle"
    ) {
      return;
    }
    void verifyEmail(debouncedEmail);
  }, [debouncedEmail, emailCheck.email, emailCheck.status, verifyEmail]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const emailRegister = form.register("email", {
    onChange: (e) => {
      const nextVal = String(e.target.value ?? "").trim();
      if (emailCheck.email !== nextVal) {
        abortRef.current?.abort();
        checkReqIdRef.current += 1;
        setEmailCheck((prev) =>
          prev.status === "idle" && prev.email === ""
            ? prev
            : { status: "idle", email: "" },
        );
        form.clearErrors("email");
      }
    },
    onBlur: (e) => {
      const val = String(e.target.value ?? "").trim();
      if (!val) return;
      if (emailCheck.email === val && emailCheck.status !== "idle") return;
      void verifyEmail(val);
    },
  });

  const emailError = form.formState.errors.email?.message;

  return (
    <div className="auth-wrap wide-auth">
      <p className="eyebrow">JOIN THE GAME</p>
      <h1>{admin ? "선수 신규 등록" : "회원가입"}</h1>
      <p className="muted">프로필을 작성하고 함께 플레이하세요.</p>
      <form
        className="panel form-panel"
        onSubmit={form.handleSubmit(async (values) => {
          if (!isEmailVerified) {
            form.setError("email", {
              type: "manual",
              message: "이메일 중복 확인을 완료해주세요.",
            });
            return;
          }
          setIsPending(true);
          setSubmitError(null);
          try {
            // 1단계: 백엔드 Signup DTO 필수 4개 필드만 전송
            const signupBody = {
              email: values.email.trim(),
              password: values.password,
              userName: values.nickname,
              realName: values.name,
            };
            const signupRes = await api<{
              userId?: number | string;
              userName?: string;
              realName?: string;
            }>("/auth/signup", json("POST", signupBody));

            const profilePayload = toUserUpdateRequest(values);

            if (admin) {
              // 관리자 선수 등록: 기존 관리자 세션 유지하며 대상 선수 프로필 추가 저장
              const targetUserId = signupRes?.userId;
              if (targetUserId) {
                try {
                  await api(
                    `/users/${targetUserId}`,
                    json("PUT", profilePayload),
                  );
                } catch (putErr) {
                  console.warn("선수 프로필 추가 저장 실패 (기본 계정은 생성됨):", putErr);
                }
              }
              client.invalidateQueries();
              router.push("/players");
            } else {
              // 일반 회원가입: 로그인 처리 -> PUT /users/{userId} 프로필 저장 (2단계 흐름)
              try {
                const loginRes = await api<LoginResult>(
                  "/auth/login",
                  json("POST", {
                    email: values.email.trim(),
                    password: values.password,
                  }),
                );
                const session = await processLoginResponse(loginRes);
                client.clear();
                useAuth.getState().setSession(session);

                if (session?.user?.userId) {
                  try {
                    await api(
                      `/users/${session.user.userId}`,
                      json("PUT", profilePayload),
                    );
                    useAuth.getState().setSession({
                      ...session,
                      user: {
                        ...session.user,
                        name: values.name,
                        nickname: values.nickname,
                        phone: values.phone,
                        birthDate: values.birthDate,
                        gender: values.gender,
                        club: values.club,
                      },
                    });
                  } catch (putErr) {
                    console.warn("프로필 추가 정보 저장 실패 (로그인은 완료됨):", putErr);
                  }
                }
                const next = safeNext(
                  new URLSearchParams(window.location.search).get("next"),
                );
                router.replace(next === "/login" ? "/" : next);
              } catch (loginErr) {
                console.error("자동 로그인 처리 실패:", loginErr);
                router.push("/login?registered=1");
              }
            }
          } catch (e) {
            if (e instanceof ApiError && e.status === 409) {
              const conflictMsg = e.message || "이미 사용 중인 이메일입니다.";
              setEmailCheck({
                status: "unavailable",
                email: values.email.trim(),
                message: conflictMsg,
              });
              form.setError("email", {
                type: "server",
                message: conflictMsg,
              });
              setSubmitError(null);
            } else {
              setSubmitError(e as Error);
              applyErrors(e, form.setError);
            }
          } finally {
            setIsPending(false);
          }
        })}
      >
        <div className="form-grid">
          {fields.map((field) =>
            field.name === "email" ? (
              <div className="field" key={field.name}>
                <label htmlFor={emailId}>{field.label}</label>
                <div className="input-action-row">
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="email"
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={
                      emailError
                        ? `${emailId}-error`
                        : isEmailVerified
                          ? `${emailId}-status`
                          : undefined
                    }
                    {...emailRegister}
                  />
                  <button
                    type="button"
                    className="button secondary"
                    disabled={emailCheck.status === "checking"}
                    onClick={() =>
                      void verifyEmail(form.getValues("email") ?? "", {
                        showEmptyError: true,
                      })
                    }
                  >
                    {emailCheck.status === "checking" ? "확인 중…" : "중복 확인"}
                  </button>
                </div>
                {emailError ? (
                  <p id={`${emailId}-error`} className="field-error" role="alert">
                    {emailError}
                  </p>
                ) : isEmailVerified ? (
                  <p id={`${emailId}-status`} className="field-success" role="status">
                    {emailCheck.message}
                  </p>
                ) : emailCheck.status === "checking" ? (
                  <p className="field-hint" role="status">
                    이메일 중복을 확인하고 있습니다…
                  </p>
                ) : null}
              </div>
            ) : (
              <Field
                key={field.name}
                label={field.label}
                error={form.formState.errors[field.name]?.message}
              >
                <input type={field.type} {...form.register(field.name)} />
              </Field>
            ),
          )}
          <Field label="성별">
            <select {...form.register("gender")}>
              <option value="M">남성</option>
              <option value="F">여성</option>
            </select>
          </Field>
          <Field
            label="비밀번호 (8자 이상)"
            error={form.formState.errors.password?.message}
          >
            <input
              type="password"
              autoComplete="new-password"
              {...form.register("password")}
            />
          </Field>
          <Field
            label="비밀번호 확인"
            error={form.formState.errors.confirmPassword?.message}
          >
            <input
              type="password"
              autoComplete="new-password"
              {...form.register("confirmPassword")}
            />
          </Field>
        </div>
        <MutationError error={submitError} />
        <button
          className="button full"
          disabled={isPending || !isEmailVerified}
        >
          {isPending ? "등록 중…" : admin ? "선수 등록" : "가입하기"}
        </button>
      </form>
    </div>
  );
}
export function ProfileEdit({ userId }: { userId: string }) {
  const player = useApi<Player>(`/users/${userId}`);
  return (
    <QueryState
      pending={player.isPending}
      error={player.error}
      retry={() => player.refetch()}
    >
      {player.data && <ProfileForm player={player.data} />}
    </QueryState>
  );
}
function ProfileForm({ player }: { player: Player }) {
  const [saved, setSaved] = useState(false);
  const raw = player as unknown as Record<string, unknown>;
  const normalizedName = (raw.realName as string) || player.name || "";
  const normalizedNickname = (raw.userName as string) || player.nickname || "";
  const normalizedClub = (raw.clubName as string) || player.club || "";
  const normalizedPhone = (raw.phoneNumber as string) || player.phone || "";
  const normalizedGender =
    player.gender || (raw.gender as "M" | "F") || "M";
  const form = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: normalizedName,
      nickname: normalizedNickname,
      email: player.email ?? "",
      phone: normalizedPhone,
      birthDate: player.birthDate ?? "",
      gender: normalizedGender,
      club: normalizedClub,
    },
  });
  const write = useWrite<Player, unknown>(
    `/users/${player.userId}`,
    "PUT",
  );
  return (
    <form
      className="panel form-panel"
      onSubmit={form.handleSubmit(async (values) => {
        setSaved(false);
        try {
          const payload = toUserUpdateRequest(values);
          const result = await write.mutateAsync(payload);
          const session = useAuth.getState().session;
          if (session?.user.userId === player.userId)
            useAuth
              .getState()
              .setSession({
                ...session,
                user: {
                  ...session.user,
                  ...values,
                  ...(result as unknown as Record<string, unknown>),
                  role: session.user.role,
                },
              });
          setSaved(true);
        } catch (e) {
          applyErrors(e, form.setError);
        }
      })}
    >
      <h2>프로필 수정</h2>
      <div className="form-grid">
        {fields.map((field) => (
          <Field
            key={field.name}
            label={field.label}
            error={form.formState.errors[field.name]?.message}
          >
            <input type={field.type} {...form.register(field.name)} />
          </Field>
        ))}
        <Field label="성별">
          <select {...form.register("gender")}>
            <option value="M">남성</option>
            <option value="F">여성</option>
          </select>
        </Field>
      </div>
      <MutationError error={write.error} />
      {saved && (
        <p className="info" role="status">
          프로필을 저장했습니다.
        </p>
      )}
      <div className="actions">
        <button className="button" disabled={write.isPending}>
          {write.isPending ? "저장 중…" : "변경사항 저장"}
        </button>
      </div>
    </form>
  );
}
export function MyPage() {
  const session = useAuth((s) => s.session)!;
  const matches = useList<Match>(`/players/${session.user.userId}/matches`);
  const tournaments = useList<Tournament>("/tournaments");
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MY PLAYBOOK</p>
          <h1>마이페이지</h1>
          <p>{session.user.name}님의 경기 기록과 프로필을 관리하세요.</p>
        </div>
      </div>
      <ProfileEdit userId={session.user.userId} />
      <section className="panel">
        <div className="panel-heading">
          <h2>최근 참가 경기</h2>
        </div>
        <QueryState
          pending={matches.isPending}
          error={matches.error}
          empty={!matches.data?.length}
          retry={() => matches.refetch()}
        >
          {matches.data?.map((m) => (
            <Link
              className="match-row"
              href={`/matches/${m.matchId}`}
              key={m.matchId}
            >
              <span>{date(m.scheduledAt)}</span>
              <strong>
                {names(m.sideA)} vs {names(m.sideB)}
              </strong>
              <span>
                {m.sideAWins} : {m.sideBWins}
              </span>
            </Link>
          ))}
        </QueryState>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <h2>최근 참가 대회</h2>
        </div>
        <QueryState
          pending={tournaments.isPending}
          error={tournaments.error}
          empty={!tournaments.data?.length}
          retry={() => tournaments.refetch()}
        >
          {tournaments.data?.map((rawTournament) => {
            const t = normalizeAgotTournament(rawTournament);
            return (
              <Link
                className="match-row"
                href={`/tournaments/${t.year}/${t.tournamentId}`}
                key={t.key}
              >
                {t.name}
                <span>{date(t.startDate)}</span>
              </Link>
            );
          })}
        </QueryState>
      </section>
    </>
  );
}
