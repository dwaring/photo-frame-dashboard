import React, {
  useCallback,
  useEffect,
  useState,
  useRef,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Coins,
  Gamepad2,
  Gift,
  Leaf,
  Home,
  ClipboardList,
  Clock,
  Settings,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ChevronRight,
  Heart,
  Plus,
} from "lucide-react";
import type {
  Session as AuthSession,
  SupabaseClient,
} from "@supabase/supabase-js";
import { getSupabase } from "../../js/lib/supabase.js";
import type { Snapshot, Member, Rules, Session } from "./types";
import {
  money,
  dateLabel,
  earningRoom,
  countdown,
  eligibility,
  hasDailyApproval,
  clockLabel,
} from "./domain";
const LazyChoreApproval = lazy(() =>
  import("./chores").then((module) => ({ default: module.ChoreApproval })),
);
const LazyRequiredChoresSettings = lazy(() =>
  import("./chores").then((module) => ({
    default: module.RequiredChoresSettings,
  })),
);
function ChoreApproval(props: React.ComponentProps<typeof LazyChoreApproval>) {
  return (
    <Suspense
      fallback={
        <section className="card" role="status">
          Opening chore approval…
        </section>
      }
    >
      <LazyChoreApproval {...props} />
    </Suspense>
  );
}
function RequiredChoresSettings() {
  return (
    <Suspense
      fallback={
        <section className="card" role="status">
          Opening required chores…
        </section>
      }
    >
      <LazyRequiredChoresSettings />
    </Suspense>
  );
}
import { profileStyle } from "./presentation";
import "./style.css";

// Email confirmation briefly returns to this isolated entry so Supabase can
// consume the callback, then rejoins the existing kiosk dashboard shell.
const emailConfirmationCallback =
  /(?:access_token=|code=)/.test(location.hash + location.search) &&
  !/type=recovery/.test(location.hash + location.search);
let client: SupabaseClient | null = null;
try {
  client = getSupabase();
} catch {
  /* Configuration is reported by the setup screen. */
}
const sb = client;
type Payload = Record<string, unknown>;
type Act = (op: string, p?: Payload) => Promise<Payload | undefined>;
function openChores() {
  if (window.parent !== window) {
    window.parent.postMessage(
      { type: "family-credits-navigate", view: "tasks" },
      location.origin,
    );
  } else location.assign("/#tasks");
}
function ChoresLink({ parent = false }: { parent?: boolean }) {
  return (
    <section className="card chores-link">
      <span className="eyebrow">ONE CHECKLIST FOR YOUR FAMILY</span>
      <h2>
        <ClipboardList /> Everyday chores
      </h2>
      <p>
        Your morning, afternoon and evening routines live in Chores. Tick them
        off there once.
      </p>
      <div className="actions">
        <Button secondary onClick={openChores}>
          Open Chores <ChevronRight size={16} />
        </Button>
      </div>
      {parent && (
        <p className="muted">
          Manage everyday responsibilities and their schedules in Chores. Extra
          jobs here are optional contributions that can earn credits.
        </p>
      )}
    </section>
  );
}
const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function errorText(error: unknown) {
  const e = error as { code?: string; message?: string };
  if (e.code === "P0002" || e.code === "22P02")
    return "That code or item could not be found. Please check and try again.";
  if (e.code === "23505")
    return "That request has already been saved. Refresh to see its latest state.";
  if (e.code === "PGRST202" || e.code === "42883")
    return "Family Credits needs its workflow migration. The database foundation is connected; the new workflows have not been deployed yet.";
  if (e.message?.includes("Failed to fetch"))
    return "Could not connect. Check your Wi-Fi and try again.";
  return e.message ?? "Something did not save. Please try again.";
}
function Button({
  children,
  onClick,
  disabled = false,
  secondary = false,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { secondary?: boolean }) {
  return (
    <button
      {...rest}
      type={rest.type ?? "button"}
      disabled={disabled}
      className={secondary ? "button secondary" : "button"}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      {label}
      <input {...props} />
    </label>
  );
}
function PinField({
  label,
  autoComplete = "off",
}: {
  label: string;
  autoComplete?: string;
}) {
  const validate = (input: HTMLInputElement) => {
    input.value = input.value.replace(/[^0-9]/g, "").slice(0, 6);
    input.setCustomValidity(
      input.value.length === 6 ? "" : "Enter exactly 6 numbers.",
    );
  };
  return (
    <Field
      label={label}
      name="pin"
      type="password"
      inputMode="numeric"
      pattern="[0-9]*"
      minLength={6}
      maxLength={6}
      required
      autoComplete={autoComplete}
      autoCapitalize="none"
      spellCheck={false}
      title="Enter exactly 6 numbers"
      enterKeyHint="done"
      onInput={(e) => validate(e.currentTarget)}
      onPaste={(e) => {
        e.preventDefault();
        const input = e.currentTarget;
        const digits = e.clipboardData.getData("text").replace(/[^0-9]/g, "");
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        input.value = (
          input.value.slice(0, start) +
          digits +
          input.value.slice(end)
        ).slice(0, 6);
        validate(input);
        const cursor = Math.min(start + digits.length, input.value.length);
        input.setSelectionRange(cursor, cursor);
      }}
    />
  );
}
function Auth({ notice }: { notice: string }) {
  const [mode, setMode] = useState<"login" | "signup" | "reset">("signup");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(notice);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    setMessage("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    try {
      if (mode === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/family-credits/",
        });
        if (error) throw error;
        setMessage(
          "If that address has an account, a password-reset email is on its way.",
        );
      } else if (mode === "signup") {
        const { error } = await sb.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: location.origin + "/family-credits/" },
        });
        if (error) throw error;
        setMessage("Check your email to confirm your account, then sign in.");
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="welcome">
        <span className="brand">
          <Leaf /> FAMILY CREDITS
        </span>
        <h1>
          Little contributions.
          <br />
          Meaningful choices.
        </h1>
        <p>Responsibilities first. Earn, save and choose.</p>
        <div className="welcome-illustration">
          <div className="coin-orbit">
            <Coins size={64} />
          </div>
          <span>
            <Heart /> More room for family time
          </span>
        </div>
        <p>
          Gaming is a privilege. Everyday kindness, affection and family time
          are always free.
        </p>
      </section>
      <section className="auth-card">
        <span className="eyebrow">YOUR FAMILY, TOGETHER</span>
        <h2>
          {mode === "signup"
            ? "Create parent access"
            : mode === "reset"
              ? "Reset your password"
              : "Parent setup"}
        </h2>
        <p>
          {mode === "signup"
            ? "One-time setup: use your email and choose a new password for Family Credits. This is separate from your Supabase login. The children will just tap their names."
            : "Sign in with your Family Credits parent access. Children do not need accounts or passwords."}
        </p>
        <details className="kids-access-help">
          <summary>How do the kids get in?</summary>
          <p>
            They don’t sign in. A parent sets up the family once, saves the
            parent PINs in Settings, then chooses “Connect dashboard & open
            kids’ profiles”. The connected dashboard remembers its access and
            opens the children’s names. If you sign out before connecting it,
            sign in again to finish that step.
          </p>
        </details>
        {!sb ? (
          <p role="alert">
            Add the public Supabase connection values to the local environment
            to continue.
          </p>
        ) : (
          <form onSubmit={submit}>
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            {mode !== "reset" && (
              <Field
                label="Password"
                name="password"
                type="password"
                minLength={8}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                required
              />
            )}
            <Button type="submit" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "signup"
                  ? "Create parent access"
                  : mode === "reset"
                    ? "Send reset email"
                    : "Sign in"}
              <ChevronRight size={18} />
            </Button>
          </form>
        )}
        {message && (
          <p role="status" className="notice">
            {message}
          </p>
        )}
        <div className="auth-options">
          <button
            onClick={() => {
              setMode(mode === "signup" ? "login" : "signup");
              setMessage("");
            }}
          >
            {mode === "signup"
              ? "Already set up? Sign in"
              : "First time? Create parent access"}
          </button>
          <button
            onClick={() => {
              setMode(mode === "reset" ? "login" : "reset");
              setMessage("");
            }}
          >
            {mode === "reset" ? "Back to sign in" : "Forgot password?"}
          </button>
        </div>
        <a href="/#home" target="_top">
          Back to Home HQ
        </a>
      </section>
    </main>
  );
}
function Onboarding({ act, busy }: { act: Act; busy: boolean }) {
  return (
    <main className="narrow">
      <span className="brand">
        <Leaf /> FAMILY CREDITS
      </span>
      <h1>A fresh start for your family.</h1>
      <p>
        Start with achievable responsibilities, gentle limits and choices worth
        saving for. You can adjust these later.
      </p>
      <section className="card">
        <h2>Create your household</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("onboard", {
              household: f.get("household"),
              parent: f.get("parent"),
              other_parent: f.get("other_parent"),
              children: [f.get("child1"), f.get("child2")].filter(Boolean),
              introductory: f.get("introductory") === "on",
            });
          }}
        >
          <Field
            label="Household name"
            name="household"
            defaultValue="Our family"
            required
            maxLength={100}
          />
          <div className="form-grid">
            <Field
              label="Your name"
              name="parent"
              defaultValue="Darren"
              required
            />
            <Field
              label="Other parent"
              name="other_parent"
              defaultValue="Nadine"
              required
            />
            <Field
              label="First child"
              name="child1"
              defaultValue="Frankie"
              required
            />
            <Field
              label="Second child (optional)"
              name="child2"
              defaultValue="Harvey"
            />
          </div>
          <label className="check-label">
            <input type="checkbox" name="introductory" /> Give each child three
            welcome credits
          </label>
          <p className="muted">
            Starts with a bank cap of 8, up to 3 credits earned each day, 15
            minutes per gaming credit, and Monday and Thursday gaming-free. Only
            PlayStation 5 is visible initially.
          </p>
          <Button type="submit" disabled={busy}>
            Create household
          </Button>
        </form>
      </section>
      <section className="card">
        <h2>Have an invitation?</h2>
        <p>
          For the second parent: sign in to your own parent account once, then
          enter your invitation code. Children do not need an invitation or
          account.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act("join", {
              code: new FormData(e.currentTarget).get("code"),
            });
          }}
        >
          <Field label="Invitation code" name="code" required />
          <Button type="submit" secondary disabled={busy}>
            Join household
          </Button>
        </form>
      </section>
    </main>
  );
}
function Timer({
  session,
  serverNow,
}: {
  session: Session;
  serverNow: string;
}) {
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => {
    const base = new Date(serverNow).getTime(),
      start = Date.now();
    setNow(base);
    const id = setInterval(() => setNow(base + Date.now() - start), 1000);
    return () => clearInterval(id);
  }, [serverNow]);
  const seconds = session.ends_at ? countdown(session.ends_at, now) : 0;
  return (
    <span className="timer" role="timer" aria-label="Session time remaining">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      <small>
        {seconds === 0 ? "Time to finish — ask a parent" : "remaining"}
      </small>
    </span>
  );
}
function Gaming({
  s,
  member,
  act,
  busy,
  parent,
  onToday,
}: {
  s: Snapshot;
  member: Member;
  act: Act;
  busy: boolean;
  parent: boolean;
  onToday?: () => void;
}) {
  const mySessions = s.sessions.filter((x) =>
    s.session_members.some(
      (sm) => sm.session_id === x.id && sm.member_id === member.id,
    ),
  );
  const [platform, setPlatform] = useState("");
  const [selectedDuration, setDuration] = useState(15);
  const duration = Math.min(
    selectedDuration,
    s.rules.session_limit >= 30 ? 30 : 15,
  );
  const chosenPlatform = s.platforms.some((p) => p.id === platform)
    ? platform
    : (s.platforms[0]?.id ?? "");
  const account = s.accounts.find((a) => a.member_id === member.id);
  const available = (account?.balance ?? 0) - (account?.reserved ?? 0);
  return (
    <>
      <section className="card gaming-card">
        {parent && (
          <span className="eyebrow">A LITTLE PLAY, A GOOD BALANCE</span>
        )}
        <h2>
          <Gamepad2 /> Gaming time
        </h2>
        <p role="status">{eligibility(s, member.id)}</p>
        {!parent && !hasDailyApproval(s, member.id) && onToday && (
          <Button secondary onClick={onToday}>
            Check my chores
          </Button>
        )}
        <p className="muted">
          {parent
            ? `${s.rules.window_start.slice(0, 5)}–${s.rules.window_end.slice(0, 5)} Adelaide · ${s.rules.session_limit} minutes per session · ${s.rules.break_minutes}-minute breaks`
            : `Play time: ${clockLabel(s.rules.window_start)}–${clockLabel(s.rules.window_end)} · You have ${money(available)}`}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("request_session", {
              member_id: member.id,
              id: chosenPlatform,
              duration,
              other_member_id: f.get("other") || null,
            });
          }}
        >
          <div className="gaming-form-grid">
            <div
              className="gaming-choices"
              role="group"
              aria-label="What do you want to play?"
            >
              <h3>What do you want to play?</h3>
              <div className="choice-buttons">
                {s.platforms.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    disabled={busy}
                    aria-pressed={chosenPlatform === p.id}
                    onClick={() => setPlatform(p.id)}
                  >
                    {p.title}
                  </button>
                ))}
              </div>
            </div>
            <div className="gaming-choices" role="group" aria-label="How long?">
              <h3>How long?</h3>
              <div className="choice-buttons">
                {[15, 30]
                  .filter((n) => n <= s.rules.session_limit)
                  .map((n) => (
                    <button
                      type="button"
                      key={n}
                      disabled={busy}
                      aria-pressed={duration === n}
                      onClick={() => setDuration(n)}
                    >
                      {n} minutes <small>{money(n / 15)}</small>
                    </button>
                  ))}
              </div>
            </div>
            {parent && (
              <label className="field">
                Play together?
                <select name="other">
                  <option value="">Solo session</option>
                  {s.members
                    .filter((m) => m.role === "child" && m.id !== member.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        With {m.display_name}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          <Button
            type="submit"
            disabled={
              busy ||
              available < duration / 15 ||
              !s.platforms.length ||
              !hasDailyApproval(s, member.id)
            }
          >
            {busy ? "Sending…" : "Ask to play"}
          </Button>
        </form>
        <p className="muted">
          {parent
            ? "A parent must approve and grant console time in the console’s controls."
            : "Ask first. Wait for a grown-up to say you can start."}
        </p>
        {available < duration / 15 && (
          <p role="status">
            You need {money(duration / 15 - available)} more for this play time.
          </p>
        )}
        {!s.platforms.length && <p>Ask a grown-up to add your game console.</p>}
      </section>
      {mySessions
        .filter(
          (x) =>
            parent || ["requested", "approved", "running"].includes(x.status),
        )
        .slice(0, 8)
        .map((x) => (
          <section className="card session" key={x.id}>
            <div>
              <span className="badge">
                {parent
                  ? x.status.replace("_", " ")
                  : x.status === "requested"
                    ? "Waiting for a grown-up"
                    : x.status === "approved"
                      ? "Ready — ask a grown-up to start"
                      : "Playing now"}
              </span>
              <h3>
                {s.platforms.find((p) => p.id === x.platform_id)?.title ??
                  "Gaming"}{" "}
                · {x.duration} minutes
              </h3>
              <p>
                {dateLabel(x.local_day)} · {money(x.duration / 15)} per child
              </p>
            </div>
            {x.status === "running" && (
              <Timer session={x} serverNow={s.server_now} />
            )}
            <div className="actions">
              {x.status === "requested" && parent && (
                <>
                  <Button
                    disabled={busy}
                    onClick={() => void act("approve_session", { id: x.id })}
                  >
                    Approve & reserve
                  </Button>
                  <Button
                    secondary
                    disabled={busy}
                    onClick={() => void act("decline_session", { id: x.id })}
                  >
                    Decline
                  </Button>
                </>
              )}
              {x.status === "approved" && parent && (
                <>
                  <p className="console-note">
                    {s.platforms.find((p) => p.id === x.platform_id)
                      ?.shared_console
                      ? `Grant ${x.duration} minutes of console time in the official parental controls, once for the whole session.`
                      : `Grant each participating child ${x.duration} minutes in the official parental controls.`}{" "}
                    Then start the timer.
                  </p>
                  <Button
                    disabled={busy}
                    onClick={() => void act("start_session", { id: x.id })}
                  >
                    Console ready · start
                  </Button>
                </>
              )}
              {["requested", "approved"].includes(x.status) && (
                <Button
                  secondary
                  disabled={busy}
                  onClick={() => void act("cancel_session", { id: x.id })}
                >
                  Cancel request
                </Button>
              )}
              {x.status === "running" && parent && (
                <Button
                  disabled={busy}
                  onClick={() => void act("finish_session", { id: x.id })}
                >
                  End session · no refund
                </Button>
              )}
            </div>
          </section>
        ))}
    </>
  );
}
function RulesForm({ s, act, busy }: { s: Snapshot; act: Act; busy: boolean }) {
  const numeric: [keyof Rules, string, number, number, number][] = [
    ["max_balance", "Maximum bank balance", 1, 100, 1],
    ["daily_earning_limit", "Daily earning cap", 1, 100, 1],
    ["bonus_daily_limit", "Daily bonus cap", 0, 100, 1],
    ["daily_reward", "Daily responsibility reward", 0, 3, 1],
    ["school_limit", "School day minutes", 0, 180, 15],
    ["weekend_limit", "Weekend minutes", 0, 180, 15],
    ["holiday_limit", "Holiday minutes", 0, 180, 15],
    ["session_limit", "Maximum session minutes", 15, 30, 15],
    ["break_minutes", "Break between sessions", 15, 240, 1],
  ];
  return (
    <section className="card">
      <h2>Household rules</h2>
      <p>
        These rules apply to future actions. Credit history stays unchanged.
        Existing approved sessions may need to be cancelled if rules change.
      </p>
      <form
        key={JSON.stringify(s.rules)}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const p: Payload = {};
          for (const [key] of numeric) p[key] = Number(f.get(key));
          p.window_start = f.get("window_start");
          p.window_end = f.get("window_end");
          p.free_days = f.getAll("free_days").map(Number);
          void act("settings", p);
        }}
      >
        <div className="form-grid">
          {numeric.map(([key, label, min, max, step]) => (
            <Field
              key={key}
              label={label}
              name={key}
              type="number"
              min={min}
              max={max}
              step={step}
              required
              defaultValue={String(s.rules[key])}
            />
          ))}
          <Field
            label="Gaming window starts (Adelaide)"
            name="window_start"
            type="time"
            defaultValue={s.rules.window_start.slice(0, 5)}
            required
          />
          <Field
            label="Gaming window ends (Adelaide)"
            name="window_end"
            type="time"
            defaultValue={s.rules.window_end.slice(0, 5)}
            required
          />
        </div>
        <fieldset>
          <legend>Gaming-free days — choose at least two</legend>
          <div className="day-options">
            {dayNames.map((name, i) => (
              <label key={name}>
                <input
                  type="checkbox"
                  name="free_days"
                  value={i + 1}
                  defaultChecked={s.rules.free_days.includes(i + 1)}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" disabled={busy}>
          Save rules
        </Button>
      </form>
    </section>
  );
}
function SettingsPage({
  s,
  act,
  busy,
  connectHere,
}: {
  s: Snapshot;
  act: Act;
  busy: boolean;
  connectHere: () => Promise<void>;
}) {
  const [invite, setInvite] = useState("");
  return (
    <>
      {!s.device && (
        <section className="card">
          <h2>Kids’ access on this dashboard</h2>
          <p>
            Step 1: use one shared parent setup login if you prefer. Set a
            different six-digit PIN for each parent, then connect this
            dashboard. The children will only need to tap their name. Parent
            account credentials are removed from this dashboard when it is
            connected.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("set_parent_pin", {
                member_id: new FormData(e.currentTarget).get("member_id"),
                pin: new FormData(e.currentTarget).get("pin"),
              });
              e.currentTarget.reset();
            }}
          >
            <label className="field">
              Parent
              <select name="member_id" defaultValue={s.me.id}>
                {s.members
                  .filter((m) => m.role === "parent")
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.display_name}
                    </option>
                  ))}
              </select>
            </label>
            <PinField
              label="Six-digit PIN for this parent"
              autoComplete="new-password"
            />
            <Button type="submit" disabled={busy}>
              Save parent PIN
            </Button>
          </form>
          <p>
            Step 2: connect this dashboard below. It will remember its own child
            access, remove the parent login from this device and open the
            profile chooser. Use your PIN for parent controls afterwards.
          </p>
          <Button secondary disabled={busy} onClick={() => void connectHere()}>
            Connect dashboard & open kids’ profiles
          </Button>
        </section>
      )}
      {s.device && (
        <section className="card">
          <h2>Parent mode is unlocked</h2>
          <p>
            This access expires after five minutes. Lock parent mode before the
            children use the dashboard.
          </p>
          <Button
            secondary
            disabled={busy}
            onClick={() => void act("lock_parent")}
          >
            Lock parent mode
          </Button>
        </section>
      )}
      <RequiredChoresSettings key={s.me.id + ":" + s.me.role} />
      <RulesForm s={s} act={act} busy={busy} />
      <section className="card">
        <h2>Household access</h2>
        <p>
          You can share one setup login through Apple Passwords and use
          different parent PINs. Separate parent accounts are optional. Children
          just tap their names.
        </p>
        {s.members.map((m) => (
          <div className="list-row" key={m.id}>
            <span>
              {m.display_name}
              <small>
                {m.role}
                {m.role === "child"
                  ? " · no sign-in needed"
                  : m.linked
                    ? " · account linked"
                    : " · parent invitation needed"}
              </small>
            </span>
            {m.role === "parent" && m.id !== s.me.id && !m.linked && (
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  void act("invite", { member_id: m.id }).then((r) => {
                    if (r?.code) setInvite(String(r.code));
                  })
                }
              >
                Create invitation
              </Button>
            )}
          </div>
        ))}
        {invite && (
          <p className="notice">
            Invitation: <code>{invite}</code>
            <br />
            This code grants access to the selected profile. Keep it private.
          </p>
        )}
        <p className="muted">
          Shared dashboards use child profile buttons. Parent PIN access is
          checked on the server and expires after five minutes.
        </p>
      </section>
      {s.devices && (
        <section className="card">
          <h2>Connected dashboards</h2>
          {s.devices.map((d) => (
            <div className="list-row" key={d.id}>
              <span>Dashboard connected {dateLabel(d.created_at)}</span>
              <Button
                secondary
                disabled={busy}
                onClick={() => void act("revoke_device", { device_id: d.id })}
              >
                Disconnect
              </Button>
            </div>
          ))}
        </section>
      )}
      <section className="card">
        <h2>School holidays & special dates</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("exception", {
              date: f.get("date"),
              day_type: f.get("day_type"),
            });
          }}
        >
          <div className="form-grid">
            <Field
              label="Date"
              name="date"
              type="date"
              required
              defaultValue={s.today}
            />
            <label className="field">
              Day type
              <select name="day_type">
                <option value="holiday">School holiday</option>
                <option value="school">School day</option>
                <option value="weekend">Weekend rules</option>
                <option value="no_gaming">Gaming-free special day</option>
              </select>
            </label>
          </div>
          <Button type="submit" disabled={busy}>
            Save date
          </Button>
        </form>
        <p className="muted">
          Recurring gaming-free weekdays still apply during holidays.
        </p>
        {s.exceptions.map((e) => (
          <p key={e.local_day}>
            {dateLabel(e.local_day)} · {e.day_type.replace("_", " ")}
          </p>
        ))}
      </section>
      <section className="card">
        <p>
          Everyday responsibilities and schedules are managed in Chores.{" "}
          <button type="button" className="text-button" onClick={openChores}>
            Open Chores
          </button>
        </p>
        <h2>Add an extra job, reward or platform</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("catalogue", {
              kind: f.get("kind"),
              title: f.get("title"),
              credits: Number(f.get("credits")),
              cost: Number(f.get("credits")),
              duration: 15,
              shared_console: f.get("shared_console") === "on",
            });
          }}
        >
          <div className="form-grid">
            <label className="field">
              Add a
              <select name="kind">
                <option value="job">Extra job (1–3 credits)</option>
                <option value="reward">Reward (1–8 credits)</option>
                <option value="platform">Gaming platform</option>
              </select>
            </label>
            <Field label="Title" name="title" required maxLength={120} />
            <Field
              label="Credits (jobs and rewards only)"
              name="credits"
              type="number"
              min={1}
              max={8}
              defaultValue={1}
            />
          </div>
          <label className="check-label">
            <input type="checkbox" name="shared_console" /> Platform uses
            console-level time controls
          </label>
          <Button type="submit" disabled={busy}>
            <Plus size={18} /> Add to catalogue
          </Button>
        </form>
      </section>
    </>
  );
}
function ProfilePicker({
  s,
  act,
  busy,
  onChoose,
}: {
  s: Snapshot;
  act: Act;
  busy: boolean;
  onChoose: () => void;
}) {
  const [parentMode, setParentMode] = useState(false);
  const [selectedParent, setSelectedParent] = useState("");
  const parents = s.parents ?? [];
  const parentIndex = Math.max(
    0,
    parents.findIndex((p) => p.id === selectedParent),
  );
  const chosenParent = parents[parentIndex];
  return (
    <main className="profile-screen">
      <span className="brand">
        <Leaf /> FAMILY CREDITS
      </span>
      <h1>Who’s here?</h1>
      <p>Tap your name.</p>
      <div className="profile-tiles">
        {s.profiles?.map((m) => (
          <button
            className="profile-tile"
            style={profileStyle(m)}
            key={m.id}
            disabled={busy}
            onClick={() =>
              void act("select_child", { member_id: m.id }).then((r) => {
                if (r) onChoose();
              })
            }
          >
            <span className="profile-avatar">{m.display_name.slice(0, 1)}</span>
            <strong>{m.display_name}</strong>
            <span>
              Open my page <ChevronRight size={18} />
            </span>
          </button>
        ))}
      </div>
      <button
        className="text-button"
        onClick={() => setParentMode(!parentMode)}
      >
        <ShieldCheck size={18} /> Parent mode
      </button>
      {parentMode && (
        <section className="card parent-unlock">
          <h2>Just for grown-ups</h2>
          <p>
            Choose your name and enter your PIN. Parent access expires after
            five minutes.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act("unlock_parent", {
                member_id: f.get("member_id"),
                pin: f.get("pin"),
              }).then((r) => {
                if (r) onChoose();
              });
              e.currentTarget.reset();
            }}
          >
            <fieldset className="parent-choice">
              <legend>Parent</legend>
              <div
                className="parent-switch"
                style={
                  {
                    ...(chosenParent ? profileStyle(chosenParent) : {}),
                    "--parent-count": Math.max(1, parents.length),
                    "--parent-index": parentIndex,
                  } as React.CSSProperties
                }
              >
                <span className="parent-switch-thumb" aria-hidden="true" />
                {parents.map((p) => (
                  <label key={p.id}>
                    <input
                      type="radio"
                      name="member_id"
                      value={p.id}
                      checked={chosenParent?.id === p.id}
                      disabled={busy}
                      required
                      onChange={() => setSelectedParent(p.id)}
                    />
                    <span>{p.display_name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <PinField label="Parent PIN" />
            <Button type="submit" disabled={busy}>
              Unlock parent controls
            </Button>
          </form>
        </section>
      )}
      <p className="muted">
        Everyday kindness, help and family time are always free.
      </p>
    </main>
  );
}
function Dashboard({
  s,
  act,
  busy,
  reload,
  lastSync,
  chooseProfiles,
  connectHere,
}: {
  s: Snapshot;
  act: Act;
  busy: boolean;
  reload: () => void;
  lastSync: Date | null;
  chooseProfiles: () => void;
  connectHere: () => Promise<void>;
}) {
  const parent = s.me.role === "parent";
  const kids = s.members.filter((m) => m.role === "child");
  const [selected, setSelected] = useState("");
  const member = kids.find((m) => m.id === selected) ?? kids[0];
  const [tab, setTab] = useState("home");
  useEffect(() => {
    const scrollArea = document.getElementById("root");
    if (scrollArea) scrollArea.scrollTop = 0;
  }, [tab]);
  useEffect(() => {
    if (!parent && (tab === "parent" || tab === "settings")) setTab("home");
  }, [parent, tab]);
  if (!member)
    return (
      <main className="narrow">
        <h1>No active child profiles</h1>
        <p>Ask a parent to check the household setup.</p>
      </main>
    );
  const a = s.accounts.find((x) => x.member_id === member.id);
  const available = (a?.balance ?? 0) - (a?.reserved ?? 0);
  const runs = s.job_runs.filter((x) => x.member_id === member.id);
  const history = s.ledger.filter((x) => x.member_id === member.id);
  const room = earningRoom(s, member.id);
  const pendingJobs = s.job_runs.filter((x) =>
    ["requested", "submitted"].includes(x.status),
  );
  const pendingRewards = s.redemptions.filter((x) => x.status === "requested");
  const tabs = [
    { id: "home", label: "Today", Icon: Home },
    { id: "jobs", label: "Extra jobs", Icon: Leaf },
    { id: "rewards", label: "Rewards", Icon: Gift },
    { id: "gaming", label: "Gaming", Icon: Gamepad2 },
    { id: "history", label: parent ? "History" : "My credits", Icon: Clock },
    ...(parent
      ? [
          { id: "parent", label: "Parents", Icon: ShieldCheck },
          { id: "settings", label: "Settings", Icon: Settings },
        ]
      : []),
  ];
  const name = (id: string) =>
    s.members.find((m) => m.id === id)?.display_name ?? "Household member";
  return (
    <div
      className={parent ? "app-shell" : "app-shell child-space"}
      style={profileStyle(member)}
    >
      <aside className="sidebar">
        <a className="brand" href="/family-credits/">
          <Leaf /> FAMILY
          <br /> CREDITS
        </a>
        <nav aria-label="Main navigation">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
            >
              <Icon size={20} />
              {label}
              {id === "parent" &&
                pendingJobs.length + pendingRewards.length > 0 && (
                  <span className="count">
                    {pendingJobs.length + pendingRewards.length}
                  </span>
                )}
            </button>
          ))}
        </nav>
        <p className="sidebar-note">
          <Heart size={20} /> Small steps.
          <br />
          More independence.
          <br />
          More family time.
        </p>
        <a href="/#home" target="_top">
          ← Home HQ
        </a>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="header-identity">
            <button
              className="icon-button"
              aria-label="Refresh household"
              disabled={busy}
              onClick={reload}
            >
              <RefreshCw size={19} />
            </button>
            <span>
              <span className="status-dot" />{" "}
              {parent ? "Parent account" : member.display_name} ·{" "}
              {dateLabel(s.today)}
            </span>
          </div>
          <div className="actions">
            {s.device ? (
              <>
                {parent ? (
                  <Button secondary onClick={chooseProfiles}>
                    Change profile
                  </Button>
                ) : (
                  <>
                    <div
                      className="profile-toggle header-profiles"
                      role="group"
                      aria-label="Choose your profile"
                    >
                      {(s.profiles ?? kids).map((kid) => (
                        <button
                          key={kid.id}
                          type="button"
                          style={profileStyle(kid)}
                          aria-pressed={s.me.id === kid.id}
                          disabled={busy}
                          onClick={() => {
                            if (s.me.id !== kid.id)
                              void act("select_child", { member_id: kid.id });
                          }}
                        >
                          {kid.display_name}
                        </button>
                      ))}
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Parent mode"
                      onClick={chooseProfiles}
                      disabled={busy}
                    >
                      <ShieldCheck size={22} />
                    </button>
                  </>
                )}
                {parent && (
                  <Button
                    secondary
                    disabled={busy}
                    onClick={() => void act("lock_parent").then(chooseProfiles)}
                  >
                    Lock parent
                  </Button>
                )}
              </>
            ) : (
              <button
                className="icon-button"
                aria-label="Sign out"
                onClick={() => void sb?.auth.signOut({ scope: "local" })}
              >
                <LogOut size={19} />
              </button>
            )}
          </div>
        </header>
        <main className="content">
          <div className="page-heading">
            <div>
              {parent && (
                <span className="eyebrow">
                  RESPONSIBILITIES FIRST. EARN, SAVE & CHOOSE.
                </span>
              )}
              <h1>
                {!parent
                  ? ({
                      home: `Hi, ${member.display_name}!`,
                      jobs: "Want to help?",
                      rewards: "Choose a reward",
                      gaming: "Let’s play",
                      history: "My credits",
                    }[tab] ?? "My day")
                  : tab === "home"
                    ? `Hello, ${member.display_name}.`
                    : tab === "parent"
                      ? "A little help, all in one place."
                      : tab === "settings"
                        ? "Make it your family’s."
                        : tab === "jobs"
                          ? "A little extra help."
                          : tab === "rewards"
                            ? "Save for something lovely."
                            : tab === "history"
                              ? "Your credit story."
                              : "Time to play, time to pause."}
              </h1>
              {parent && (
                <p>
                  You’re signed in as {s.me.display_name}. Actions are recorded.
                </p>
              )}
            </div>
            {parent && (
              <div className="profile-picker">
                <span>Child profile</span>
                <div
                  className="profile-toggle"
                  role="group"
                  aria-label="Child profile"
                >
                  {kids.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      style={profileStyle(k)}
                      aria-pressed={member.id === k.id}
                      disabled={busy}
                      onClick={() => setSelected(k.id)}
                    >
                      {k.display_name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          {parent && !s.device && (
            <section className="notice kids-access-prompt">
              <div>
                <strong>Let the kids open their own space</strong>
                <p>
                  Connect this dashboard once before signing out. After that,
                  the kids can tap their names without an adult account signed
                  in.
                </p>
              </div>
              <Button
                secondary
                onClick={() => {
                  setTab("settings");
                  const scrollArea = document.getElementById("root");
                  if (scrollArea) scrollArea.scrollTop = 0;
                }}
              >
                Set up kids’ access
              </Button>
            </section>
          )}
          {tab === "home" && (
            <>
              <div className="home-grid">
                <section className="balance-card">
                  {parent ? (
                    <>
                      <header className="balance-person">
                        <span className="person-avatar">
                          {member.display_name.slice(0, 1)}
                        </span>
                        <div>
                          <strong>{member.display_name}</strong>
                          <span>Family credits</span>
                        </div>
                      </header>
                      <div className="balance-number">
                        <Coins size={42} />
                        {available}
                        <span>{parent ? "available" : "credits to spend"}</span>
                      </div>
                      <p>
                        {parent
                          ? `${available * 15} minutes to choose from`
                          : "Save them or choose something fun."}
                      </p>
                      {parent && (
                        <div className="balance-footer">
                          <span>{a?.reserved ?? 0} reserved</span>
                          <span>Bank limit {s.rules.max_balance}</span>
                        </div>
                      )}
                      {parent && (
                        <p className="muted">
                          Credits carry forward. A balance doesn’t automatically
                          mean it’s time to play.
                        </p>
                      )}
                      {!parent && (
                        <Button secondary onClick={() => setTab("rewards")}>
                          <Gift size={20} /> See rewards
                        </Button>
                      )}
                    </>
                  ) : (
                    <div className="child-credit-summary">
                      <div>
                        <h2>My credits</h2>
                        <div className="child-balance-amount">
                          <Coins size={30} aria-hidden="true" />
                          <strong>{available}</strong>
                          <span>to spend</span>
                        </div>
                      </div>
                      <Button secondary onClick={() => setTab("rewards")}>
                        <Gift size={20} /> See rewards
                      </Button>
                    </div>
                  )}
                </section>
                {parent && <ChoresLink parent />}
                <ChoreApproval
                  key={s.me.id + ":" + s.me.role}
                  snapshot={s}
                  memberId={member.id}
                  onApproved={reload}
                  onConfigure={() => setTab("settings")}
                  onOpenChores={openChores}
                />
              </div>
              <section className="card soft">
                <Gamepad2 />
                <h2>When can I play?</h2>
                <p>{eligibility(s, member.id)}</p>
                <Button secondary onClick={() => setTab("gaming")}>
                  {parent ? "See gaming time" : "Go to gaming"}{" "}
                  <ChevronRight size={16} />
                </Button>
              </section>
            </>
          )}
          {tab === "jobs" && (
            <>
              <div className="notice">
                {parent
                  ? `Extra jobs are optional. Everyday routines stay in Chores. Up to ${money(room)} more can be earned today.`
                  : room > 0
                    ? `Pick a job. You can earn ${money(room)} more today. A grown-up checks when you finish.`
                    : "You’ve earned all you can today. Come back tomorrow!"}
              </div>
              {runs
                .filter(
                  (r) =>
                    !["approved", "declined", "cancelled"].includes(r.status),
                )
                .map((r) => (
                  <section className="card list-row" key={r.id}>
                    <div>
                      <span className="badge">
                        {parent
                          ? r.status.replace("_", " ")
                          : r.status === "requested"
                            ? "Wait for a grown-up"
                            : r.status === "in_progress"
                              ? "Your job to do"
                              : "Finished — waiting for a grown-up"}
                      </span>
                      <h3>{r.title}</h3>
                      <p>{money(r.credits)}</p>
                    </div>
                    {r.status === "in_progress" && (
                      <Button
                        disabled={busy}
                        onClick={() => void act("submit_job", { id: r.id })}
                      >
                        I’ve finished
                      </Button>
                    )}
                  </section>
                ))}
              <div className="catalogue-grid">
                {s.jobs.map((j) => {
                  const recent = runs.some(
                    (r) =>
                      r.job_id === j.id &&
                      !["declined", "cancelled"].includes(r.status) &&
                      Date.parse(s.today) - Date.parse(r.local_day) <
                        j.frequency_days * 86400000,
                  );
                  return (
                    <section className="card job-card" key={j.id}>
                      <div className="job-symbol">
                        <Leaf size={26} />
                        <span className="badge">+{money(j.credits)}</span>
                      </div>
                      <h3>{j.title}</h3>
                      <p>
                        {j.duration} minutes ·{" "}
                        {j.supervision ? "With a grown-up" : "On your own"}
                      </p>
                      {parent ? (
                        <small>
                          Once every {j.frequency_days} days.{" "}
                          {j.preapproval
                            ? "Ask before starting."
                            : "A parent checks when finished."}
                        </small>
                      ) : (
                        <small>
                          {j.preapproval
                            ? "Wait for a grown-up before you start."
                            : "Tap below. Do the job. Then tap ‘I’ve finished’."}
                        </small>
                      )}
                      <Button
                        disabled={busy || room < j.credits || recent}
                        secondary
                        onClick={() =>
                          void act("request_job", {
                            member_id: member.id,
                            id: j.id,
                          })
                        }
                      >
                        {recent
                          ? "Already chosen"
                          : room < j.credits
                            ? "Come back tomorrow"
                            : j.preapproval
                              ? "Ask to help"
                              : "I’d like to help"}
                      </Button>
                      {parent && (
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={() =>
                            void act("catalogue", {
                              kind: "job",
                              id: j.id,
                              active: false,
                            })
                          }
                        >
                          Archive job
                        </button>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
          {tab === "rewards" && (
            <>
              <p className="rewards-intro">
                Pick something you like. A grown-up will check your choice.
              </p>
              <div className="catalogue-grid">
                {s.rewards.map((r) => (
                  <section className="card job-card" key={r.id}>
                    <div className="job-symbol">
                      <Gift size={28} />
                      <span className="badge">{money(r.cost)}</span>
                    </div>
                    <h3>{r.title}</h3>
                    <Button
                      secondary
                      disabled={
                        busy ||
                        available < r.cost ||
                        s.redemptions.some(
                          (x) =>
                            x.member_id === member.id &&
                            x.reward_id === r.id &&
                            x.status === "requested",
                        )
                      }
                      onClick={() =>
                        void act("request_reward", {
                          member_id: member.id,
                          id: r.id,
                        })
                      }
                    >
                      {s.redemptions.some(
                        (x) =>
                          x.member_id === member.id &&
                          x.reward_id === r.id &&
                          x.status === "requested",
                      )
                        ? "Waiting for a grown-up"
                        : available < r.cost
                          ? `Save ${money(r.cost - available)} more`
                          : "Ask for this"}
                    </Button>
                  </section>
                ))}
              </div>
              <details className="card child-details reward-requests">
                <summary>
                  <Gift size={24} aria-hidden="true" />
                  <span>Rewards I’ve asked for</span>
                  <ChevronRight
                    className="details-chevron"
                    size={22}
                    aria-hidden="true"
                  />
                </summary>
                {!s.redemptions.some((r) => r.member_id === member.id) && (
                  <p>No requests yet. Pick a reward above!</p>
                )}
                <ul className="reward-request-list">
                  {s.redemptions
                    .filter((r) => r.member_id === member.id)
                    .map((r) => {
                      const approved =
                        r.status === "approved" || r.status === "fulfilled";
                      const waiting = r.status === "requested";
                      const StatusIcon = approved
                        ? ShieldCheck
                        : waiting
                          ? Clock
                          : Heart;
                      return (
                        <li key={r.id}>
                          <Gift
                            className="reward-request-gift"
                            size={24}
                            aria-hidden="true"
                          />
                          <strong>{r.title}</strong>
                          <span
                            className={
                              approved
                                ? "reward-request-status approved"
                                : "reward-request-status"
                            }
                          >
                            <StatusIcon size={24} aria-hidden="true" />
                            <span>
                              {approved
                                ? "Approved!"
                                : waiting
                                  ? "Waiting"
                                  : "Ask a grown-up"}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </details>
            </>
          )}
          {tab === "gaming" && (
            <Gaming
              s={s}
              member={member}
              act={act}
              busy={busy}
              parent={parent}
              onToday={() => setTab("home")}
            />
          )}
          {tab === "history" && (
            <section className="card">
              <h2>My credits</h2>
              {history.length === 0 && (
                <p>No credits yet. Start with your chores!</p>
              )}
              {history.map((l) => (
                <div className="list-row" key={l.id}>
                  <div>
                    <strong>{l.reason}</strong>
                    <small>{dateLabel(l.created_at)}</small>
                  </div>
                  <span
                    className={
                      l.amount > 0 ? "credit-positive" : "credit-negative"
                    }
                  >
                    {l.amount > 0 ? "+" : ""}
                    {l.amount}
                  </span>
                </div>
              ))}
            </section>
          )}
          {tab === "parent" && (
            <>
              <div className="home-grid">
                {kids.map((k) => {
                  const account = s.accounts.find((x) => x.member_id === k.id);
                  return (
                    <section
                      className="card person-summary"
                      style={profileStyle(k)}
                      key={k.id}
                    >
                      <span className="eyebrow">{k.display_name}</span>
                      <h2>
                        {money(
                          (account?.balance ?? 0) - (account?.reserved ?? 0),
                        )}{" "}
                        available
                      </h2>
                      <p>
                        {account?.reserved ?? 0} reserved · Everyday routines
                        are in Chores
                      </p>
                      <p>{eligibility(s, k.id)}</p>
                      <Button
                        secondary
                        onClick={() => {
                          setSelected(k.id);
                          setTab("home");
                        }}
                      >
                        Open today
                      </Button>
                    </section>
                  );
                })}
              </div>
              <ChoreApproval
                key={s.me.id + ":" + s.me.role}
                snapshot={s}
                memberId={member.id}
                onApproved={reload}
                onConfigure={() => setTab("settings")}
              />
              <section className="card">
                <h2>Extra job & reward requests</h2>
                {pendingJobs.length + pendingRewards.length === 0 && (
                  <p>Nothing waiting here. A little breathing room.</p>
                )}
                {pendingJobs.map((r) => (
                  <div className="approval-row" key={r.id}>
                    <div>
                      <strong>
                        {name(r.member_id)} · {r.title}
                      </strong>
                      <small>
                        {r.status === "requested"
                          ? "Would like to start"
                          : "Finished and ready for approval"}{" "}
                        · {money(r.credits)}
                      </small>
                    </div>
                    <div className="actions">
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void act(
                            r.status === "requested"
                              ? "approve_start"
                              : "approve_job",
                            { id: r.id },
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        secondary
                        disabled={busy}
                        onClick={() => void act("decline_job", { id: r.id })}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
                {pendingRewards.map((r) => (
                  <div className="approval-row" key={r.id}>
                    <div>
                      <strong>
                        {name(r.member_id)} · {r.title}
                      </strong>
                      <small>{money(r.cost)}</small>
                    </div>
                    <div className="actions">
                      <Button
                        disabled={busy}
                        onClick={() => void act("approve_reward", { id: r.id })}
                      >
                        Approve & redeem
                      </Button>
                      <Button
                        secondary
                        disabled={busy}
                        onClick={() => void act("decline_reward", { id: r.id })}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </section>
              <Gaming
                s={s}
                member={member}
                act={act}
                busy={busy}
                parent={parent}
              />
              <section className="card">
                <h2>Notice something exceptional</h2>
                <p>
                  Reward extra initiative or contributions, with a reason.
                  Ordinary kindness and emotional regulation aren’t a score.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void act("bonus", {
                      member_id: member.id,
                      amount: Number(f.get("amount")),
                      reason: f.get("reason"),
                      operation_key: crypto.randomUUID(),
                    });
                  }}
                >
                  <Field
                    label={"Reason for " + member.display_name}
                    name="reason"
                    required
                    maxLength={300}
                  />
                  <Field
                    label="Bonus credits"
                    type="number"
                    min={1}
                    max={s.rules.bonus_daily_limit}
                    defaultValue={1}
                    name="amount"
                    required
                  />
                  <Button
                    type="submit"
                    disabled={busy || s.rules.bonus_daily_limit === 0}
                  >
                    Award bonus
                  </Button>
                </form>
              </section>
              <section className="card">
                <h2>Pause gaming for {member.display_name}</h2>
                <p>Earned credits stay safe. Use a clear, kind explanation.</p>
                {s.restrictions
                  .filter((r) => r.member_id === member.id)
                  .map((r) => (
                    <p key={r.id}>{r.explanation}</p>
                  ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act("pause", {
                      member_id: member.id,
                      reason: new FormData(e.currentTarget).get("reason"),
                    });
                  }}
                >
                  <Field
                    label="Child-friendly explanation"
                    name="reason"
                    required
                    maxLength={300}
                  />
                  <div className="actions">
                    <Button type="submit" disabled={busy}>
                      Pause gaming
                    </Button>
                    <Button
                      secondary
                      disabled={busy}
                      onClick={() =>
                        void act("unpause", { member_id: member.id })
                      }
                    >
                      Remove pause
                    </Button>
                  </div>
                </form>
              </section>
            </>
          )}
          {tab === "settings" && parent && (
            <SettingsPage
              s={s}
              act={act}
              busy={busy}
              connectHere={connectHere}
            />
          )}
          <footer>
            Synced{" "}
            {lastSync?.toLocaleTimeString("en-AU", {
              hour: "2-digit",
              minute: "2-digit",
            }) ?? "—"}{" "}
            · Refreshes every 20 seconds ·{" "}
            {s.device ? "Connected family dashboard" : "Parent account"}
          </footer>
        </main>
      </div>
    </div>
  );
}
function CreditsLoading({
  error = false,
  onRetry,
}: {
  error?: boolean;
  onRetry?: () => void;
}) {
  return (
    <main className="credits-loading" aria-busy={!error}>
      <div className="credits-loading-content">
        <RefreshCw
          className={error ? "loading-symbol" : "loading-symbol spinning"}
          size={44}
          aria-hidden="true"
        />
        <div role={error ? undefined : "status"}>
          <h1>Loading your family credits</h1>
          <p>
            {error
              ? "Couldn’t load your credits. Check your connection and try again."
              : "Just a moment…"}
          </p>
        </div>
        {error && (
          <div className="actions">
            <Button onClick={onRetry}>Try again</Button>
            <Button
              secondary
              onClick={() => void sb?.auth.signOut({ scope: "local" })}
            >
              Sign out
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
function App() {
  const actionLock = useRef(false);
  const [showProfiles, setShowProfiles] = useState(true);
  const identity = useRef<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);
  const [s, setS] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (!sb) {
      setReady(true);
      return;
    }
    let alive = true;
    void sb.auth.getSession().then(({ data }) => {
      if (alive) {
        identity.current = data.session?.user.id ?? null;
        setSession(data.session);
        setReady(true);
      }
    });
    const { data } = sb.auth.onAuthStateChange((event, value) => {
      if (alive) {
        if (identity.current !== (value?.user.id ?? null)) {
          setS(null);
          identity.current = value?.user.id ?? null;
        }
        setSession(value);
        setReady(true);
        if (event === "PASSWORD_RECOVERY") setRecovery(true);
        if (!value) {
          setS(null);
          setMessage("");
          setError("");
        }
      }
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (session && emailConfirmationCallback && window.parent === window)
      location.replace("/#family-credits");
  }, [session]);
  const reload = useCallback(async () => {
    if (!sb || !session) return;
    try {
      const { data, error } = await sb.rpc("fc_snapshot");
      if (error) throw error;
      if (identity.current === session.user.id) {
        setS(data as Snapshot);
        setLastSync(new Date());
        setError("");
      }
    } catch (e) {
      setError(errorText(e));
    }
  }, [session]);
  useEffect(() => {
    if (!session) return;
    void reload();
    const id = setInterval(() => void reload(), 20000);
    const focus = () => void reload();
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
    };
  }, [session, reload]);
  useEffect(() => {
    if (!s?.device || s.me?.role !== "parent" || !s.parent_until) return;
    const remaining =
      new Date(s.parent_until).getTime() - new Date(s.server_now).getTime();
    const id = setTimeout(
      () => {
        setS(null);
        setShowProfiles(true);
        void reload();
      },
      Math.max(0, remaining),
    );
    return () => clearTimeout(id);
  }, [s, reload]);
  const act: Act = async (op, p = {}) => {
    if (!sb || actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { data, error } =
        op === "set_parent_pin"
          ? await sb.rpc("fc_set_parent_pin", {
              member_id: p.member_id,
              pin: p.pin,
            })
          : await sb.rpc("fc_action", { op, p });
      if (error) throw error;
      if (data?.error) throw new Error(String(data.error));
      setMessage(
        op === "onboard"
          ? "Your household is ready. Welcome to Family Credits."
          : s?.me?.role === "child"
            ? op === "submit_job"
              ? "Finished! Ask a grown-up to check."
              : ["request_job", "request_reward", "request_session"].includes(
                    op,
                  )
                ? "Sent! Wait for a grown-up to check."
                : "Saved."
            : "Saved. Your household is up to date.",
      );
      await reload();
      return data as Payload;
    } catch (e) {
      setError(errorText(e));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };
  const connectHere = async () => {
    if (!sb) return;
    const result = await act("device_code");
    if (!result?.code) return;
    setBusy(true);
    try {
      const { error: signOutError } = await sb.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      const { error: authError } = await sb.auth.signInAnonymously();
      if (authError) throw authError;
      const { data, error: pairError } = await sb.rpc("fc_action", {
        op: "pair_device",
        p: { code: result.code },
      });
      if (pairError) throw pairError;
      if (data?.error) throw new Error(String(data.error));
      const { data: snapshot, error: loadError } = await sb.rpc("fc_snapshot");
      if (loadError) throw loadError;
      setS(snapshot as Snapshot);
      setShowProfiles(true);
      setError("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (!ready) return <CreditsLoading />;
  if (!session) return <Auth notice={message} />;
  return (
    <>
      {(error || message) && (
        <div
          className={"toast " + (error ? "error" : "")}
          role={error ? "alert" : "status"}
        >
          {error || message}
          <button
            aria-label="Dismiss message"
            onClick={() => {
              setError("");
              setMessage("");
            }}
          >
            ×
          </button>
        </div>
      )}
      {recovery ? (
        <main className="narrow">
          <h1>Choose a new password</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const password = String(
                new FormData(e.currentTarget).get("password"),
              );
              void sb?.auth.updateUser({ password }).then(({ error }) => {
                if (error) setError(errorText(error));
                else {
                  setRecovery(false);
                  setMessage("Password updated.");
                }
              });
            }}
          >
            <Field
              label="New password"
              name="password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
            />
            <Button type="submit">Save password</Button>
          </form>
        </main>
      ) : s?.needs_pair ? (
        <main className="narrow">
          <h1>Connect this dashboard</h1>
          <p>
            A parent connects this device once. Children will then tap their
            name — no sign-in needed.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("pair_device", {
                code: new FormData(e.currentTarget).get("code"),
              });
            }}
          >
            <Field label="Dashboard connection code" name="code" required />
            <Button type="submit" disabled={busy}>
              Connect dashboard
            </Button>
          </form>
          <Button
            secondary
            onClick={() => void sb?.auth.signOut({ scope: "local" })}
          >
            Parent setup
          </Button>
        </main>
      ) : s?.device && (showProfiles || s.needs_profile) ? (
        <ProfilePicker
          s={s}
          act={act}
          busy={busy}
          onChoose={() => setShowProfiles(false)}
        />
      ) : s?.needs_onboarding ? (
        <Onboarding act={act} busy={busy} />
      ) : s ? (
        <Dashboard
          s={s}
          act={act}
          busy={busy}
          reload={() => void reload()}
          lastSync={lastSync}
          chooseProfiles={() => {
            if (s.device && s.me.role === "parent") {
              void act("lock_parent").then((r) => {
                if (r) setShowProfiles(true);
              });
            } else setShowProfiles(true);
          }}
          connectHere={connectHere}
        />
      ) : (
        <CreditsLoading error={!!error} onRetry={() => void reload()} />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker
    .register("/family-credits/sw.js", { scope: "/family-credits/" })
    .catch(() => {});
