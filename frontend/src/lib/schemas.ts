import { z } from "zod";
import { parseDollars } from "./format";
import { ACTIVITY_TYPES, STAGES, STATUSES } from "./stages";

const required = (label: string) => z.string().trim().min(1, `${label} is required`);

const optionalText = z.string().trim();

/** Loose checks: they catch typos without rejecting anything unusual. */
const looseEmail = optionalText.refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
  message: "Enter an email address like name@company.com",
});
const looseWebsite = optionalText.refine((v) => v === "" || /^(https?:\/\/)?[^\s/.]+\.[^\s]+$/.test(v), {
  message: "Enter a website like company.com",
});

export const organizationSchema = z.object({
  name: required("Name"),
  website: looseWebsite,
  industry: optionalText,
  notes: optionalText,
});

export const contactSchema = z.object({
  name: required("Name"),
  status: z.enum(STATUSES, { message: "Choose a status" }),
  email: looseEmail,
  phone: optionalText,
  job_title: optionalText,
  organization_id: z.string(),
});

export const dealSchema = z.object({
  name: required("Name"),
  stage: z.enum(STAGES, { message: "Choose a stage" }),
  value: z
    .string()
    .trim()
    .min(1, "Value is required")
    .refine((v) => parseDollars(v) !== null, { message: "Enter an amount in dollars, like 12400 or 12400.50" }),
  probability: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 100), {
      message: "Enter a whole number from 0 to 100",
    }),
  close_date: z.string(),
  organization_id: z.string(),
  contact_id: z.string(),
});

export const activitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES, { message: "Choose a type" }),
  description: optionalText,
  occurred_on: z.string().min(1, "Choose when it happened"),
  follow_up_date: z.string(),
});

export type OrganizationForm = z.infer<typeof organizationSchema>;
export type ContactForm = z.infer<typeof contactSchema>;
export type DealForm = z.infer<typeof dealSchema>;
export type ActivityForm = z.infer<typeof activitySchema>;

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());
const idOrNull = (v: string) => (v === "" ? null : Number(v));

export const toOrganizationBody = (v: OrganizationForm) => ({
  name: v.name,
  website: orNull(v.website),
  industry: orNull(v.industry),
  notes: orNull(v.notes),
});

export const toContactBody = (v: ContactForm) => ({
  name: v.name,
  status: v.status,
  email: orNull(v.email),
  phone: orNull(v.phone),
  job_title: orNull(v.job_title),
  organization_id: idOrNull(v.organization_id),
});

export const toDealBody = (v: DealForm) => ({
  name: v.name,
  stage: v.stage,
  value_cents: parseDollars(v.value),
  probability: v.probability.trim() === "" ? null : Number(v.probability),
  close_date: orNull(v.close_date),
  organization_id: idOrNull(v.organization_id),
  contact_id: idOrNull(v.contact_id),
});
