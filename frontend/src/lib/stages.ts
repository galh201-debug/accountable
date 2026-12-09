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

/**
 * Stage colours, as CSS variables so they follow the light or dark mode (values are in base.css).
 * `ink` is a text colour that passes contrast on `bg`.
 */
function stageColors(stage: Stage): { bg: string; ink: string; bar: string } {
  const name = stage.toLowerCase();
  return { bg: `var(--stage-${name}-bg)`, ink: `var(--stage-${name}-ink)`, bar: `var(--stage-${name}-bar)` };
}

export const STAGE_COLORS = Object.fromEntries(STAGES.map((stage) => [stage, stageColors(stage)])) as Record<
  Stage,
  ReturnType<typeof stageColors>
>;

export function isOpenStage(stage: Stage): boolean {
  return stage !== "Won" && stage !== "Lost";
}
