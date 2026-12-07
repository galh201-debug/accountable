import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { ApiError } from "../api/client";
import { useRemoveActivity, useSaveActivity } from "../api/hooks";
import type { Activity } from "../api/types";
import { activitySchema, type ActivityForm } from "../lib/schemas";
import { ACTIVITY_TYPES } from "../lib/stages";
import { Field } from "./Field";
import { Dialog, SidePanel } from "./Overlays";
import { today } from "./Timeline";

interface Props {
  activity?: Activity;
  contactId?: number | null;
  dealId?: number | null;
  onClose: () => void;
}

export function ActivityFormPanel({ activity, contactId = null, dealId = null, onClose }: Props) {
  const save = useSaveActivity();
  const [formError, setFormError] = useState<string | null>(null);
  const time = activity ? activity.occurred_at.slice(11, 19) : new Date().toTimeString().slice(0, 8);
  const form = useForm<ActivityForm>({
    resolver: zodResolver(activitySchema as never) as never,
    defaultValues: {
      type: activity?.type ?? "note",
      description: activity?.description ?? "",
      occurred_on: activity ? activity.occurred_at.slice(0, 10) : today(),
      follow_up_date: activity?.follow_up_date ?? "",
    },
  });
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body: Record<string, unknown> = {
      type: values.type,
      description: values.description || null,
      occurred_at: `${values.occurred_on}T${time}`,
      follow_up_date: values.follow_up_date || null,
    };
    if (!activity) {
      body.contact_id = contactId;
      body.deal_id = dealId;
    }
    try {
      await save.mutateAsync({ id: activity?.id, body });
      onClose();
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "The activity was not saved. Try again.");
    }
  });

  return (
    <SidePanel title={activity ? "Edit activity" : "Log activity"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}
        <Field id="type" label="Type" required error={errors.type?.message}>
          <select id="type" {...form.register("type")}>
            {ACTIVITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="description" label="Description">
          <textarea id="description" {...form.register("description")} />
        </Field>
        <div className="row2">
          <Field id="occurred_on" label="When it happened" required error={errors.occurred_on?.message}>
            <input id="occurred_on" type="date" {...form.register("occurred_on")} />
          </Field>
          <Field id="follow_up_date" label="Follow-up date" hint="Optional">
            <input id="follow_up_date" type="date" {...form.register("follow_up_date")} />
          </Field>
        </div>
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

export function DeleteActivityDialog({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const remove = useRemoveActivity();
  return (
    <Dialog title={`Delete this ${activity.type}?`} onClose={onClose}>
      <p>The {activity.type} will be removed from the timeline. This can't be undone.</p>
      <div className="footer">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(activity.id, { onSuccess: onClose })}
        >
          Delete
        </button>
      </div>
    </Dialog>
  );
}
