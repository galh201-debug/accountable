import type { ActivityType, Stage, Status } from "../lib/stages";

/** Who added a record and who last changed it, by name. */
export interface Authored {
  created_by_name: string;
  updated_by_name: string;
}

export interface Organization extends Authored {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  deal_count: number;
}

export interface Contact extends Authored {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  status: Status;
  organization_id: number | null;
  organization_name: string | null;
}

export interface Deal extends Authored {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  stage: Stage;
  value_cents: number;
  probability: number;
  expected_revenue_cents: number;
  close_date: string | null;
  position: number;
  late: boolean;
}

export interface Activity extends Authored {
  id: number;
  type: ActivityType;
  kind: "manual" | "stage_change";
  contact_id: number | null;
  contact_name: string | null;
  deal_id: number | null;
  deal_name: string | null;
  description: string | null;
  occurred_at: string;
  follow_up_date: string | null;
  done: boolean;
}

export interface OrganizationDetail extends Organization {
  contacts: Contact[];
  deals: Deal[];
}
export interface ContactDetail extends Contact {
  deals: Deal[];
  timeline: Activity[];
}
export interface DealDetail extends Deal {
  timeline: Activity[];
}

export interface Column {
  stage: Stage;
  count: number;
  value_cents: number;
  expected_revenue_cents: number;
  deals: Deal[];
}
export interface Board {
  stages: Column[];
  totals: { count: number; value_cents: number; expected_revenue_cents: number };
}

export interface Dashboard {
  tiles: {
    revenue_won_month_cents: number;
    deals_won_month: number;
    open_pipeline_cents: number;
    expected_revenue_cents: number;
    open_deal_count: number;
  };
  won_by_month: { month: string; deals_won: number; revenue_cents: number }[];
  pipeline: { stage: Stage; count: number; value_cents: number; expected_revenue_cents: number }[];
  funnel: { stage: Stage; count: number; value_cents: number }[];
  follow_ups: { overdue: Activity[]; upcoming: Activity[] };
  recent_activity: Activity[];
}

/** The Copilot: whether it has a key, and which model it uses. */
export interface CopilotStatus {
  ready: boolean;
  model: string;
}

/** One line of a change card: "Stage: from Proposal to Won". `from` is null for a new record. */
export interface CardField {
  label: string;
  from: string | null;
  to: string;
  mono: boolean;
}

/** A change the Copilot proposes, written by the backend from the records. Sent back as it is to confirm. */
export interface ChangeCard {
  tool: string;
  arguments: Record<string, unknown>;
  title: string;
  fields: CardField[];
  effects: string[];
  call_id: string;
}

export type CardOutcome = "done" | "changed" | "refused";

/** The events of a streamed Copilot reply, one JSON object per line. */
export type CopilotEvent =
  | { type: "step"; id: string; words: string }
  | { type: "step_done"; id: string; words: string }
  | { type: "step_failed"; id: string; reason: string }
  | { type: "card"; card: ChangeCard }
  | { type: "card_result"; status: CardOutcome; message: string }
  | { type: "answer"; text: string }
  | { type: "problem"; kind: string; message: string }
  | { type: "history"; messages: unknown[] };
