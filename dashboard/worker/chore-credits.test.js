import { test } from "node:test";
import assert from "node:assert/strict";
import { createChoreCreditHandler } from "./chore-credits.js";
const env = {
  SUPABASE_URL: "https://test.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_server_only",
  TODOIST_CHORES_PROJECT_ID: "project1",
};
const origin = "https://dashboard.example";
function request(body, headers = {}, method) {
  return new Request(origin + "/api/family-credits/chores", {
    method: method || (body ? "POST" : "GET"),
    headers: {
      "Cf-Access-Jwt-Assertion": "access",
      Authorization: "Bearer user-token",
      ...(body ? { Origin: origin, "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
function fixture({
  role = "parent",
  authError = false,
  sourceError = false,
  mutationError = false,
} = {}) {
  const calls = [];
  let reads = 0;
  const handler = createChoreCreditHandler({
    makeClient: (_url, key) =>
      key === env.SUPABASE_PUBLISHABLE_KEY
        ? {
            auth: {
              getUser: async (token) => {
                assert.equal(token, "user-token");
                return authError
                  ? { error: { message: "expired" } }
                  : { data: { user: { id: "verified-user" } } };
              },
            },
          }
        : {
            rpc: async (name, args) => {
              assert.equal(name, "fc_chore_bridge");
              calls.push(args);
              if (args.operation === "context")
                return { data: { member: { role } } };
              if (mutationError)
                return {
                  error: {
                    code: "P0001",
                    message: "Parent access expired. Unlock parent mode again",
                  },
                };
              return {
                data: {
                  configured: true,
                  approved: args.operation === "approve",
                },
              };
            },
          },
    readChores: async (req) => {
      reads++;
      assert.equal(req.method, "GET");
      return sourceError
        ? Response.json({ error: "unavailable" }, { status: 502 })
        : Response.json({
            chores: [
              { id: "real-source-task", title: "Make bed", completions: {} },
            ],
          });
    },
  });
  return { handler, calls, reads: () => reads };
}
test("requires Access, same origin and a user token before reading source records", async () => {
  const f = fixture();
  assert.equal(
    (await f.handler(request(null, { "Cf-Access-Jwt-Assertion": "" }), env))
      .status,
    401,
  );
  assert.equal(
    (await f.handler(request(null, { Authorization: "" }), env)).status,
    401,
  );
  assert.equal(
    (
      await f.handler(
        request({ action: "approve" }, { Origin: "https://other.example" }),
        env,
      )
    ).status,
    403,
  );
  assert.equal((await f.handler(request(null, {}, "PUT"), env)).status, 405);
  assert.equal(f.reads(), 0);
  assert.equal(f.calls.length, 0);
});
test("verifies Auth identity and rejects child configuration or approval", async () => {
  const expired = fixture({ authError: true });
  assert.equal((await expired.handler(request(), env)).status, 401);
  assert.equal(expired.reads(), 0);
  const child = fixture({ role: "child" });
  assert.equal(
    (await child.handler(request({ action: "approve" }), env)).status,
    403,
  );
  assert.equal(child.reads(), 0);
  assert.equal((await child.handler(request(), env)).status, 200);
});
test("approval source and caller are server supplied, not browser supplied", async () => {
  const f = fixture();
  const response = await f.handler(
    request({
      action: "approve",
      caller_id: "forged",
      source: { chores: [{ id: "fake-task" }] },
      payload: { member_id: "kid", version: 1 },
    }),
    env,
  );
  assert.equal(response.status, 200);
  const approval = f.calls.find((c) => c.operation === "approve");
  assert.equal(approval.caller_id, "verified-user");
  assert.equal(approval.source.chores[0].id, "real-source-task");
  assert.equal(approval.source.project_id, "project1");
  assert.equal(approval.source.environment, "hosted");
  assert.equal(f.reads(), 1);
  const body = await response.text();
  assert.ok(!body.includes(env.SUPABASE_SECRET_KEY));
  assert.ok(!body.includes("user-token"));
});
test("source failures and expired PIN grants cannot make an approval", async () => {
  const broken = fixture({ sourceError: true });
  assert.equal(
    (await broken.handler(request({ action: "approve" }), env)).status,
    502,
  );
  assert.equal(broken.calls.filter((c) => c.operation === "approve").length, 0);
  const expired = fixture({ mutationError: true });
  assert.equal(
    (await expired.handler(request({ action: "approve" }), env)).status,
    409,
  );
  const missing = fixture();
  assert.equal(
    (await missing.handler(request(), { ...env, SUPABASE_SECRET_KEY: "" }))
      .status,
    503,
  );
  assert.equal(missing.reads(), 0);
});
test("labels local history distinctly and never accepts browser-provided history", async () => {
  const f = fixture();
  assert.equal(
    (await f.handler(request(), { ...env, CHORE_HISTORY: {} })).status,
    200,
  );
  assert.equal(f.calls.at(-1).source.environment, "local");
});
