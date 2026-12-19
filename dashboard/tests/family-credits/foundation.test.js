import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("foundation migration: ledger limits, rollback, permissions and local dates", async () => {
  const db = new PGlite();
  const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  await db.waitReady;
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
    await db.exec(
      await readFile(
        new URL(
          "../../supabase/migrations/20261219222100_family_credits_foundation.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(`insert into auth.users values ('${id(11)}'), ('${id(12)}'), ('${id(13)}');
      insert into fc_households(id,name) values ('${id(1)}','Test household'), ('${id(2)}','Other household');
      insert into fc_members(id,household_id,user_id,display_name,role) values
      ('${id(3)}','${id(1)}','${id(11)}','Parent','parent'),
      ('${id(4)}','${id(1)}','${id(12)}','Child','child'),
      ('${id(5)}','${id(1)}',null,'Sibling','child'),
      ('${id(6)}','${id(2)}','${id(13)}','Other parent','parent');
      insert into fc_accounts(member_id,household_id) values ('${id(4)}','${id(1)}'), ('${id(5)}','${id(1)}');`);
    const post = (amount, kind, key, actor = id(3)) =>
      db.query(
        `insert into fc_ledger
      (household_id,member_id,actor_id,amount,kind,reason,operation_key)
      values ($1,$2,$3,$4,$5,'Test reason',$6)`,
        [id(1), id(4), actor, amount, kind, key],
      );
    const balance = async () =>
      (
        await db.query("select balance from fc_accounts where member_id=$1", [
          id(4),
        ])
      ).rows[0].balance;
    await post(1, "daily", "daily-a");
    await assert.rejects(post(1, "daily", "daily-b"), /unique/);
    assert.equal(
      await balance(),
      1,
      "failed duplicate award rolled back balance",
    );
    await post(2, "job", "job-a");
    await assert.rejects(post(1, "job", "job-b"), /Daily earning/);
    await assert.rejects(post(1, "job", "job-a"), /Daily earning|unique/);
    await assert.rejects(post(-4, "redemption", "negative"), /balance limit/);
    await assert.rejects(
      post(1, "bonus", "wrong-parent", id(6)),
      /parent must/,
    );
    await assert.rejects(post(1, "bonus", "child-actor", id(4)), /parent must/);
    await post(5, "introductory", "intro");
    await assert.rejects(post(1, "introductory", "over-bank"), /balance limit/);
    await post(-1, "correction", "fix");
    assert.equal(await balance(), 7);
    await assert.rejects(
      db.exec("update fc_ledger set reason='edited'"),
      /immutable/,
    );
    await assert.rejects(db.exec("delete from fc_ledger"), /immutable/);
    await assert.rejects(db.exec("truncate fc_ledger"), /immutable/);
    await db.exec(
      `set role authenticated; select set_config('request.jwt.claim.sub','${id(12)}',false);`,
    );
    assert.equal(
      (await db.query("select * from fc_accounts")).rows.length,
      1,
      "child sees own account",
    );
    assert.equal(
      (await db.query("select * from fc_members")).rows.length,
      1,
      "child sees own profile",
    );
    assert.equal(
      (await db.query("select * from fc_households")).rows.length,
      0,
    );
    await assert.rejects(
      db.exec("update fc_accounts set balance=100"),
      /permission denied/,
    );
    await assert.rejects(post(1, "bonus", "unauthorised"), /permission denied/);
    await db.exec(
      `select set_config('request.jwt.claim.sub','${id(11)}',false)`,
    );
    assert.equal(
      (await db.query("select * from fc_accounts")).rows.length,
      2,
      "parent sees household",
    );
    assert.equal(
      (await db.query("select * from fc_members")).rows.length,
      3,
      "other household excluded",
    );
    await db.exec(
      `select set_config('request.jwt.claim.sub','${id(13)}',false)`,
    );
    assert.equal(
      (await db.query("select * from fc_ledger")).rows.length,
      0,
      "other household cannot read ledger",
    );
    await db.exec("reset role; set role anon");
    await assert.rejects(
      db.query("select * from fc_accounts"),
      /permission denied/,
    );
    await db.exec("reset role");
    const dates = await db.query(`select
      ('2026-10-03 14:29:59+00'::timestamptz at time zone 'Australia/Adelaide')::date::text as before,
      ('2026-10-03 14:30:00+00'::timestamptz at time zone 'Australia/Adelaide')::date::text as after,
      ('2026-12-19 13:30:00+00'::timestamptz at time zone 'Australia/Adelaide')::date::text as summer`);
    assert.deepEqual(dates.rows[0], {
      before: "2026-10-03",
      after: "2026-10-04",
      summer: "2026-12-20",
    });
  } finally {
    await db.close();
  }
});
