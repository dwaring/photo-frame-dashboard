import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

test("authenticated household workflows and server-enforced permissions", async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.waitReady;
  const uid = (n) => `10000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
   create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{"is_anonymous":false}'::jsonb)$$;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
   insert into auth.users values('${uid(1)}'),('${uid(2)}'),('${uid(3)}'),('${uid(4)}');`);
    for (const file of [
      "20261219222100_family_credits_foundation.sql",
      "20261219224839_family_credits_workflows.sql",
      "20261219232935_shared_parent_pin_setup.sql",
      "20261220001001_todoist_chore_credit_approval.sql",
      "20261220004144_preserve_named_chore_checkmarks.sql",
    ])
      await db.exec(
        await readFile(
          new URL("../../supabase/migrations/" + file, import.meta.url),
          "utf8",
        ),
      );
    const as = async (n, anonymous = false) => {
      await db.exec(
        `reset role; set role authenticated; select set_config('request.jwt.claim.sub','${uid(n)}',false); select set_config('request.jwt.claims','{"is_anonymous":${anonymous}}',false);`,
      );
    };
    const act = async (op, p = {}) =>
      (
        await db.query("select public.fc_action($1,$2::jsonb) as data", [
          op,
          JSON.stringify(p),
        ])
      ).rows[0].data;
    const snap = async () =>
      (await db.query("select public.fc_snapshot() as data")).rows[0].data;
    await as(1);
    assert.equal((await snap()).needs_onboarding, true);
    await act("onboard", {
      household: "Test household",
      parent: "Parent A",
      other_parent: "Parent B",
      children: ["Child A", "Child B"],
      introductory: true,
    });
    let s = await snap();
    const child = s.members.find((m) => m.display_name === "Child A");
    const sibling = s.members.find((m) => m.display_name === "Child B");
    await act("set_pin", { pin: "654321" });
    const otherParent = s.members.find(
      (m) => m.role === "parent" && m.id !== s.me.id,
    );
    const setPin = (member, pin) =>
      db.query("select public.fc_set_parent_pin($1,$2)", [member, pin]);
    await assert.rejects(setPin(otherParent.id, "654321"), /different PIN/);
    await setPin(otherParent.id, "123456");
    await assert.rejects(setPin(child.id, "234567"), /Choose a parent/);
    const dashboardCode = await act("device_code");
    await as(4, true);
    assert.equal((await snap()).needs_pair, true);
    await assert.rejects(
      act("onboard", { parent: "Not a parent", children: ["Test"] }),
      /parent account/,
    );
    await act("pair_device", { code: dashboardCode.code });
    assert.equal((await snap()).needs_profile, true);
    await act("unlock_parent", { member_id: otherParent.id, pin: "123456" });
    assert.equal(
      (await snap()).me.id,
      otherParent.id,
      "shared account can provision an individually attributed second-parent PIN",
    );
    await assert.rejects(
      setPin(otherParent.id, "345678"),
      /parent setup account/,
    );
    await act("select_child", { member_id: child.id });
    assert.equal((await snap()).me.role, "child");
    await assert.rejects(
      act("bonus", {
        member_id: child.id,
        amount: 1,
        reason: "Self award",
        operation_key: uid(100),
      }),
      /Parent access/,
    );
    for (let i = 0; i < 5; i++)
      assert.match(
        (await act("unlock_parent", { member_id: s.me.id, pin: "000000" }))
          .error,
        /PIN did not match/,
      );
    assert.match(
      (await act("unlock_parent", { member_id: s.me.id, pin: "654321" })).error,
      /Too many attempts/,
    );
    await db.exec("reset role");
    await db.query(
      "update family_private.parent_pins set locked_until=statement_timestamp()-interval '1 second' where member_id=$1",
      [s.me.id],
    );
    await as(4, true);
    await act("unlock_parent", { member_id: s.me.id, pin: "654321" });
    assert.equal((await snap()).me.role, "parent");
    await assert.rejects(
      act("set_pin", { pin: "111111" }),
      /Sign in to your parent account/,
    );
    await act("select_child", { member_id: sibling.id });
    assert.equal((await snap()).me.role, "child");
    assert.equal((await snap()).accounts[0].member_id, sibling.id);
    await act("unlock_parent", { member_id: s.me.id, pin: "654321" });
    await act("lock_parent");
    assert.equal((await snap()).me.role, "child");
    await act("unlock_parent", { member_id: s.me.id, pin: "654321" });
    await db.exec("reset role");
    await db.exec(
      "update family_private.devices set parent_until=statement_timestamp()-interval '1 second'",
    );
    await as(4, true);
    assert.equal((await snap()).me.role, "child");
    await assert.rejects(
      db.query("select * from family_private.parent_pins"),
      /permission denied/,
    );
    await as(1);
    const parentMember = (await snap()).me.id;
    const childP = { member_id: child.id };
    const task = s.tasks[0],
      platform = s.platforms[0];
    assert.equal(s.jobs.length, 27);
    assert.equal(s.tasks.length, 13);
    assert.equal(s.accounts[0].balance, 3);
    await assert.rejects(
      act("onboard", { parent: "Again", children: ["Again"] }),
      /already belongs/,
    );
    // Choose two non-current weekdays so time-independent tests can exercise sessions.
    const dow = new Date(s.today + "T12:00:00Z").getUTCDay() || 7;
    const free = [1, 2, 3, 4, 5, 6, 7].filter((x) => x !== dow).slice(0, 2);
    await act("settings", {
      ...s.rules,
      free_days: free,
      window_start: "00:00",
      window_end: "23:59",
    });
    await assert.rejects(
      act("request_session", { ...childP, id: platform.id, duration: 15 }),
      /responsibilities/,
    );
    await assert.rejects(act("approve_day", childP), /still responsibilities/);
    const invitation = await act("invite", childP);
    await as(2);
    await act("join", { code: invitation.code });
    s = await snap();
    assert.equal(s.me.role, "child");
    assert.equal(s.members.length, 1);
    assert.equal(s.accounts.length, 1);
    await assert.rejects(
      act("bonus", {
        ...childP,
        amount: 1,
        reason: "Self award",
        operation_key: uid(99),
      }),
      /Parent access/,
    );
    await assert.rejects(act("settings", {}), /Parent access/);
    await assert.rejects(
      act("task", { member_id: sibling.id, id: task.id }),
      /private/,
    );
    for (const t of s.tasks) await act("task", { ...childP, id: t.id });
    await assert.rejects(act("approve_day", childP), /Parent access/);
    const job = s.jobs.find((j) => j.credits === 1);
    await act("request_job", { ...childP, id: job.id });
    s = await snap();
    const run = s.job_runs[0];
    await act("submit_job", { id: run.id });
    await assert.rejects(act("approve_job", { id: run.id }), /Parent access/);
    await as(1);
    await act("approve_day", childP);
    await act("approve_day", childP);
    s = await snap();
    assert.equal(
      s.ledger.filter((l) => l.member_id === child.id && l.kind === "daily")
        .length,
      1,
    );
    await act("approve_job", { id: run.id });
    await act("approve_job", { id: run.id });
    s = await snap();
    assert.equal(s.ledger.filter((l) => l.kind === "job").length, 1);
    assert.equal(s.accounts.find((a) => a.member_id === child.id).balance, 5);
    await assert.rejects(
      act("request_job", { ...childP, id: job.id }),
      /already helped/,
    );
    await act("bonus", {
      ...childP,
      amount: 1,
      reason: "Exceptional help",
      operation_key: uid(90),
    });
    await assert.rejects(
      act("bonus", {
        ...childP,
        amount: 1,
        reason: "Too much",
        operation_key: uid(91),
      }),
      /Daily earning|Daily bonus/,
    );
    await act("request_session", { ...childP, id: platform.id, duration: 15 });
    s = await snap();
    const session = s.sessions[0];
    await act("approve_session", { id: session.id });
    s = await snap();
    assert.equal(s.accounts.find((a) => a.member_id === child.id).reserved, 1);
    await act("cancel_session", { id: session.id });
    s = await snap();
    assert.equal(s.accounts.find((a) => a.member_id === child.id).reserved, 0);
    await act("request_session", { ...childP, id: platform.id, duration: 15 });
    s = await snap();
    const second = s.sessions[0];
    await act("approve_session", { id: second.id });
    await act("start_session", { id: second.id });
    await act("start_session", { id: second.id });
    s = await snap();
    assert.equal(
      s.ledger.filter((l) => l.operation_key === "session:" + second.id).length,
      1,
    );
    assert.equal(s.accounts.find((a) => a.member_id === child.id).reserved, 0);
    await act("finish_session", { id: second.id });
    await assert.rejects(
      act("request_session", { ...childP, id: platform.id, duration: 15 }),
      /break/,
    );
    await act("catalogue", {
      kind: "platform",
      title: "Test shared console",
      shared_console: true,
    });
    s = await snap();
    const sharedPlatform = s.platforms.find((p) => p.shared_console);
    await assert.rejects(
      act("request_session", {
        ...childP,
        id: sharedPlatform.id,
        duration: 15,
      }),
      /break/,
    );
    // Move only synthetic test timestamps to exercise later sessions without waiting.
    await db.exec("reset role");
    await db.query(
      "update fc_sessions set started_at=statement_timestamp()-interval '150 minutes',ends_at=statement_timestamp()-interval '135 minutes' where id=$1",
      [second.id],
    );
    await as(1);
    for (const t of s.tasks)
      await act("task", { member_id: sibling.id, id: t.id });
    await act("approve_day", { member_id: sibling.id });
    const beforePause = (await snap()).accounts.find(
      (a) => a.member_id === child.id,
    ).balance;
    await act("pause", { ...childP, reason: "Family plans" });
    await assert.rejects(
      act("request_session", {
        ...childP,
        id: sharedPlatform.id,
        duration: 15,
      }),
      /paused/,
    );
    assert.equal(
      (await snap()).accounts.find((a) => a.member_id === child.id).balance,
      beforePause,
    );
    await act("unpause", childP);
    await act("settings", {
      ...s.rules,
      free_days: [dow, ...free].slice(0, 2),
      window_start: "00:00",
      window_end: "23:59",
    });
    await assert.rejects(
      act("request_session", {
        ...childP,
        id: sharedPlatform.id,
        duration: 15,
      }),
      /gaming-free/,
    );
    await act("settings", {
      ...s.rules,
      free_days: free,
      window_start: "00:00",
      window_end: "00:01",
    });
    await assert.rejects(
      act("request_session", {
        ...childP,
        id: sharedPlatform.id,
        duration: 15,
      }),
      /Outside/,
    );
    await act("settings", {
      ...s.rules,
      free_days: free,
      window_start: "00:00",
      window_end: "23:59",
    });
    await act("request_session", {
      ...childP,
      id: sharedPlatform.id,
      duration: 15,
      other_member_id: sibling.id,
    });
    s = await snap();
    const shared = s.sessions[0];
    await assert.rejects(
      act("request_session", {
        member_id: sibling.id,
        id: sharedPlatform.id,
        duration: 15,
      }),
      /Another session/,
    );
    const balanceBeforeShared = s.accounts.find(
      (a) => a.member_id === child.id,
    ).balance;
    const siblingBeforeShared = s.accounts.find(
      (a) => a.member_id === sibling.id,
    ).balance;
    await act("approve_session", { id: shared.id });
    await act("start_session", { id: shared.id });
    s = await snap();
    assert.equal(
      s.accounts.find((a) => a.member_id === child.id).balance,
      balanceBeforeShared - 1,
    );
    assert.equal(
      s.accounts.find((a) => a.member_id === sibling.id).balance,
      siblingBeforeShared - 1,
    );
    assert.equal(
      s.sessions.find((x) => x.id === shared.id).duration,
      15,
      "one console allocation, not doubled",
    );
    await act("finish_session", { id: shared.id });
    await db.exec("reset role");
    await db.query(
      "update fc_sessions set started_at=statement_timestamp()-interval '120 minutes',ends_at=statement_timestamp()-interval '105 minutes' where id=$1",
      [shared.id],
    );
    await as(1);
    s = await snap();
    await act("settings", {
      ...s.rules,
      school_limit: 30,
      weekend_limit: 30,
      holiday_limit: 30,
      free_days: free,
    });
    await assert.rejects(
      act("request_session", { ...childP, id: platform.id, duration: 15 }),
      /Daily gaming time/,
    );
    const reward = s.rewards[0];
    await act("request_reward", { ...childP, id: reward.id });
    s = await snap();
    await act("approve_reward", { id: s.redemptions[0].id });
    await act("approve_reward", { id: s.redemptions[0].id });
    const before = (await snap()).accounts.find(
      (a) => a.member_id === child.id,
    ).balance;
    await act("pause", { ...childP, reason: "Family plans today" });
    assert.equal(
      (await snap()).accounts.find((a) => a.member_id === child.id).balance,
      before,
    );
    await act("unpause", childP);
    await as(3);
    assert.equal((await snap()).needs_onboarding, true);
    await assert.rejects(
      act("join", { code: invitation.code }),
      /expired or was used/,
    );
    await act("onboard", {
      parent: "Other household",
      children: ["Other child"],
    });
    assert.equal((await snap()).ledger.length, 0);
    await assert.rejects(act("approve_job", { id: run.id }), /no rows/);
    await as(1);
    await act("revoke_device", { device_id: uid(4) });
    await as(4, true);
    assert.equal((await snap()).needs_pair, true);
    assert.equal(
      (await db.query("select * from public.fc_accounts")).rows.length,
      0,
    );
    await assert.rejects(
      act("select_child", { member_id: child.id }),
      /Connect this dashboard/,
    );
    await assert.rejects(
      act("unlock_parent", { member_id: parentMember, pin: "654321" }),
      /Connect this dashboard/,
    );
    await db.exec("reset role; set role anon");
    await assert.rejects(
      db.query("select public.fc_snapshot()"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
