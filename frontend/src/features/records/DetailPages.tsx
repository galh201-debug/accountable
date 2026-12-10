import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useContact, useDeal, useOrganization } from "../../api/hooks";
import type { Activity, Authored, Deal } from "../../api/types";
import { ActivityFormPanel, DeleteActivityDialog } from "../../components/ActivityForm";
import { ConfirmDelete } from "../../components/ConfirmDelete";
import { Icon } from "../../components/Icon";
import { PageTop } from "../../components/Shell";
import { ErrorState, Loading } from "../../components/States";
import { LateTag, StageTag, StatusTag } from "../../components/Tags";
import { Timeline } from "../../components/Timeline";
import { formatDate, formatMoney } from "../../lib/format";
import { ContactFormPanel, DealFormPanel, OrganizationFormPanel } from "./forms";
import { orgLink } from "./ListPages";

function useId() {
  return Number(useParams().id);
}

function Back({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="back">
      <Icon name="back" />
      {label}
    </Link>
  );
}

function Facts({ items }: { items: [string, ReactNode, boolean?][] }) {
  return (
    <dl className="facts">
      {items.map(([label, value, mono]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={mono ? "mono" : undefined}>{value ?? <span className="mut">Not set</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Lets a long email address wrap after the "@" instead of in the middle of a word. */
function breakAfterAt(text: string | null): ReactNode {
  const at = text?.indexOf("@") ?? -1;
  if (!text || at < 0) return text;
  return (
    <>
      {text.slice(0, at + 1)}
      <wbr />
      {text.slice(at + 1)}
    </>
  );
}

function authorFacts(record: Authored): [string, ReactNode][] {
  return [
    ["Added by", breakAfterAt(record.created_by_name)],
    ["Last changed by", breakAfterAt(record.updated_by_name)],
  ];
}

function Actions({ onEdit, onDelete, children }: { onEdit: () => void; onDelete: () => void; children?: ReactNode }) {
  return (
    <>
      {children}
      <button type="button" className="btn btn-quiet" onClick={onEdit}>
        <Icon name="edit" />
        Edit
      </button>
      <button type="button" className="btn btn-danger" onClick={onDelete}>
        <Icon name="trash" />
        Delete
      </button>
    </>
  );
}

function DealList({ deals }: { deals: Deal[] }) {
  if (deals.length === 0) return <p className="mut">No deals yet.</p>;
  return (
    <div className="mini-list">
      {deals.map((d) => (
        <Link key={d.id} to={`/deals/${d.id}`} className="mini">
          <span>
            <span className="t">{d.name}</span>
            <div className="m">
              {formatMoney(d.value_cents)}
              {d.late && " · Late"}
            </div>
          </span>
          <StageTag stage={d.stage} />
        </Link>
      ))}
    </div>
  );
}

type Panel = null | "edit" | "delete" | "log" | { edit: Activity } | { remove: Activity };

function ActivityPanels({
  panel,
  setPanel,
  contactId,
  dealId,
}: {
  panel: Panel;
  setPanel: (p: Panel) => void;
  contactId: number | null;
  dealId: number | null;
}) {
  const close = () => setPanel(null);
  return (
    <>
      {panel === "log" && <ActivityFormPanel contactId={contactId} dealId={dealId} onClose={close} />}
      {panel && typeof panel === "object" && "edit" in panel && (
        <ActivityFormPanel activity={panel.edit} onClose={close} />
      )}
      {panel && typeof panel === "object" && "remove" in panel && (
        <DeleteActivityDialog activity={panel.remove} onClose={close} />
      )}
    </>
  );
}

function Loaded<T>({
  query,
  children,
}: {
  query: { data?: T; isLoading: boolean; isError: boolean; error: unknown; refetch: () => void };
  children: (data: T) => ReactNode;
}) {
  if (query.isLoading) return <Loading />;
  if (query.isError || !query.data) return <ErrorState error={query.error} retry={query.refetch} />;
  return <>{children(query.data)}</>;
}

export function OrganizationPage() {
  const id = useId();
  const query = useOrganization(id);
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  const [addContact, setAddContact] = useState(false);
  return (
    <Loaded query={query}>
      {(org) => (
        <>
          <Back to="/organizations" label="Organizations" />
          <PageTop title={org.name} sub={org.industry ?? undefined}>
            <Actions onEdit={() => setPanel("edit")} onDelete={() => setPanel("delete")} />
          </PageTop>
          <div className="panel">
            <Facts
              items={[
                ["Industry", org.industry],
                ["Website", org.website],
                ["Contacts", org.contact_count, true],
                ["Deals", org.deal_count, true],
                ["Notes", org.notes],
                ...authorFacts(org),
              ]}
            />
          </div>
          <div className="two">
            <div className="panel">
              <div className="hd">
                <h2>Contacts</h2>
                <button type="button" className="chk" onClick={() => setAddContact(true)}>
                  <Icon name="plus" />
                  Add contact
                </button>
              </div>
              {org.contacts.length === 0 ? (
                <p className="mut">No contacts yet.</p>
              ) : (
                <div className="mini-list">
                  {org.contacts.map((c) => (
                    <Link key={c.id} to={`/contacts/${c.id}`} className="mini">
                      <span>
                        <span className="t">{c.name}</span>
                        <div className="m">{c.job_title ?? "No job title"}</div>
                      </span>
                      <StatusTag status={c.status} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="panel">
              <div className="hd">
                <h2>Deals</h2>
              </div>
              <DealList deals={org.deals} />
            </div>
          </div>
          {panel === "edit" && <OrganizationFormPanel organization={org} onClose={() => setPanel(null)} />}
          {panel === "delete" && (
            <ConfirmDelete
              resource="organizations"
              id={org.id}
              name={org.name}
              onClose={() => setPanel(null)}
              onDeleted={() => navigate("/organizations")}
            />
          )}
          {addContact && <ContactFormPanel defaultOrganizationId={org.id} onClose={() => setAddContact(false)} />}
        </>
      )}
    </Loaded>
  );
}

export function ContactPage() {
  const id = useId();
  const query = useContact(id);
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  return (
    <Loaded query={query}>
      {(contact) => (
        <>
          <Back to="/contacts" label="Contacts" />
          <PageTop title={contact.name} sub={contact.job_title ?? undefined}>
            <Actions onEdit={() => setPanel("edit")} onDelete={() => setPanel("delete")}>
              <button type="button" className="btn btn-primary" onClick={() => setPanel("log")}>
                <Icon name="plus" />
                Log activity
              </button>
            </Actions>
          </PageTop>
          <div className="panel">
            <Facts
              items={[
                ["Status", <StatusTag key="s" status={contact.status} />],
                ["Organization", orgLink(contact.organization_id, contact.organization_name)],
                ["Email", breakAfterAt(contact.email)],
                ["Phone", contact.phone, true],
                ["Job title", contact.job_title],
                ...authorFacts(contact),
              ]}
            />
          </div>
          <div className="two">
            <div className="panel">
              <div className="hd">
                <h2>Deals</h2>
                <span className="sub">As main contact</span>
              </div>
              <DealList deals={contact.deals} />
            </div>
            <div className="panel">
              <div className="hd">
                <h2>Timeline</h2>
                <span className="sub">Newest first</span>
              </div>
              <Timeline
                items={contact.timeline}
                showLinks="deal"
                onEdit={(a) => setPanel({ edit: a })}
                onDelete={(a) => setPanel({ remove: a })}
              />
            </div>
          </div>
          {panel === "edit" && <ContactFormPanel contact={contact} onClose={() => setPanel(null)} />}
          {panel === "delete" && (
            <ConfirmDelete
              resource="contacts"
              id={contact.id}
              name={contact.name}
              onClose={() => setPanel(null)}
              onDeleted={() => navigate("/contacts")}
            />
          )}
          <ActivityPanels panel={panel} setPanel={setPanel} contactId={contact.id} dealId={null} />
        </>
      )}
    </Loaded>
  );
}

export function DealPage() {
  const id = useId();
  const query = useDeal(id);
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  return (
    <Loaded query={query}>
      {(deal) => (
        <>
          <Back to="/deals" label="Deals" />
          <PageTop title={deal.name}>
            <Actions onEdit={() => setPanel("edit")} onDelete={() => setPanel("delete")}>
              <button type="button" className="btn btn-primary" onClick={() => setPanel("log")}>
                <Icon name="plus" />
                Log activity
              </button>
            </Actions>
          </PageTop>
          <div className="panel">
            <Facts
              items={[
                ["Stage", <StageTag key="s" stage={deal.stage} />],
                ["Value", formatMoney(deal.value_cents), true],
                ["Probability", `${deal.probability}%`, true],
                ["Expected revenue", formatMoney(deal.expected_revenue_cents), true],
                [
                  "Expected close",
                  <span key="c" style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <span className={deal.late ? "date-late" : undefined}>{formatDate(deal.close_date)}</span>
                    {deal.late && <LateTag />}
                  </span>,
                ],
                ["Organization", orgLink(deal.organization_id, deal.organization_name)],
                [
                  "Main contact",
                  deal.contact_id ? (
                    <Link className="link" to={`/contacts/${deal.contact_id}`}>
                      {deal.contact_name}
                    </Link>
                  ) : null,
                ],
                ...authorFacts(deal),
              ]}
            />
          </div>
          <div className="panel">
            <div className="hd">
              <h2>Timeline</h2>
              <span className="sub">Newest first</span>
            </div>
            <Timeline
              items={deal.timeline}
              onEdit={(a) => setPanel({ edit: a })}
              onDelete={(a) => setPanel({ remove: a })}
            />
          </div>
          {panel === "edit" && <DealFormPanel deal={deal} onClose={() => setPanel(null)} />}
          {panel === "delete" && (
            <ConfirmDelete
              resource="deals"
              id={deal.id}
              name={deal.name}
              onClose={() => setPanel(null)}
              onDeleted={() => navigate("/deals")}
            />
          )}
          <ActivityPanels panel={panel} setPanel={setPanel} contactId={deal.contact_id} dealId={deal.id} />
        </>
      )}
    </Loaded>
  );
}
