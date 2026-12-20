import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
async function fixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.waitReady;
  const uid = (n) => `40000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select '{"is_anonymous":false}'::jsonb$$;
 grant usage on schema auth to authenticated;grant execute on function auth.uid(),auth.jwt() to authenticated;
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
  const as = async (role, n = 1) =>
    db.exec(
      `reset role;set role ${role};select set_config('request.jwt.claim.sub','${uid(n)}',false);`,
    );
  await as("authenticated");
  await db.query("select fc_action($1,$2::jsonb)", [
    "onboard",
    JSON.stringify({
      parent: "Parent",
      other_parent: "Other parent",
      children: ["Harvey", "Frankie"],
      introductory: true,
    }),
  ]);
  const snap = async () =>
    (await db.query("select fc_snapshot() as data")).rows[0].data;
  const state = await snap();
  const harvey = state.members.find((x) => x.display_name === "Harvey"),
    frankie = state.members.find((x) => x.display_name === "Frankie");
  await db.exec("reset role");
  await db.query("update fc_members set user_id=$1 where id=$2", [
    uid(2),
    harvey.id,
  ]);
  await as("service_role");
  const source = {
    project_id: "project1",
    environment: "local",
    day: state.today,
    chores: [
      {
        id: "bed",
        title: "Make bed",
        people: ["harvey", "frankie"],
        slots: ["morning", "evening"],
        days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
        trackingSince: "2026-01-01",
        completions: {
          [state.today]: { morning: { harvey: { by: "harvey" } } },
        },
      },
    ],
  };
  const call = async (
    operation,
    payload = {},
    observations = source,
    caller = 1,
  ) =>
    (
      await db.query(
        "select fc_chore_bridge($1,$2,$3::jsonb,$4::jsonb) as data",
        [
          operation,
          uid(caller),
          JSON.stringify(payload),
          JSON.stringify(observations),
        ],
      )
    ).rows[0].data;
  const config = {
    version: 0,
    children: [
      {
        member_id: harvey.id,
        person: "harvey",
        required: [{ task_id: "bed", slot: "morning" }],
      },
      {
        member_id: frankie.id,
        person: "frankie",
        required: [{ task_id: "bed", slot: "morning" }],
      },
    ],
  };
  return { db, as, snap, call, source, config, state, harvey, frankie, uid };
}
test("actual Chores records drive parent approval, one daily credit and eligibility", async () => {
  const f = await fixture();
  const { db, as, snap, call, source, config, state, harvey, frankie } = f;
  try {
    await assert.rejects(call("configure", config, source, 2), /Parent access/);
    const configured = await call("configure", config);
    assert.equal(configured.configured, true);
    assert.equal(configured.version, 1);
    const childView = await call("view", {}, source, 2);
    assert.equal(childView.children.length, 1);
    assert.equal(childView.catalogue.length, 0);
    assert.equal(childView.children[0].requirements[0].done, true);
    await as("authenticated", 2);
    await assert.rejects(
      call("approve", { member_id: harvey.id, version: 1 }, source, 1),
      /permission denied/,
    );
    await as("service_role");
    await assert.rejects(
      call("approve", { member_id: harvey.id, version: 1 }, source, 2),
      /Parent access/,
    );
    await assert.rejects(
      call("approve", { member_id: harvey.id, version: 0 }),
      /changed/,
    );
    await assert.rejects(
      call(
        "approve",
        { member_id: harvey.id, version: 1 },
        { ...source, environment: "hosted" },
      ),
      /Connect the required/,
    );
    await assert.rejects(
      call(
        "approve",
        { member_id: harvey.id, version: 1 },
        { ...source, day: "2020-01-01" },
      ),
      /not current/,
    );
    await assert.rejects(
      call(
        "approve",
        { member_id: harvey.id, version: 1 },
        { ...source, chores: [] },
      ),
      /no longer available/,
    );
    await assert.rejects(
      call("approve", { member_id: frankie.id, version: 1 }),
      /not finished/,
    );
    await db.exec("reset role");
    const otherParent = state.members.find(
      (m) => m.role === "parent" && m.id !== state.me.id,
    );
    await db.query(
      "insert into family_private.devices(user_id,household_id,active_child,parent_id,parent_until) values($1,$2,$3,$4,statement_timestamp()+interval '5 minutes')",
      [f.uid(3), state.rules.id, harvey.id, otherParent.id],
    );
    await as("service_role");
    const approved = await call(
      "approve",
      { member_id: harvey.id, version: 1 },
      source,
      3,
    );
    assert.equal(approved.awarded, 1);
    assert.equal(approved.already_approved, false);
    const retry = await call("approve", { member_id: harvey.id, version: 1 });
    assert.equal(retry.already_approved, true);
    await db.exec("reset role");
    assert.equal(
      (
        await db.query(
          "select approved_by from family_private.chore_approvals where member_id=$1",
          [harvey.id],
        )
      ).rows[0].approved_by,
      otherParent.id,
    );
    await db.exec(
      "update family_private.devices set parent_until=statement_timestamp()-interval '1 second'",
    );
    await as("service_role");
    await assert.rejects(
      call("approve", { member_id: frankie.id, version: 1 }, source, 3),
      /Parent access/,
    );
    await as("authenticated");
    let s = await snap();
    assert.equal(s.accounts.find((a) => a.member_id === harvey.id).balance, 4);
    assert.deepEqual(s.daily_approvals, [harvey.id]);
    assert.equal(s.ledger.filter((l) => l.kind === "daily").length, 1);
    await as("service_role");
    await assert.rejects(
      call("approve", {
        member_id: frankie.id,
        version: 1,
        exemptions: [{ task_id: "bed", slot: "morning", reason: "" }],
      }),
      /Give a reason/,
    );
    await call("approve", {
      member_id: frankie.id,
      version: 1,
      exemptions: [
        { task_id: "bed", slot: "morning", reason: "Not needed while unwell" },
      ],
    });
    await as("authenticated");
    s = await snap();
    assert.equal(s.daily_approvals.length, 2);
    assert.equal(s.accounts.find((a) => a.member_id === frankie.id).balance, 4);
    await db.exec("reset role");
    const approval = (
      await db.query(
        "select * from family_private.chore_approvals where member_id=$1",
        [frankie.id],
      )
    ).rows[0];
    assert.equal(approval.exemptions[0].reason, "Not needed while unwell");
    await assert.rejects(
      db.exec("delete from family_private.chore_approvals"),
      /immutable/,
    );
    // Evening is not part of the selected pre-gaming requirement; no duplicate routine is created.
    assert.equal(approval.observations.length, 1);
    assert.equal(approval.observations[0].slot, "morning");
    await as("service_role");
    const stale = { ...config, version: 0 };
    await assert.rejects(call("configure", stale), /changed/);
    await as("authenticated", 4);
    await db.query("select fc_action($1,$2::jsonb)", [
      "onboard",
      JSON.stringify({ parent: "Other household", children: ["Other child"] }),
    ]);
    await as("service_role");
    await assert.rejects(call("view", {}, source, 4), /different household/);
    await db.exec("reset role;set role anon");
    await assert.rejects(
      db.query("select fc_chore_bridge($1,$2,$3,$4)", [
        "view",
        f.uid(1),
        "{}",
        "{}",
      ]),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
test("bank/earning caps preserve daily eligibility without over-awarding", async () => {
  const f = await fixture();
  const { db, as, snap, call, source, config, state, harvey, frankie } = f;
  try {
    await call("configure", config);
    await db.exec("reset role");
    await db.query(
      "insert into fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values ($1,$2,$3,5,'introductory','Synthetic bank cap setup','cap-test')",
      [state.rules.id, harvey.id, state.me.id],
    );
    await db.query(
      "insert into fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values ($1,$2,$3,3,'job','Synthetic earning cap setup','earn-test')",
      [state.rules.id, frankie.id, state.me.id],
    );
    source.chores[0].completions[state.today].morning.frankie = {
      by: "frankie",
    };
    await as("service_role");
    assert.equal(
      (await call("approve", { member_id: harvey.id, version: 1 })).awarded,
      0,
    );
    assert.equal(
      (await call("approve", { member_id: frankie.id, version: 1 })).awarded,
      0,
    );
    await as("authenticated");
    const s = await snap();
    assert.equal(s.daily_approvals.length, 2);
    assert.equal(s.accounts.find((a) => a.member_id === harvey.id).balance, 8);
    assert.equal(s.accounts.find((a) => a.member_id === frankie.id).balance, 6);
    assert.equal(s.ledger.filter((l) => l.kind === "daily").length, 0);
  } finally {
    await db.close();
  }
});

test('legacy named checkmarks count without optional attribution metadata',async()=>{const f=await fixture();try{f.source.chores[0].completions[f.state.today].morning.harvey={};await f.call('configure',f.config);const view=await f.call('view',{},f.source,2);assert.equal(view.children[0].requirements[0].done,true);const result=await f.call('approve',{member_id:f.harvey.id,version:1});assert.equal(result.awarded,1)}finally{await f.db.close()}});

test('required chore selections persist across reloads and subsequent edits', async () => {
  const f = await fixture();
  try {
    await f.call('configure', f.config);
    const edit = structuredClone(f.config);
    edit.version = 1;
    edit.children[1].required = [{ task_id: 'bed', slot: 'evening' }];
    await f.call('configure', edit);
    const reloaded = await f.call('view');
    assert.equal(reloaded.version, 2);
    assert.deepEqual(reloaded.children.find(c => c.member_id === f.frankie.id).requirements.map(r => ({ task_id: r.task_id, slot: r.slot })), edit.children[1].required);
    await assert.rejects(f.call('configure', edit), /changed/);
    const afterRejectedSave = await f.call('view');
    assert.deepEqual(afterRejectedSave.children, reloaded.children);
  } finally {
    await f.db.close();
  }
});
