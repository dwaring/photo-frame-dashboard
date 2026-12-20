import { test, expect, type Page } from "@playwright/test";
const parentId = "20000000-0000-0000-0000-000000000001",
  childId = "20000000-0000-0000-0000-000000000002";
function fixture(child = false) {
  return {
    device: child,
    profiles: [{ id: childId, display_name: "Test child", role: "child" }],
    parents: [{ id: parentId, display_name: "Test parent" }],
    me: {
      id: child ? childId : parentId,
      display_name: child ? "Test child" : "Test parent",
      role: child ? "child" : "parent",
    },
    members: child
      ? [{ id: childId, display_name: "Test child", role: "child" }]
      : [
          { id: parentId, display_name: "Test parent", role: "parent" },
          { id: childId, display_name: "Test child", role: "child" },
        ],
    rules: {
      name: "Test household",
      max_balance: 8,
      daily_earning_limit: 3,
      bonus_daily_limit: 1,
      daily_reward: 1,
      credit_minutes: 15,
      school_limit: 30,
      weekend_limit: 60,
      holiday_limit: 60,
      session_limit: 30,
      break_minutes: 60,
      free_days: [1, 4],
      window_start: "16:00:00",
      window_end: "19:00:00",
    },
    today: "2026-12-20",
    server_now: new Date().toISOString(),
    accounts: [{ member_id: childId, balance: 3, reserved: 0 }],
    tasks: [{ id: "task1", title: "Make bed", category: "Morning" }],
    completions: [] as {
      member_id: string;
      responsibility_id: string;
      status: string;
    }[],
    jobs: [
      {
        id: "job1",
        title: "Water pot plants",
        credits: 1,
        duration: 10,
        supervision: true,
        preapproval: false,
        frequency_days: 7,
      },
    ],
    job_runs: [],
    rewards: [
      { id: "reward1", title: "Choose the family board game", cost: 1 },
    ],
    redemptions: [],
    platforms: [
      { id: "platform1", title: "PlayStation 5", shared_console: false },
    ],
    sessions: [],
    session_members: [],
    restrictions: [],
    exceptions: [],
    ledger: [],
    audit: [],
  };
}
async function mock(page: Page, child = false) {
  const state = fixture(child);
  if (child) {
    const payload = Buffer.from(
      JSON.stringify({
        sub: childId,
        exp: Math.floor(Date.now() / 1000) + 3600,
        iat: Math.floor(Date.now() / 1000),
        role: "authenticated",
        is_anonymous: true,
      }),
    ).toString("base64url");
    await page.addInitScript(
      ({ payload, uid }) =>
        localStorage.setItem(
          "sb-bxecjnxcvarshlbkkkia-auth-token",
          JSON.stringify({
            access_token: "eyJhbGciOiJIUzI1NiJ9." + payload + ".test-only",
            refresh_token: "test-only",
            token_type: "bearer",
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            user: {
              id: uid,
              is_anonymous: true,
              aud: "authenticated",
              role: "authenticated",
              app_metadata: {},
              user_metadata: {},
              created_at: new Date().toISOString(),
            },
          }),
        ),
      { payload, uid: childId },
    );
  }
  const calls: { op: string; p: Record<string, unknown> }[] = [];
  const choreView = {
    configured: true,
    source_mismatch: false,
    environment: "hosted",
    today: state.today,
    version: 1,
    parent: !child,
    children: [
      {
        member_id: childId,
        name: "Test child",
        person: "harvey",
        requirements: [
          {
            task_id: "bed",
            slot: "morning",
            title: "Make bed",
            applicable: true,
            done: true,
            problem: null,
          },
        ],
        approved: false,
      },
    ],
    catalogue: [
      {
        id: "bed",
        title: "Make bed",
        people: ["harvey"],
        slots: ["morning"],
        days: ["sun"],
      },
    ],
  };
  await page.route("**/api/**", async (r) => {
    if (r.request().url().includes("/api/family-credits/chores")) {
      const body =
        r.request().method() === "POST" ? r.request().postDataJSON() : null;
      if (body?.action === "approve") {
        choreView.children[0].approved = true;
        Object.assign(state, { daily_approvals: [childId] });
        await r.fulfill({
          json: { approved: true, already_approved: false, awarded: 1 },
        });
      } else await r.fulfill({ json: choreView });
    } else if (r.request().url().includes("/api/todoist/chores"))
      await r.fulfill({
        json: { chores: [], unmapped: 0, syncedAt: new Date().toISOString() },
      });
    else await r.fulfill({ json: { connected: false, configured: false } });
  });
  await page.route("https://bxecjnxcvarshlbkkkia.supabase.co/**", async (r) => {
    const url = r.request().url();
    if (r.request().method() === "OPTIONS") {
      await r.fulfill({
        status: 200,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
        },
      });
      return;
    }
    if (url.includes("/auth/v1/token")) {
      const uid = child ? childId : parentId;
      const payload = Buffer.from(
        JSON.stringify({
          sub: uid,
          exp: Math.floor(Date.now() / 1000) + 3600,
          iat: Math.floor(Date.now() / 1000),
          role: "authenticated",
        }),
      ).toString("base64url");
      await r.fulfill({
        json: {
          access_token: "eyJhbGciOiJIUzI1NiJ9." + payload + ".test-only",
          refresh_token: "test-only",
          token_type: "bearer",
          expires_in: 3600,
          user: {
            id: uid,
            email: "test@example.invalid",
            aud: "authenticated",
            role: "authenticated",
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
          },
        },
      });
      return;
    }
    if (url.includes("fc_snapshot")) {
      await r.fulfill({ json: state });
      return;
    }
    if (url.includes("fc_action")) {
      const body = r.request().postDataJSON();
      calls.push(body);
      if (body.op === "task")
        state.completions.push({
          member_id: childId,
          responsibility_id: "task1",
          status: "submitted",
        });
      await r.fulfill({ json: {} });
      return;
    }
    await r.fulfill({ json: {} });
  });
  return calls;
}
test("child taps their profile without signing in and has one Chores entry point", async ({
  page,
}) => {
  const calls = await mock(page, true);
  await page.goto("/family-credits/");
  await expect(
    page.getByRole("heading", { name: "Who’s here today?" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Test child/ }).click();
  await expect(
    page.getByRole("heading", { name: "Hello, Test child." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Everyday chores" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open Chores", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mark complete: Make bed" }),
  ).toHaveCount(0);
  expect(calls.some((c) => c.op === "task")).toBe(false);
  await expect(
    page.getByRole("button", { name: "Parents", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Settings", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Rewards", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Choose the family board game" }),
  ).toBeVisible();
  await expect(page.locator("body")).toHaveJSProperty(
    "scrollWidth",
    await page.locator("body").evaluate((el) => el.clientWidth),
  );
});
test("dashboard menu opens Credits inside the existing kiosk shell", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#home");
  await page.getByRole("button", { name: "Credits", exact: true }).click();
  await expect(page).toHaveURL(/#family-credits$/);
  const frame = page.frameLocator('iframe[title="Family Credits"]');
  await expect(
    frame.getByRole("heading", { name: "Create parent access" }),
  ).toBeVisible();
  await frame
    .getByRole("button", { name: "Already set up? Sign in", exact: true })
    .click();
  await frame.getByLabel("Email", { exact: true }).fill("test@example.invalid");
  await frame.getByLabel("Password", { exact: true }).fill("test-password-123");
  await frame.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    frame.getByRole("heading", { name: "Hello, Test child." }),
  ).toBeVisible();
  await frame.getByRole("button", { name: "Parents", exact: true }).click();
  await expect(
    frame.getByRole("heading", { name: "Ready for your approval" }),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("credits-in-dashboard.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Shopping", exact: true }).click();
  await expect(page.locator('iframe[title="Family Credits"]')).toHaveCount(0);
});
