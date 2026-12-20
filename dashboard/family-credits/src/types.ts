export interface Member {
  id: string;
  display_name: string;
  role: "parent" | "child";
  user_id?: string | null;
  linked?: boolean;
}
export interface Account {
  member_id: string;
  balance: number;
  reserved: number;
}
export interface Rules {
  name: string;
  max_balance: number;
  daily_earning_limit: number;
  bonus_daily_limit: number;
  daily_reward: number;
  credit_minutes: number;
  school_limit: number;
  weekend_limit: number;
  holiday_limit: number;
  session_limit: number;
  break_minutes: number;
  free_days: number[];
  window_start: string;
  window_end: string;
}
export interface Task {
  id: string;
  title: string;
  category: string;
}
export interface Completion {
  member_id: string;
  responsibility_id: string;
  status: string;
}
export interface Job {
  id: string;
  title: string;
  description: string;
  credits: number;
  duration: number;
  supervision: boolean;
  preapproval: boolean;
  frequency_days: number;
}
export interface Run {
  id: string;
  member_id: string;
  job_id: string;
  title: string;
  credits: number;
  status: string;
  local_day: string;
  decision_note: string;
}
export interface Reward {
  id: string;
  title: string;
  cost: number;
}
export interface Redemption extends Reward {
  reward_id: string;
  member_id: string;
  status: string;
}
export interface Platform {
  id: string;
  title: string;
  shared_console: boolean;
}
export interface Session {
  id: string;
  platform_id: string;
  duration: number;
  status: string;
  started_at: string | null;
  ends_at: string | null;
  local_day: string;
}
export interface Ledger {
  id: string;
  member_id: string;
  amount: number;
  reason: string;
  kind: string;
  local_day: string;
  created_at: string;
}
export interface Audit {
  id: number;
  subject_id: string;
  action: string;
  created_at: string;
}
export interface Snapshot {
  daily_approvals?: string[];
  needs_onboarding?: boolean;
  needs_profile?: boolean;
  needs_pair?: boolean;
  device?: boolean;
  profiles: Member[];
  parents: Member[];
  parent_until?: string | null;
  devices?: { id: string; created_at: string }[];
  me: Member;
  rules: Rules;
  today: string;
  server_now: string;
  members: Member[];
  accounts: Account[];
  tasks: Task[];
  completions: Completion[];
  jobs: Job[];
  job_runs: Run[];
  rewards: Reward[];
  redemptions: Redemption[];
  platforms: Platform[];
  sessions: Session[];
  session_members: { session_id: string; member_id: string }[];
  restrictions: { id: string; member_id: string; explanation: string }[];
  exceptions: { local_day: string; day_type: string }[];
  ledger: Ledger[];
  audit: Audit[];
}
