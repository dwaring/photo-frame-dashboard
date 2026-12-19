import { describe, it, expect } from "vitest";
import { money, countdown, dateLabel, earningRoom } from "./domain";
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
