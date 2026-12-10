import type { Activity, Dashboard, OrganizationDetail } from "../api/types";
import { toIsoDate } from "../lib/format";

/** An ISO date the given number of days from today, so follow-up wording stays the same on any day. */
export function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

export function activity(id: number, extra: Partial<Activity> = {}): Activity {
  return {
    id,
    type: "note",
    kind: "manual",
    contact_id: null,
    contact_name: null,
    deal_id: null,
    deal_name: null,
    description: `Activity ${id}`,
    occurred_at: "2026-03-15T10:30:00",
    follow_up_date: null,
    done: false,
    created_by_name: "Sample data",
    updated_by_name: "Sample data",
    ...extra,
  };
}

export function organizationDetail(extra: Partial<OrganizationDetail> = {}): OrganizationDetail {
  return {
    id: 1,
    name: "Cobalt",
    website: "cobalt.com",
    industry: "Software",
    notes: "Renews in spring",
    created_by_name: "Sample data",
    updated_by_name: "Sample data",
    contact_count: 0,
    deal_count: 0,
    contacts: [],
    deals: [],
    ...extra,
  };
}

export function emptyDashboard(): Dashboard {
  return {
    tiles: {
      revenue_won_month_cents: 0,
      deals_won_month: 0,
      open_pipeline_cents: 0,
      expected_revenue_cents: 0,
      open_deal_count: 0,
    },
    won_by_month: [],
    pipeline: [],
    funnel: [],
    follow_ups: { overdue: [], upcoming: [] },
    recent_activity: [],
  };
}

/** A failed API reply in the server's one error shape. */
export function refusal(status: number, detail: string): Response {
  return new Response(JSON.stringify({ detail }), { status });
}
