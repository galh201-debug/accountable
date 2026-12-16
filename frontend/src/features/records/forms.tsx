import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, type FieldValues, type Path, type UseFormRegisterReturn, type UseFormReturn } from "react-hook-form";
import type { ZodType } from "zod";
import { ApiError } from "../../api/client";
import { useContacts, useOrganizations, useSave, type Resource } from "../../api/hooks";
import type { Contact, Deal, Organization } from "../../api/types";
import { Field } from "../../components/Field";
import { SidePanel } from "../../components/Overlays";
import { centsToDollars } from "../../lib/format";
import {
  contactSchema,
  dealSchema,
  organizationSchema,
  toContactBody,
  toDealBody,
  toOrganizationBody,
  type ContactForm,
  type DealForm,
  type OrganizationForm,
} from "../../lib/schemas";
import { STAGES, STAGE_PROBABILITY, STATUSES, type Stage } from "../../lib/stages";

interface PanelProps<V extends FieldValues> {
  title: string;
  resource: Resource;
  id?: number;
  schema: ZodType<V>;
  defaults: V;
  toBody: (values: V) => Record<string, unknown>;
  /** Server field names that differ from form field names. */
  fieldMap?: Record<string, string>;
  onClose: () => void;
  onSaved?: (saved: { id: number }) => void;
  children: (form: UseFormReturn<V>) => React.ReactNode;
}

/** The side panel every add and edit form uses: validates first, saves, shows server errors by the field. */
function FormPanel<V extends FieldValues>({
  title,
  resource,
  id,
  schema,
  defaults,
  toBody,
  fieldMap = {},
  onClose,
  onSaved,
  children,
}: PanelProps<V>) {
  const form = useForm<V>({
    resolver: zodResolver(schema as never) as never,
    defaultValues: defaults as never,
  });
  const save = useSave(resource);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = (await save.mutateAsync({ id, body: toBody(values) })) as { id: number };
      onSaved?.(saved);
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        const entries = Object.entries(error.fields);
        entries.forEach(([field, message]) =>
          form.setError((fieldMap[field] ?? field) as Path<V>, { type: "server", message }),
        );
        setFormError(entries.length ? null : error.message);
      } else {
        setFormError("The change was not saved. Try again.");
      }
    }
  });

  return (
    <SidePanel title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}
        {children(form)}
        <div className="footer">
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </SidePanel>
  );
}

const err = <V extends FieldValues>(form: UseFormReturn<V>, name: Path<V>) =>
  form.getFieldState(name, form.formState).error?.message;

interface LinkSelectProps {
  field: UseFormRegisterReturn;
  emptyLabel: string;
  records?: { id: number; name: string }[];
}

/**
 * A select linking to another record. It joins the form only once its options are here,
 * because a value set before then has no option to show.
 */
function LinkSelect({ field, emptyLabel, records }: LinkSelectProps) {
  if (!records) {
    return (
      <select key="loading" id={field.name} disabled>
        <option>Loading…</option>
      </select>
    );
  }
  return (
    <select key="ready" id={field.name} {...field}>
      <option value="">{emptyLabel}</option>
      {records.map((record) => (
        <option key={record.id} value={record.id}>
          {record.name}
        </option>
      ))}
    </select>
  );
}

function OrganizationSelect({ field }: { field: UseFormRegisterReturn }) {
  const { data, isPending } = useOrganizations();
  return <LinkSelect field={field} emptyLabel="No organization" records={isPending ? undefined : (data ?? [])} />;
}

function ContactSelect({ field }: { field: UseFormRegisterReturn }) {
  const { data, isPending } = useContacts();
  return <LinkSelect field={field} emptyLabel="No main contact" records={isPending ? undefined : (data ?? [])} />;
}

export function OrganizationFormPanel({ organization, onClose }: { organization?: Organization; onClose: () => void }) {
  return (
    <FormPanel<OrganizationForm>
      title={organization ? "Edit organization" : "Add organization"}
      resource="organizations"
      id={organization?.id}
      schema={organizationSchema}
      defaults={{
        name: organization?.name ?? "",
        website: organization?.website ?? "",
        industry: organization?.industry ?? "",
        notes: organization?.notes ?? "",
      }}
      toBody={toOrganizationBody}
      onClose={onClose}
    >
      {(form) => (
        <>
          <Field id="name" label="Name" required error={err(form, "name")}>
            <input id="name" {...form.register("name")} />
          </Field>
          <Field id="website" label="Website" error={err(form, "website")}>
            <input id="website" {...form.register("website")} />
          </Field>
          <Field id="industry" label="Industry">
            <input id="industry" {...form.register("industry")} />
          </Field>
          <Field id="notes" label="Notes">
            <textarea id="notes" {...form.register("notes")} />
          </Field>
        </>
      )}
    </FormPanel>
  );
}

/** A select's value: the record's own link, else the one suggested by where the form was opened. */
const linkedId = (own?: number | null, suggested?: number) => String(own ?? suggested ?? "");

function contactDefaults(contact?: Contact, defaultOrganizationId?: number): ContactForm {
  return {
    name: contact?.name ?? "",
    status: contact?.status ?? "lead",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    job_title: contact?.job_title ?? "",
    organization_id: linkedId(contact?.organization_id, defaultOrganizationId),
  };
}

export function ContactFormPanel({
  contact,
  onClose,
  defaultOrganizationId,
}: {
  contact?: Contact;
  onClose: () => void;
  defaultOrganizationId?: number;
}) {
  return (
    <FormPanel<ContactForm>
      title={contact ? "Edit contact" : "Add contact"}
      resource="contacts"
      id={contact?.id}
      schema={contactSchema}
      defaults={contactDefaults(contact, defaultOrganizationId)}
      toBody={toContactBody}
      onClose={onClose}
    >
      {(form) => (
        <>
          <Field id="name" label="Name" required error={err(form, "name")}>
            <input id="name" {...form.register("name")} />
          </Field>
          <Field id="status" label="Status" required error={err(form, "status")}>
            <select id="status" {...form.register("status")}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="email" label="Email" error={err(form, "email")}>
            <input id="email" type="text" inputMode="email" {...form.register("email")} />
          </Field>
          <div className="row2">
            <Field id="phone" label="Phone">
              <input id="phone" {...form.register("phone")} />
            </Field>
            <Field id="job_title" label="Job title">
              <input id="job_title" {...form.register("job_title")} />
            </Field>
          </div>
          <Field id="organization_id" label="Organization">
            <OrganizationSelect field={form.register("organization_id")} />
          </Field>
        </>
      )}
    </FormPanel>
  );
}

interface DealStartingPoint {
  deal?: Deal;
  defaultStage: Stage;
  defaultOrganizationId?: number;
  defaultContactId?: number;
}

function dealDefaults({ deal, defaultStage, defaultOrganizationId, defaultContactId }: DealStartingPoint): DealForm {
  const stage = deal?.stage ?? defaultStage;
  return {
    name: deal?.name ?? "",
    stage,
    value: deal ? centsToDollars(deal.value_cents) : "",
    probability: String(deal?.probability ?? STAGE_PROBABILITY[stage]),
    close_date: deal?.close_date ?? "",
    organization_id: linkedId(deal?.organization_id, defaultOrganizationId),
    contact_id: linkedId(deal?.contact_id, defaultContactId),
  };
}

/** A blank probability is left out, so the server applies the stage's usual one. */
function toDealRequest(values: DealForm): Record<string, unknown> {
  const body: Record<string, unknown> = toDealBody(values);
  if (body.probability === null) delete body.probability;
  return body;
}

export function DealFormPanel({
  deal,
  defaultStage = "New",
  defaultOrganizationId,
  defaultContactId,
  onClose,
}: {
  deal?: Deal;
  defaultStage?: Stage;
  defaultOrganizationId?: number;
  defaultContactId?: number;
  onClose: () => void;
}) {
  return (
    <FormPanel<DealForm>
      title={deal ? "Edit deal" : "Add deal"}
      resource="deals"
      id={deal?.id}
      schema={dealSchema}
      defaults={dealDefaults({ deal, defaultStage, defaultOrganizationId, defaultContactId })}
      toBody={toDealRequest}
      fieldMap={{ value_cents: "value" }}
      onClose={onClose}
    >
      {(form) => (
        <>
          <Field id="name" label="Name" required error={err(form, "name")}>
            <input id="name" {...form.register("name")} />
          </Field>
          <div className="row2">
            <Field id="stage" label="Stage" required error={err(form, "stage")}>
              <select
                id="stage"
                {...form.register("stage", {
                  // Changing the stage sets the probability to that stage's usual value, as the server will.
                  onChange: (e) => form.setValue("probability", String(STAGE_PROBABILITY[e.target.value as Stage])),
                })}
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="value" label="Value (USD)" required error={err(form, "value")}>
              <input id="value" inputMode="decimal" placeholder="12400.00" {...form.register("value")} />
            </Field>
          </div>
          <div className="row2">
            <Field
              id="probability"
              label="Probability (%)"
              error={err(form, "probability")}
              hint="Resets when the stage changes"
            >
              <input id="probability" inputMode="numeric" {...form.register("probability")} />
            </Field>
            <Field id="close_date" label="Expected close date">
              <input id="close_date" type="date" {...form.register("close_date")} />
            </Field>
          </div>
          <Field id="organization_id" label="Organization">
            <OrganizationSelect field={form.register("organization_id")} />
          </Field>
          <Field id="contact_id" label="Main contact">
            <ContactSelect field={form.register("contact_id")} />
          </Field>
        </>
      )}
    </FormPanel>
  );
}
