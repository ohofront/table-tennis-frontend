import { TournamentBasicForm } from "@/components/screens/tournament/TournamentBasicForm";

export default function NewTournamentPage() {
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">대회운영 &gt; 대회 기본정보 등록</p>
          <h1>신규 대회 등록</h1>
          <p>대회의 기본정보와 운영 기본값을 등록합니다.</p>
        </div>
      </div>
      <TournamentBasicForm mode="create" />
    </>
  );
}
