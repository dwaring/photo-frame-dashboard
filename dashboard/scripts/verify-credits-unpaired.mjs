// Explicit hosted smoke test: creates one temporary anonymous Auth identity,
// never a household/profile, signs it out and deletes only that identity.
import { createClient } from "@supabase/supabase-js";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const [url, key, permission] = process.argv.slice(2);
if (
  !url ||
  !key?.startsWith("sb_publishable_") ||
  permission !== "--allow-temporary-auth-user"
)
  throw new Error(
    "Provide URL, publishable key and --allow-temporary-auth-user. This creates and cleans up one hosted test identity.",
  );
const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let userId,
  passed = false;
try {
  const { data, error } = await client.auth.signInAnonymously({
    options: { data: { verification: "family-credits-unpaired-smoke" } },
  });
  if (error) throw error;
  userId = data.user?.id;
  assert.match(userId ?? "", /^[a-f0-9-]{36}$/i);
  const { data: snapshot, error: snapshotError } =
    await client.rpc("fc_snapshot");
  if (snapshotError) throw snapshotError;
  assert.equal(snapshot.needs_pair, true);
  console.log("Unpaired device receives setup only: PASS");
  for (const table of [
    "fc_households",
    "fc_members",
    "fc_accounts",
    "fc_ledger",
  ]) {
    const { data: rows, error: readError } = await client
      .from(table)
      .select("*")
      .limit(1);
    if (readError) throw readError;
    assert.equal(rows.length, 0);
    console.log(table + " hidden from unpaired device: PASS");
  }
  const { error: writeError } = await client.rpc("fc_action", {
    op: "bonus",
    p: {},
  });
  assert.ok(writeError, "unpaired writes must be rejected");
  console.log("Unpaired device credit operation rejected: PASS");
  const {error:pinError}=await client.rpc('fc_set_parent_pin',{member_id:userId,pin:'012345'});
  assert.equal(pinError?.code,'P0001');
  console.log('Unpaired device cannot set parent PINs: PASS');
  passed = true;
} finally {
  if (userId) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error)
      console.log(
        "Test sign-out could not be confirmed; cleanup still required.",
      );
    const dir = await mkdtemp(join(tmpdir(), "credits-unpaired-"));
    try {
      // Refuse deletion if it has somehow become a real household member/device.
      const sql = `do $$begin
if exists(select 1 from public.fc_members where user_id='${userId}') or exists(select 1 from family_private.devices where user_id='${userId}') then raise exception 'Refusing cleanup of a linked identity'; end if;
delete from auth.users where id='${userId}' and is_anonymous=true;
end$$;`;
      const file = join(dir, "cleanup.sql");
      await writeFile(file, sql, { mode: 0o600 });
      const child = spawnSync(
        process.execPath,
        [
          "node_modules/supabase/dist/supabase.js",
          "db",
          "query",
          "--remote",
          "--yes",
          "--file",
          file,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      );
      if (child.status !== 0) {
        console.error(child.stderr || child.stdout);
        console.error("Cleanup SQL retained at " + file);
        throw new Error(
          "Temporary identity cleanup failed; do not rerun until cleaned up.",
        );
      }
      console.log("Temporary identity signed out and removed: PASS");
      await rm(dir, { recursive: true, force: true });
    } catch (error) {
      throw error;
    }
  }
}
if (!passed) process.exitCode = 1;
