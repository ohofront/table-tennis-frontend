import type { Metadata } from "next";
import { Providers } from "./providers";
import { Shell } from "@/components/common/Shell";
import "@/styles/globals.css";
export const metadata: Metadata = {
  title: { default: "AGOT PING PONG | 탁구대회 통합 운영 시스템", template: "%s | AGOT PING PONG" },
  description: "대회 준비부터 조 편성, 경기 기록, 순위 및 입상자 관리까지.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        <a href="#main" className="skip-link">
          본문으로 건너뛰기
        </a>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
