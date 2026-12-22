import type { Status } from "@/lib/types";
const labels: Record<Status, string> = {
  SCHEDULED: "대기",
  CALLED: "호출",
  IN_PROGRESS: "진행 중",
  COMPLETED: "종료",
  CANCELLED: "취소",
  WALKOVER: "기권/몰수",
};
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`badge status-${status}`}>{labels[status] ?? status}</span>
  );
}
