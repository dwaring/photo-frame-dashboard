import { describe, it, expect } from "vitest";
import {
  money,
  countdown,
  dateLabel,
  earningRoom,
  hasDailyApproval,
} from "./domain";
import type { Snapshot } from "./types";
describe("credit display and persisted timers", () => {
  it("uses clear singular and plural labels", () => {
    expect(money(1)).toBe("1 credit");
    expect(money(3)).toBe("3 credits");
  });
  it("derives a timer from an absolute end and never goes negative", () => {
    expect(
      countdown("2026-12-20T01:30:00Z", Date.parse("2026-12-20T01:15:00Z")),
    ).toBe(900);
    expect(
      countdown("2026-12-20T01:30:00Z", Date.parse("2026-12-20T01:31:00Z")),
    ).toBe(0);
  });
  it("formats dates for Australia", () =>
    expect(dateLabel("2026-12-20")).toBe("20 Dec"));
  it("does not let spending replenish the daily earning allowance", () => {
    const s = {
      today: "2026-12-20",
      rules: { daily_earning_limit: 3, max_balance: 8 },
      accounts: [{ member_id: "a", balance: 2 }],
      ledger: [
        { member_id: "a", amount: 3, kind: "job", local_day: "2026-12-20" },
        {
          member_id: "a",
          amount: -2,
          kind: "redemption",
          local_day: "2026-12-20",
        },
      ],
    } as Snapshot;
    expect(earningRoom(s, "a")).toBe(0);
  });
});

describe("daily approval stays separate from the Chores checklist", () => {
  it("needs a recorded approval for the selected child on the Adelaide day", () => {
    const s = {
      today: "2026-12-20",
      audit: [
        {
          subject_id: "sibling",
          action: "daily_approved",
          created_at: "2026-12-19T14:00:00Z",
        },
        {
          subject_id: "child",
          action: "daily_approved",
          created_at: "2026-12-18T14:00:00Z",
        },
      ],
    } as Snapshot;
    expect(hasDailyApproval(s, "child")).toBe(false);
    s.audit.push({
      id: 3,
      subject_id: "child",
      action: "daily_approved",
      created_at: "2026-12-19T14:00:00Z",
    });
    expect(hasDailyApproval(s, "child")).toBe(true);
  });
});

describe("authoritative daily eligibility", () => {
  it("uses the dedicated server approval list even when recent audit activity is truncated", () => {
    const s = {
      today: "2026-12-20",
      daily_approvals: ["child"],
      audit: [],
    } as unknown as Snapshot;
    expect(hasDailyApproval(s, "child")).toBe(true);
    expect(hasDailyApproval(s, "sibling")).toBe(false);
    s.daily_approvals = [];
    s.audit = [
      {
        id: 1,
        subject_id: "child",
        action: "daily_approved",
        created_at: "2026-12-19T14:00:00Z",
      },
    ];
    expect(hasDailyApproval(s, "child")).toBe(false);
  });
});

import { clockLabel, eligibility } from "./domain";
describe("instructions for young readers", () => {
  it("uses familiar am/pm play times, including noon and midnight", () => {
    expect(clockLabel("16:00:00")).toBe("4pm");
    expect(clockLabel("19:30:00")).toBe("7:30pm");
    expect(clockLabel("12:00:00")).toBe("12pm");
    expect(clockLabel("00:05:00")).toBe("12:05am");
  });
  it("clearly distinguishes waiting for approval from an approved play window", () => {
    const s = {
      today: "2026-12-20",
      daily_approvals: [],
      restrictions: [],
      exceptions: [],
      rules: {
        free_days: [],
        window_start: "16:00:00",
        window_end: "19:00:00",
      },
    } as unknown as Snapshot;
    const playTime = Date.parse("2026-12-20T06:00:00Z");
    expect(eligibility(s, "child", playTime)).toBe(
      "Waiting for a grown-up to approve today’s chores.",
    );
    s.daily_approvals = ["child"];
    expect(eligibility(s, "child", playTime)).toContain("Chores approved!");
    expect(
      eligibility(s, "child", Date.parse("2026-12-20T00:00:00Z")),
    ).toContain("4pm–7pm");
  });
});
