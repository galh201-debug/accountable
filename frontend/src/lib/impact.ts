import { plural } from "./format";

export type Resource = "organizations" | "contacts" | "deals";

/** What the delete confirmation says will happen to linked records. */
export function impactMessage(resource: Resource, impact: Record<string, number>): string {
  if (resource === "organizations") {
    const { contacts = 0, deals = 0 } = impact;
    if (!contacts && !deals) return "It has no contacts or deals.";
    const both = [contacts && plural(contacts, "contact"), deals && plural(deals, "deal")]
      .filter(Boolean)
      .join(" and ");
    return `${both} will be kept and unlinked. They will show "No organization".`;
  }
  if (resource === "contacts") {
    const { activities = 0, deals_cleared = 0 } = impact;
    const parts = [`${activities === 1 ? "1 activity" : `${activities} activities`} will be deleted.`];
    if (deals_cleared) parts.push(`${plural(deals_cleared, "deal")} will be kept with no main contact.`);
    return parts.join(" ");
  }
  const { activities = 0 } = impact;
  return `${activities === 1 ? "1 activity" : `${activities} activities`} will be deleted.`;
}
