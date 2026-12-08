import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useContacts, useDeals, useOrganizations } from "../../api/hooks";
import type { Contact, Deal, Organization } from "../../api/types";
import { ConfirmDelete } from "../../components/ConfirmDelete";
import { DataTable, type Col } from "../../components/DataTable";
import { Icon } from "../../components/Icon";
import { PageTop } from "../../components/Shell";
import { ErrorState, Loading } from "../../components/States";
import { LateTag, StageTag, StatusTag } from "../../components/Tags";
import { formatDate, formatMoney } from "../../lib/format";
import { STATUSES, STAGES } from "../../lib/stages";
import { ContactFormPanel, DealFormPanel, OrganizationFormPanel } from "./forms";

type Editing<T> = { kind: "add" } | { kind: "edit"; row: T } | { kind: "delete"; row: T } | null;

export const orgLink = (id: number | null, name: string | null) =>
  id && name ? (
    <Link className="link" to={`/organizations/${id}`}>
      {name}
    </Link>
  ) : (
    <span className="mut">No organization</span>
  );

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-primary" onClick={onClick}>
      <Icon name="plus" />
      {label}
    </button>
  );
}

function Page({
  title,
  count,
  noun,
  onAdd,
  query,
  children,
}: {
  title: string;
  count?: number;
  noun: string;
  onAdd: () => void;
  query: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => void };
  children: ReactNode;
}) {
  return (
    <>
      <PageTop title={title} sub={count === undefined ? undefined : `${count} ${noun}${count === 1 ? "" : "s"}`}>
        <AddButton label={`Add ${noun}`} onClick={onAdd} />
      </PageTop>
      {query.isLoading ? (
        <Loading label={`Loading ${title.toLowerCase()}`} />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : (
        children
      )}
    </>
  );
}

const orgColumns: Col<Organization>[] = [
  {
    id: "name",
    header: "Name",
    value: (o) => o.name,
    className: "name",
    cell: (o) => <Link to={`/organizations/${o.id}`}>{o.name}</Link>,
  },
  { id: "industry", header: "Industry", value: (o) => o.industry },
  { id: "website", header: "Website", value: (o) => o.website },
  { id: "contacts", header: "Contacts", value: (o) => o.contact_count, numeric: true },
  { id: "deals", header: "Deals", value: (o) => o.deal_count, numeric: true },
];

export function OrganizationsPage() {
  const query = useOrganizations();
  const [mode, setMode] = useState<Editing<Organization>>(null);
  return (
    <Page
      title="Organizations"
      noun="organization"
      count={query.data?.length}
      onAdd={() => setMode({ kind: "add" })}
      query={query}
    >
      <DataTable
        rows={query.data ?? []}
        columns={orgColumns}
        rowKey={(o) => o.id}
        rowLabel={(o) => o.name}
        noun="organization"
        onAdd={() => setMode({ kind: "add" })}
        onEdit={(row) => setMode({ kind: "edit", row })}
        onDelete={(row) => setMode({ kind: "delete", row })}
        initialSort={[{ id: "name", desc: false }]}
      />
      {mode?.kind === "add" && <OrganizationFormPanel onClose={() => setMode(null)} />}
      {mode?.kind === "edit" && <OrganizationFormPanel organization={mode.row} onClose={() => setMode(null)} />}
      {mode?.kind === "delete" && (
        <ConfirmDelete resource="organizations" id={mode.row.id} name={mode.row.name} onClose={() => setMode(null)} />
      )}
    </Page>
  );
}

const contactColumns: Col<Contact>[] = [
  {
    id: "name",
    header: "Name",
    value: (c) => c.name,
    className: "name",
    cell: (c) => <Link to={`/contacts/${c.id}`}>{c.name}</Link>,
  },
  { id: "job", header: "Job title", value: (c) => c.job_title },
  {
    id: "org",
    header: "Organization",
    value: (c) => c.organization_name ?? "No organization",
    cell: (c) => orgLink(c.organization_id, c.organization_name),
  },
  { id: "email", header: "Email", value: (c) => c.email },
  { id: "phone", header: "Phone", value: (c) => c.phone },
  { id: "status", header: "Status", value: (c) => c.status, cell: (c) => <StatusTag status={c.status} /> },
];

export function ContactsPage() {
  const query = useContacts();
  const [mode, setMode] = useState<Editing<Contact>>(null);
  const [status, setStatus] = useState<"all" | (typeof STATUSES)[number]>("all");
  const filter = status === "all" ? undefined : (c: Contact) => c.status === status;
  return (
    <Page
      title="Contacts"
      noun="contact"
      count={query.data?.length}
      onAdd={() => setMode({ kind: "add" })}
      query={query}
    >
      <DataTable
        rows={query.data ?? []}
        columns={contactColumns}
        rowKey={(c) => c.id}
        rowLabel={(c) => c.name}
        noun="contact"
        filter={filter}
        toolbar={
          <div className="segmented" role="group" aria-label="Filter by status">
            {(["all", ...STATUSES] as const).map((s) => (
              <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === "all" ? "All" : s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        }
        onAdd={() => setMode({ kind: "add" })}
        onEdit={(row) => setMode({ kind: "edit", row })}
        onDelete={(row) => setMode({ kind: "delete", row })}
        initialSort={[{ id: "name", desc: false }]}
      />
      {mode?.kind === "add" && <ContactFormPanel onClose={() => setMode(null)} />}
      {mode?.kind === "edit" && <ContactFormPanel contact={mode.row} onClose={() => setMode(null)} />}
      {mode?.kind === "delete" && (
        <ConfirmDelete resource="contacts" id={mode.row.id} name={mode.row.name} onClose={() => setMode(null)} />
      )}
    </Page>
  );
}

const dealColumns: Col<Deal>[] = [
  {
    id: "name",
    header: "Name",
    value: (d) => d.name,
    className: "name",
    cell: (d) => <Link to={`/deals/${d.id}`}>{d.name}</Link>,
  },
  {
    id: "org",
    header: "Organization",
    value: (d) => d.organization_name ?? "No organization",
    cell: (d) => orgLink(d.organization_id, d.organization_name),
  },
  {
    id: "contact",
    header: "Main contact",
    value: (d) => d.contact_name ?? "",
    cell: (d) =>
      d.contact_id ? (
        <Link className="link" to={`/contacts/${d.contact_id}`}>
          {d.contact_name}
        </Link>
      ) : (
        <span className="mut">None</span>
      ),
  },
  {
    id: "stage",
    header: "Stage",
    value: (d) => STAGES.indexOf(d.stage),
    searchText: (d) => d.stage,
    cell: (d) => <StageTag stage={d.stage} />,
  },
  { id: "value", header: "Value", value: (d) => d.value_cents, numeric: true, cell: (d) => formatMoney(d.value_cents) },
  {
    id: "probability",
    header: "Probability",
    value: (d) => d.probability,
    numeric: true,
    cell: (d) => `${d.probability}%`,
  },
  {
    id: "close",
    header: "Expected close",
    value: (d) => d.close_date ?? "",
    cell: (d) => (
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
        <span className={d.late ? "date-late" : undefined}>{formatDate(d.close_date)}</span>
        {d.late && <LateTag />}
      </span>
    ),
  },
];

export function DealsPage() {
  const query = useDeals();
  const [mode, setMode] = useState<Editing<Deal>>(null);
  return (
    <Page title="Deals" noun="deal" count={query.data?.length} onAdd={() => setMode({ kind: "add" })} query={query}>
      <DataTable
        rows={query.data ?? []}
        columns={dealColumns}
        rowKey={(d) => d.id}
        rowLabel={(d) => d.name}
        noun="deal"
        onAdd={() => setMode({ kind: "add" })}
        onEdit={(row) => setMode({ kind: "edit", row })}
        onDelete={(row) => setMode({ kind: "delete", row })}
        initialSort={[{ id: "name", desc: false }]}
      />
      {mode?.kind === "add" && <DealFormPanel onClose={() => setMode(null)} />}
      {mode?.kind === "edit" && <DealFormPanel deal={mode.row} onClose={() => setMode(null)} />}
      {mode?.kind === "delete" && (
        <ConfirmDelete resource="deals" id={mode.row.id} name={mode.row.name} onClose={() => setMode(null)} />
      )}
    </Page>
  );
}
