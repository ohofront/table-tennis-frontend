import { Suspense } from "react";
import { AgotTournaments } from "@/components/agot/AgotTournaments";

export default function TournamentsPage() {
  return (
    <Suspense fallback={<div className="empty">대회 목록을 불러오는 중입니다…</div>}>
      <AgotTournaments />
    </Suspense>
  );
}
