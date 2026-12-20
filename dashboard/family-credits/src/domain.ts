import type { Snapshot } from "./types";
export function localDay(value: string | number) {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Adelaide",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  return ["year", "month", "day"]
    .map((type) => parts.find((p) => p.type === type)?.value ?? "")
    .join("-");
}
export const money = (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`;
export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "Australia/Adelaide",
  }).format(new Date(value.includes("T") ? value : value + "T12:00:00+10:30"));
export function earningRoom(s: Snapshot, memberId: string) {
  const a = s.accounts.find((x) => x.member_id === memberId);
  const earned = s.ledger
    .filter(
      (x) =>
        x.member_id === memberId &&
        x.local_day === s.today &&
        x.amount > 0 &&
        x.kind !== "introductory",
    )
    .reduce((sum, x) => sum + x.amount, 0);
  return Math.max(
    0,
    Math.min(
      s.rules.daily_earning_limit - earned,
      s.rules.max_balance - (a?.balance ?? 0),
    ),
  );
}
export function countdown(endsAt: string, now: number) {
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - now) / 1000));
}
export function hasDailyApproval(s: Snapshot, memberId: string) {
  if (Array.isArray(s.daily_approvals))
    return s.daily_approvals.includes(memberId);
  return s.audit.some(
    (x) =>
      x.subject_id === memberId &&
      x.action === "daily_approved" &&
      localDay(x.created_at) === s.today,
  );
}
export function eligibility(
  s: Snapshot,
  memberId: string,
  now = Date.now(),
): string {
  if (s.restrictions.some((x) => x.member_id === memberId))
    return "Gaming is paused. Ask a grown-up for help.";
  if (!hasDailyApproval(s, memberId))
    return "Waiting for a grown-up to approve today’s chores.";
  const day = new Date(s.today + "T12:00:00Z").getUTCDay() || 7;
  if (
    s.rules.free_days.includes(day) ||
    s.exceptions.some(
      (x) => x.local_day === s.today && x.day_type === "no_gaming",
    )
  )
    return "No gaming today. Keep your credits for another day.";
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Australia/Adelaide",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  if (
    time < s.rules.window_start.slice(0, 5) ||
    time >= s.rules.window_end.slice(0, 5)
  )
    return `Play time is ${clockLabel(s.rules.window_start)}–${clockLabel(s.rules.window_end)}. Keep your credits until then.`;
  return "Chores approved! Ask a grown-up for gaming time.";
}

export function clockLabel(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}${minute ? ":" + String(minute).padStart(2, "0") : ""}${hour >= 12 ? "pm" : "am"}`;
}
