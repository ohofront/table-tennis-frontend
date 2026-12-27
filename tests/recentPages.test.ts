import { describe, expect, it } from "vitest";
import { recentPages } from "@/lib/recentPages";

describe("최근 화면", () => {
  const saved = ["/players", "/entries", "/", "/draws", "/clubs"];
  it("현재 화면 포함 최대 다섯 개를 최신순으로 유지한다", () => {
    expect(recentPages("/criteria", saved, false)).toEqual([
      "/criteria",
      "/players",
      "/entries",
      "/",
      "/draws",
    ]);
  });
  it("다시 방문한 화면은 중복 없이 맨 앞으로 이동한다", () => {
    expect(recentPages("/draws", saved, false)).toEqual([
      "/draws",
      "/players",
      "/entries",
      "/",
      "/clubs",
    ]);
  });
  it("잘못된 저장값과 권한이 없는 경로를 제외한다", () => {
    expect(
      recentPages("/", ["/users", "/login", "//example.com", null], false),
    ).toEqual(["/"]);
    expect(recentPages("/", ["/users"], true)).toEqual(["/", "/users"]);
    expect(recentPages("/", {}, true)).toEqual(["/"]);
  });
});
