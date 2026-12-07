export const STAGES = ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES: Stage[] = ["New", "Qualified", "Proposal", "Negotiation"];
export const STATUSES = ["lead", "qualified", "customer"] as const;
export type Status = (typeof STATUSES)[number];
export const ACTIVITY_TYPES = ["note", "call", "email"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const STAGE_PROBABILITY: Record<Stage, number> = {
  New: 5,
  Qualified: 20,
  Proposal: 40,
  Negotiation: 70,
  Won: 100,
  Lost: 0,
};

/** Stage colours from the brand. `ink` is a text colour that passes contrast on `bg`. */
export const STAGE_COLORS: Record<Stage, { bg: string; ink: string; bar: string }> = {
  New: { bg: "#9FB4BC", ink: "#073B4C", bar: "#9FB4BC" },
  Qualified: { bg: "#118AB2", ink: "#FFFFFF", bar: "#118AB2" },
  Proposal: { bg: "#FFC145", ink: "#073B4C", bar: "#E0A020" },
  Negotiation: { bg: "#F78C6B", ink: "#073B4C", bar: "#F78C6B" },
  Won: { bg: "#06D6A0", ink: "#073B4C", bar: "#06D6A0" },
  Lost: { bg: "#EF476F", ink: "#FFFFFF", bar: "#EF476F" },
};

export function isOpenStage(stage: Stage): boolean {
  return stage !== "Won" && stage !== "Lost";
}
