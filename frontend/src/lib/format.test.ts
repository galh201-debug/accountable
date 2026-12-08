import { describe, expect, it } from "vitest";
import { followUpText, formatDate, formatMoney, formatMoneyShort, parseDollars, plural } from "./format";
import { impactMessage } from "./impact";

describe("R-DATA-2 money", () => {
  it("shows whole cents as dollars with the currency", () => {
    expect(formatMoney(1_240_000)).toBe("$12,400 USD");
    expect(formatMoney(0)).toBe("$0 USD");
    expect(formatMoney(5)).toBe("$0.05 USD");
  });

  it("shows cents only when there are some", () => {
    expect(formatMoney(1_240_050)).toBe("$12,400.50 USD");
    expect(formatMoney(100_000_000)).toBe("$1,000,000 USD");
  });

  it("has a short form for chart axes", () => {
    expect(formatMoneyShort(1_240_000)).toBe("$12.4k");
    expect(formatMoneyShort(100_000_000)).toBe("$1M");
    expect(formatMoneyShort(50_000)).toBe("$500");
  });

  it("reads typed amounts into cents", () => {
    expect(parseDollars("12400")).toBe(1_240_000);
    expect(parseDollars("$12,400.50")).toBe(1_240_050);
    expect(parseDollars("12400 USD")).toBe(1_240_000);
    expect(parseDollars("0.1")).toBe(10);
    expect(parseDollars("twelve")).toBeNull();
    expect(parseDollars("-5")).toBeNull();
    expect(parseDollars("1.234")).toBeNull();
    expect(parseDollars("")).toBeNull();
  });
});

describe("dates", () => {
  it("R-DATA-2 formats a date as 12 Mar 2026", () => {
    expect(formatDate("2026-03-12")).toBe("12 Mar 2026");
    expect(formatDate("2026-12-01T09:30:00")).toBe("1 Dec 2026");
    expect(formatDate(null)).toBe("No date");
  });

  it("R-DET-6 gives relative wording for follow-ups", () => {
    const today = "2026-03-15";
    expect(followUpText("2026-03-15", today)).toBe("Due today");
    expect(followUpText("2026-03-16", today)).toBe("Due tomorrow");
    expect(followUpText("2026-03-20", today)).toBe("Due in 5 days");
    expect(followUpText("2026-03-14", today)).toBe("1 day overdue");
    expect(followUpText("2026-03-12", today)).toBe("3 days overdue");
    expect(followUpText("2026-06-01", today)).toBe("Due 1 Jun 2026");
  });

  it("handles month and year boundaries", () => {
    expect(followUpText("2026-01-01", "2025-12-31")).toBe("Due tomorrow");
    expect(followUpText("2026-02-28", "2026-03-02")).toBe("2 days overdue");
  });
});

describe("R-TBL-5 delete confirmation wording", () => {
  it("organizations say what is kept and unlinked", () => {
    expect(impactMessage("organizations", { contacts: 3, deals: 2 })).toContain(
      "3 contacts and 2 deals will be kept and unlinked",
    );
    expect(impactMessage("organizations", { contacts: 1, deals: 0 })).toContain("1 contact will be kept and unlinked");
    expect(impactMessage("organizations", { contacts: 0, deals: 0 })).toBe("It has no contacts or deals.");
  });

  it("contacts and deals say how many activities are deleted", () => {
    expect(impactMessage("contacts", { activities: 4, deals_cleared: 0 })).toBe("4 activities will be deleted.");
    expect(impactMessage("contacts", { activities: 1, deals_cleared: 2 })).toBe(
      "1 activity will be deleted. 2 deals will be kept with no main contact.",
    );
    expect(impactMessage("deals", { activities: 0 })).toBe("0 activities will be deleted.");
  });

  it("plural helper", () => {
    expect(plural(1, "deal")).toBe("1 deal");
    expect(plural(2, "deal")).toBe("2 deals");
  });
});
