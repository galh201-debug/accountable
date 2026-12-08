const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Money is stored as whole cents and always shown with its currency: $12,400 USD. */
export function formatMoney(cents: number): string {
  const dollars = Math.trunc(cents / 100);
  const rest = Math.abs(cents % 100);
  const whole = dollars.toLocaleString("en-US");
  const fraction = rest ? `.${String(rest).padStart(2, "0")}` : "";
  return `$${whole}${fraction} USD`;
}

/** Short form for chart axes: $12.4k. */
export function formatMoneyShort(cents: number): string {
  const dollars = cents / 100;
  if (Math.abs(dollars) >= 1_000_000) return `$${trim(dollars / 1_000_000)}M`;
  if (Math.abs(dollars) >= 1_000) return `$${trim(dollars / 1_000)}k`;
  return `$${Math.round(dollars)}`;
}

function trim(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function centsToDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Parse "2026-03-12" (or a timestamp) as a local date, ignoring any time of day. */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 12 Mar 2026 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "No date";
  const d = parseDate(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const ms = parseDate(toIso).getTime() - parseDate(fromIso).getTime();
  return Math.round(ms / 86_400_000);
}

/** Relative wording for follow-ups: "Due tomorrow", "3 days overdue". */
export function followUpText(due: string, today: string): string {
  const days = daysBetween(today, due);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "1 day overdue";
  if (days < 0) return `${-days} days overdue`;
  if (days <= 14) return `Due in ${days} days`;
  return `Due ${formatDate(due)}`;
}

export function isOverdue(due: string, today: string): boolean {
  return daysBetween(today, due) < 0;
}

/** For timelines: "15 Mar 2026, 10:30" */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)}, ${iso.slice(11, 16)}`;
}

/** "12,400.50", "$12400" or "12400 USD" to whole cents. Returns null if it isn't an amount. */
export function parseDollars(text: string): number | null {
  const cleaned = text.replace(/usd/i, "").replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}

export function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
