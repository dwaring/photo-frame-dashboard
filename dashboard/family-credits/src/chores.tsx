import type { FormEvent } from "react";
import { CircleCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "../../js/lib/supabase.js";
import type { Snapshot } from "./types";
import { money } from "./domain";
type Slot = "morning" | "after" | "evening";
interface Requirement {
  task_id: string;
  slot: Slot;
  title: string;
  applicable: boolean;
  done: boolean;
  problem: string | null;
}
interface ChildReview {
  member_id: string;
  name: string;
  person: string | null;
  requirements: Requirement[];
  approved: boolean;
}
interface Catalogue {
  id: string;
  title: string;
  people: string[];
  slots: Slot[];
  days: string[];
}
interface ChoreView {
  configured: boolean;
  source_mismatch: boolean;
  environment: "local" | "hosted";
  today: string;
  version: number;
  parent: boolean;
  children: ChildReview[];
  catalogue: Catalogue[];
}
interface Approval {
  approved: boolean;
  already_approved: boolean;
  awarded: number;
}
interface Selection {
  member_id: string;
  person: string;
  required: { task_id: string; slot: Slot }[];
}
const slotLabel = (slot: Slot) =>
  ({
    morning: "Morning",
    after: "Afternoon / after school",
    evening: "Evening",
  })[slot];
async function api<T>(
  action?: string,
  payload?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const client = getSupabase() as SupabaseClient;
  const { data, error } = await client.auth.getSession();
  if (error || !data.session)
    throw new Error("Choose your profile or unlock parent mode first.");
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 25000);
  try {
    const response = await fetch("/api/family-credits/chores", {
      method: action ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(action ? { "Content-Type": "application/json" } : {}),
      },
      body: action ? JSON.stringify({ action, payload }) : undefined,
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json)
      throw new Error(
        json?.error ||
          "Could not confirm the Chores connection. Refresh before trying again.",
      );
    return json as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
function useChores() {
  const [data, setData] = useState<ChoreView | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const epoch = useRef(0),
    lock = useRef(false),
    alive = useRef(true);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const version = ++epoch.current;
    try {
      const result = await api<ChoreView>(undefined, undefined, signal);
      if (alive.current && version === epoch.current) {
        setData(result);
        setError("");
      }
    } catch (e) {
      if (alive.current && version === epoch.current && !signal?.aborted)
        setError(
          e instanceof Error
            ? e.message
            : "Chores could not refresh. Try again.",
        );
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    void refresh(controller.signal);
    const interval = setInterval(() => void refresh(controller.signal), 20000);
    const focus = () => void refresh(controller.signal);
    window.addEventListener("focus", focus);
    return () => {
      alive.current = false;
      controller.abort();
      clearInterval(interval);
      window.removeEventListener("focus", focus);
    };
  }, [refresh]);
  const mutate = async <T,>(action: string, payload: unknown) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    epoch.current++;
    try {
      const result = await api<T>(action, payload);
      await refresh();
      return result;
    } catch (e) {
      if (alive.current)
        setError(
          e instanceof Error
            ? e.message
            : "Could not confirm the change. Refresh before retrying.",
        );
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  };
  return { data, error, busy, refresh, mutate };
}
function SourceLabel({ data }: { data: ChoreView }) {
  return data.environment === "local" ? (
    <p className="notice source-environment">
      Using local development checkmarks. These are separate from the deployed
      tablet’s Chores history.
    </p>
  ) : (
    <p className="muted">
      Using the shared household’s current Chores records.
    </p>
  );
}
export function ChoreApproval({
  snapshot,
  memberId,
  onApproved,
  onConfigure,
  onOpenChores,
}: {
  snapshot: Snapshot;
  memberId: string;
  onApproved: () => void;
  onConfigure?: () => void;
  onOpenChores?: () => void;
}) {
  const { data, error, busy, refresh, mutate } = useChores();
  const [exemptions, setExemptions] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const parent = snapshot.me.role === "parent";
  const child = data?.children.find((c) => c.member_id === memberId);
  useEffect(() => {
    setExemptions({});
    setMessage("");
  }, [memberId, data?.today, data?.version]);
  const key = (r: Requirement) => r.task_id + ":" + r.slot;
  const applicable = child?.requirements.filter((r) => r.applicable) ?? [];
  const done = applicable.filter(
    (r) => r.done || exemptions[key(r)]?.trim().length >= 3,
  ).length;
  const canApprove =
    !!data?.configured &&
    !!child?.person &&
    !!child.requirements.length &&
    !child.requirements.some((r) => r.problem) &&
    done === applicable.length &&
    !error;
  async function approve() {
    if (!data) return;
    const result = await mutate<Approval>("approve", {
      member_id: memberId,
      version: data.version,
      exemptions: applicable
        .filter((r) => !r.done && exemptions[key(r)]?.trim())
        .map((r) => ({
          task_id: r.task_id,
          slot: r.slot,
          reason: exemptions[key(r)].trim(),
        })),
    });
    if (result) {
      setMessage(
        result.already_approved
          ? "Already approved today. No extra credits were awarded."
          : result.awarded > 0
            ? `Approved. ${money(result.awarded)} awarded. Gaming still follows the family’s days, windows and breaks.`
            : "Approved for today. No credit was added because of the current reward setting, bank or earning cap. Gaming still follows the family’s days, windows and breaks.",
      );
      onApproved();
    }
  }
  if (!parent)
    return (
      <section className="card child-chores">
        <h2>My chores today</h2>
        {error ? (
          <>
            <p role="alert">Couldn’t check your chores.</p>
            <button className="button secondary" onClick={() => void refresh()}>
              Try again
            </button>
          </>
        ) : !data ? (
          <p role="status">Checking your chores…</p>
        ) : !data.configured || !child?.person || !child.requirements.length ? (
          <p>Ask a grown-up to set up your chores.</p>
        ) : child.approved ? (
          <p className="child-success">
            <CircleCheck size={26} aria-hidden="true" />
            <span>Pre gaming chores approved. You can check gaming time.</span>
          </p>
        ) : (
          <>
            <p>
              {applicable.length ? (
                <>
                  <strong>
                    {done} of {applicable.length}
                  </strong>{" "}
                  chores done
                </>
              ) : (
                "No required chores today."
              )}
            </p>
            {applicable.length > 0 && (
              <progress
                value={done}
                max={applicable.length}
                aria-label="Required chores done"
              />
            )}
            <p>
              {child.requirements.some((r) => r.problem)
                ? "A chore has changed. Ask a grown-up to check your chore list."
                : canApprove
                  ? "Ask a grown-up to approve your chores in Credits."
                  : "1. Tick off your jobs in Chores.\n2. Ask a grown-up to check them in Credits."}
            </p>
            {applicable.length > 0 && (
              <details className="child-details">
                <summary>Which chores?</summary>
                <ul>
                  {applicable.map((r) => (
                    <li key={key(r)}>
                      {r.done ? "✓ " : "○ "}
                      {r.title} · {slotLabel(r.slot)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {onOpenChores && (
              <button className="button secondary" onClick={onOpenChores}>
                Go to Chores
              </button>
            )}
          </>
        )}
      </section>
    );
  return (
    <section className="card chore-approval">
      <span className="eyebrow">RESPONSIBILITIES FIRST</span>
      <h2>Today’s chore approval</h2>
      {error && (
        <p className="notice" role="alert">
          {error}{" "}
          <button
            className="text-button"
            type="button"
            onClick={() => void refresh()}
          >
            Refresh Chores
          </button>
        </p>
      )}
      {!data && !error && (
        <p role="status">Reading your current Chores records…</p>
      )}
      {data && (
        <>
          <SourceLabel data={data} />
          {!data.configured || !child?.person || !child.requirements.length ? (
            <>
              <p>
                {parent
                  ? "Choose which existing Chores responsibilities are required before gaming. This is a one-time setup; evening routines don’t need to block afternoon play."
                  : "A parent needs to connect your required chores first. Keep ticking your everyday things in Chores."}
              </p>
              {parent && onConfigure && (
                <button type="button" className="button" onClick={onConfigure}>
                  Choose required chores
                </button>
              )}
            </>
          ) : (
            <>
              {child.approved ? (
                <p className="badge">Approved for today</p>
              ) : (
                <p>
                  <strong>
                    {done} of {applicable.length}
                  </strong>{" "}
                  required chores ready for parent approval.
                </p>
              )}
              {parent && !child.approved && (
                <div className="chore-review-list">
                  {child.requirements.map((r) => (
                    <div className="chore-review-row" key={key(r)}>
                      <div>
                        <strong>{r.title}</strong>
                        <small>
                          {slotLabel(r.slot)} ·{" "}
                          {r.problem ||
                            (!r.applicable
                              ? "Not scheduled today"
                              : r.done
                                ? "Done in Chores"
                                : "Not finished in Chores")}
                        </small>
                      </div>
                      {r.applicable && !r.done && !r.problem && (
                        <label className="field">
                          Not needed today? Give a reason
                          <input
                            maxLength={300}
                            value={exemptions[key(r)] ?? ""}
                            onChange={(e) =>
                              setExemptions({
                                ...exemptions,
                                [key(r)]: e.target.value,
                              })
                            }
                            placeholder="For example, unwell today"
                            disabled={busy}
                          />
                        </label>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {parent && !child.approved && (
                <div className="actions">
                  <button
                    className="button"
                    type="button"
                    disabled={busy || !canApprove}
                    onClick={() => void approve()}
                  >
                    {busy ? "Saving approval…" : "Approve required chores"}
                  </button>
                  <span className="muted">
                    Up to {money(snapshot.rules.daily_reward)} · awarded once
                    per day
                  </span>
                </div>
              )}
              {!parent && !child.approved && (
                <p>
                  Tick these responsibilities in Chores, then ask a parent to
                  approve them in parent mode.
                </p>
              )}
              {parent &&
                child.requirements.some((r) => r.problem) &&
                onConfigure && (
                  <button
                    className="button secondary"
                    type="button"
                    onClick={onConfigure}
                  >
                    Review changed chore settings
                  </button>
                )}
              {parent && !child.approved && applicable.length === 0 && (
                <p>
                  No selected chores are scheduled today. You can explicitly
                  approve today without adding checkmarks.
                </p>
              )}
            </>
          )}
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </>
      )}
    </section>
  );
}
export function RequiredChoresSettings() {
  const { data, error, busy, refresh, mutate } = useChores();
  const [draft, setDraft] = useState<Selection[]>([]),
    [message, setMessage] = useState("");
  const initialized = useRef("");
  useEffect(() => {
    if (!data) return;
    const revision = data.version + ":" + data.today + ":" + data.environment;
    if (initialized.current === revision) return;
    initialized.current = revision;
    setDraft(
      data.children.map((c) => ({
        member_id: c.member_id,
        person: c.person ?? "",
        required: c.requirements.map((r) => ({
          task_id: r.task_id,
          slot: r.slot,
        })),
      })),
    );
  }, [data]);
  const update = (id: string, change: Partial<Selection>) => {
    setMessage("");
    setDraft((old) =>
      old.map((c) => (c.member_id === id ? { ...c, ...change } : c)),
    );
  };
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data) return;
    setMessage("");
    const result = await mutate<ChoreView>("configure", {
      version: data.version,
      children: draft,
    });
    if (result)
      setMessage(
        "Required chores saved. Existing credits and past approvals are unchanged.",
      );
  }
  return (
    <section className="card">
      <h2>Required chores before gaming</h2>
      <p>
        Use the existing Todoist chores. Choose the Chores profile for each
        child, then select only the responsibilities needed before gaming. Their
        existing days and timeslots still apply. “Anyone” jobs are kept
        separate.
      </p>
      {error && (
        <p className="notice" role="alert">
          {error}{" "}
          <button
            className="text-button"
            type="button"
            onClick={() => void refresh()}
          >
            Refresh Chores
          </button>
        </p>
      )}
      {!data && !error && <p>Reading Chores…</p>}
      {data && data.parent && (
        <form
          onSubmit={(e) => void save(e)}
          key={data.version + ":" + data.environment}
        >
          <SourceLabel data={data} />
          {data.source_mismatch && (
            <p className="notice">
              This is a different Chores history from the one previously
              connected. Saving will switch the household’s approval source;
              existing approvals will not award credits again.
            </p>
          )}
          {draft.map((c) => {
            const child = data.children.find(
              (x) => x.member_id === c.member_id,
            )!;
            const choices = data.catalogue
              .filter((t) => t.people.includes(c.person))
              .flatMap((t) =>
                t.slots.map((slot) => ({
                  task_id: t.id,
                  slot,
                  title: t.title,
                  days: t.days,
                })),
              );
            const unavailable = c.required.filter(
              (r) =>
                !choices.some(
                  (t) => t.task_id === r.task_id && t.slot === r.slot,
                ),
            );
            return (
              <fieldset className="required-chore-person" key={c.member_id}>
                <legend>{child.name}</legend>
                <label className="field">
                  Their existing Chores profile
                  <select
                    required
                    value={c.person}
                    onChange={(e) =>
                      update(c.member_id, {
                        person: e.target.value,
                        required: [],
                      })
                    }
                    disabled={busy}
                  >
                    <option value="">Choose a profile</option>
                    <option value="harvey">Harvey</option>
                    <option value="frankie">Frankie</option>
                  </select>
                </label>
                {choices.map((t) => {
                  const selected = c.required.some(
                    (r) => r.task_id === t.task_id && r.slot === t.slot,
                  );
                  return (
                    <label
                      className="required-chore-choice"
                      key={t.task_id + ":" + t.slot}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={busy}
                        onChange={() =>
                          update(c.member_id, {
                            required: selected
                              ? c.required.filter(
                                  (r) =>
                                    r.task_id !== t.task_id ||
                                    r.slot !== t.slot,
                                )
                              : [
                                  ...c.required,
                                  { task_id: t.task_id, slot: t.slot },
                                ],
                          })
                        }
                      />
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {slotLabel(t.slot)} · {t.days.join(", ")}
                        </small>
                      </span>
                    </label>
                  );
                })}
                {c.person && !choices.length && (
                  <p>
                    No named chores are currently assigned to that profile in
                    Todoist.
                  </p>
                )}
                {unavailable.map((r) => (
                  <p className="notice" key={r.task_id + ":" + r.slot}>
                    A selected chore was removed or rescheduled.{" "}
                    <button
                      type="button"
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        update(c.member_id, {
                          required: c.required.filter(
                            (x) => x.task_id !== r.task_id || x.slot !== r.slot,
                          ),
                        })
                      }
                    >
                      Remove outdated selection
                    </button>
                  </p>
                ))}
              </fieldset>
            );
          })}
          {(data.source_mismatch || data.environment === "local") && (
            <label className="check-label">
              <input type="checkbox" required /> Use this{" "}
              {data.environment === "local"
                ? "local development"
                : "hosted household"}{" "}
              Chores history for credit approval
            </label>
          )}
          <button
            type="submit"
            className="button"
            disabled={
              busy ||
              !draft.length ||
              draft.some((c) => !c.person || !c.required.length)
            }
          >
            {busy ? "Saving…" : "Save required chores"}
          </button>
          {error && (
            <p className="notice" role="alert">
              Required chores were not confirmed saved. {error} Your selections
              are still here; try saving again after resolving the error.
            </p>
          )}
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
