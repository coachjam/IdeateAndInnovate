export const TYPE_LABEL: Record<string, string> = { WEBINAR: "Webinar", WORKSHOP: "Workshop", COURSE: "Course", CHALLENGE: "Challenge", TRAINING: "Training", COMMUNITY_INITIATIVE: "Community", OTHER: "Program" };
export const STATUS_LABEL: Record<string, string> = { UPCOMING: "Upcoming", ONGOING: "Live now", COMPLETED: "Completed" };
export const STATUS_STYLE: Record<string, string> = {
  UPCOMING: "border-[#051E6A]/25 bg-white/80 text-[#020C32] dark:border-[#CEDAFF]/35 dark:bg-[#CEDAFF]/14 dark:text-[#F2F5FF]",
  ONGOING: "ii-status-success",
  COMPLETED: "ii-status-neutral",
};

export function formatWhen(date: Date | string | null | undefined) {
  if (!date) return "Date to be announced";
  return new Date(date).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}
export const formatDuration = (minutes: number | null | undefined) => !minutes ? null : minutes % 60 === 0 ? `${minutes / 60} hr` : minutes > 60 ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min` : `${minutes} min`;
export const lines = (text: string | null | undefined) => (text ?? "").split("\n").map(l => l.trim()).filter(Boolean);
