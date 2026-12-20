import { createClient } from "@supabase/supabase-js";
import { choreRoute } from "./chores.js";
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
function localDay() {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Adelaide",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"]
    .map((k) => parts.find((p) => p.type === k).value)
    .join("-");
}
export function createChoreCreditHandler({
  makeClient = createClient,
  readChores = choreRoute,
} = {}) {
  return async function (request, env) {
    const url = new URL(request.url);
    if (!request.headers.get("Cf-Access-Jwt-Assertion"))
      return json({ error: "Dashboard sign-in required" }, 401);
    if (!["GET", "POST"].includes(request.method))
      return json({ error: "Method not allowed" }, 405);
    if (
      request.headers.get("Sec-Fetch-Site") === "cross-site" ||
      (request.headers.get("Origin") &&
        request.headers.get("Origin") !== url.origin) ||
      (request.method === "POST" &&
        request.headers.get("Origin") !== url.origin)
    )
      return json({ error: "Invalid origin" }, 403);
    const authorization = request.headers.get("Authorization") || "";
    if (!/^Bearer [^\s]+$/.test(authorization))
      return json(
        { error: "Choose a profile or unlock parent mode first" },
        401,
      );
    if (
      !env.SUPABASE_URL ||
      !env.SUPABASE_PUBLISHABLE_KEY ||
      !env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")
    )
      return json(
        { error: "The Chores credit connector needs server configuration" },
        503,
      );
    let operation = "view",
      payload = {};
    if (request.method === "POST") {
      if (!request.headers.get("Content-Type")?.includes("application/json"))
        return json({ error: "JSON required" }, 415);
      const text = await request.text();
      if (new TextEncoder().encode(text).length > 65536)
        return json({ error: "Request too large" }, 413);
      try {
        const body = JSON.parse(text);
        operation = body.action;
        payload = body.payload || {};
      } catch {
        return json({ error: "Invalid JSON" }, 400);
      }
      if (!["approve", "configure"].includes(operation))
        return json({ error: "Invalid chores action" }, 400);
    }
    try {
      const options = {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      };
      const client = makeClient(
        env.SUPABASE_URL,
        env.SUPABASE_PUBLISHABLE_KEY,
        options,
      );
      const { data: authData, error: authError } = await client.auth.getUser(
        authorization.slice(7),
      );
      if (authError || !authData?.user?.id)
        return json(
          { error: "Your device sign-in expired. Reconnect the dashboard" },
          401,
        );
      const caller = authData.user.id;
      const admin = makeClient(
        env.SUPABASE_URL,
        env.SUPABASE_SECRET_KEY,
        options,
      );
      const rpc = async (op, source = {}) => {
        const { data, error } = await admin.rpc("fc_chore_bridge", {
          operation: op,
          caller_id: caller,
          payload,
          source,
        });
        if (error) {
          const e = new Error(
            error.code === "P0001"
              ? error.message
              : "The Chores credit connection is unavailable. Refresh and try again",
          );
          e.status = error.code === "P0001" ? 409 : 503;
          throw e;
        }
        return data;
      };
      // Resolve device revocation, active profile and PIN expiry before reading chores.
      const context = await rpc("context");
      if (operation !== "view" && context.member.role !== "parent")
        return json(
          { error: "Unlock parent mode to approve or configure chores" },
          403,
        );
      const day = localDay();
      const upstream = await readChores(
        new Request(url.origin + "/api/todoist/chores", {
          headers: {
            "Cf-Access-Jwt-Assertion": request.headers.get(
              "Cf-Access-Jwt-Assertion",
            ),
          },
        }),
        env,
      );
      if (!upstream.ok)
        return json(
          {
            error:
              "Could not read current Chores records. No credits were changed",
          },
          502,
        );
      const data = await upstream.json();
      if (!Array.isArray(data.chores))
        return json(
          {
            error:
              "Chores returned an invalid response. No credits were changed",
          },
          502,
        );
      if (day !== localDay())
        return json(
          { error: "The Adelaide date changed. Refresh before approving" },
          409,
        );
      const source = {
        project_id: env.TODOIST_CHORES_PROJECT_ID,
        environment: env.CHORE_HISTORY ? "local" : "hosted",
        day,
        // Only today's observations cross into Supabase; older history stays in R2.
        chores: data.chores.map((c) => ({
          id: c.id,
          title: c.title,
          people: c.people,
          slots: c.slots,
          days: c.days,
          trackingSince: c.trackingSince,
          completions: { [day]: c.completions?.[day] || {} },
        })),
      };
      return json(await rpc(operation, source));
    } catch (error) {
      return json(
        {
          error: error.status
            ? error.message
            : "Chores approval could not connect. No credits were changed",
        },
        error.status || 503,
      );
    }
  };
}
export const choreCredits = createChoreCreditHandler();
