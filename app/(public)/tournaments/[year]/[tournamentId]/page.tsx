import { Suspense } from "react";
import { TournamentDetail } from "@/components/screens/Tournaments";

export default function Page({
  params,
}: {
  params: { year: string; tournamentId: string };
}) {
  return (
    <Suspense fallback={<p className="empty">대회 정보를 불러오는 중...</p>}>
      <TournamentDetail year={params.year} id={params.tournamentId} />
    </Suspense>
  );
}
