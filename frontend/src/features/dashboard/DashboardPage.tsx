import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDashboard, useFollowUpDone } from "../../api/hooks";
import type { Activity, Dashboard } from "../../api/types";
import { ActivityIcon, today } from "../../components/Timeline";
import { Icon } from "../../components/Icon";
import { PageTop } from "../../components/Shell";
import { ErrorState, Loading } from "../../components/States";
import { formatDate, formatMoney, formatMoneyShort, formatMonth, followUpText } from "../../lib/format";
import { STAGE_COLORS } from "../../lib/stages";

const GREEN = "#06D6A0";
const MIDNIGHT = "#073B4C";
const MUTED = "#5B7782";
const GRID = "#E3EAEC";

function Money({ cents }: { cents: number }) {
  return (
    <>
      {formatMoney(cents).replace(" USD", "")}
      <small>USD</small>
    </>
  );
}

function Tile({ color, label, value, note, testId }: { color: string; label: string; value: React.ReactNode; note: string; testId: string }) {
  return (
    <div className="k">
      <div className="lbl">
        <i style={{ background: color }} />
        {label}
      </div>
      <div className="num" data-testid={testId}>
        {value}
      </div>
      <div className="note">{note}</div>
    </div>
  );
}

function ChartTip({ active, payload, label, format }: { active?: boolean; payload?: { value: number }[]; label?: string; format: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      {label}
      <br />
      <b>{format(payload[0].value)}</b>
    </div>
  );
}

function recordOf(a: Activity) {
  if (a.deal_id) return { to: `/deals/${a.deal_id}`, name: a.deal_name };
  return { to: `/contacts/${a.contact_id}`, name: a.contact_name };
}

function FollowUps({ data }: { data: Dashboard["follow_ups"] }) {
  const done = useFollowUpDone();
  const now = today();
  const all = [...data.overdue, ...data.upcoming];
  return (
    <div className="panel c4">
      <div className="hd">
        <h2>Follow-ups</h2>
        <span className="tag tag-warn">{data.overdue.length} overdue</span>
      </div>
      {all.length === 0 ? (
        <p className="mut">Nothing waiting. Log a follow-up date on an activity to see it here.</p>
      ) : (
        <div className="fu" style={{ maxHeight: 360, overflowY: "auto" }}>
          {all.map((f) => {
            const late = f.follow_up_date! < now;
            const rec = recordOf(f);
            return (
              <div key={f.id} className={`fi${late ? " late" : ""}`} data-testid="follow-up">
                <Link to={rec.to} className="t">
                  {f.description || `Follow up on ${f.type}`}
                </Link>
                <span className={`due ${late ? "late" : "soon"}`}>{followUpText(f.follow_up_date!, now)}</span>
                <div className="m">{rec.name}</div>
                <button type="button" className="chk" onClick={() => done.mutate({ id: f.id, done: true })}>
                  <Icon name="check" />
                  Mark done
                  <span className="sr-only">: {f.description || f.type}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DashboardPage() {
  const query = useDashboard();
  if (query.isLoading) return <Loading label="Loading the dashboard" />;
  if (query.isError || !query.data) return <ErrorState error={query.error} retry={query.refetch} />;
  const d = query.data;
  const months = d.won_by_month.map((m) => ({ ...m, label: formatMonth(m.month) }));
  const prev = months[months.length - 2];
  const maxPipeline = Math.max(...d.pipeline.map((p) => p.value_cents), 1);
  const funnelMax = Math.max(...d.funnel.map((f) => f.value_cents), 1);
  const overdue = d.follow_ups.overdue.length;

  return (
    <>
      <PageTop title="Dashboard" sub={formatDate(today())} />
      <div className="band">
        <Tile
          color="#06D6A0"
          label="Revenue won this month"
          value={<Money cents={d.tiles.revenue_won_month_cents} />}
          note={`${formatMoney(prev?.revenue_cents ?? 0)} last month`}
          testId="tile-revenue-won"
        />
        <Tile
          color="#FFC145"
          label="Deals won this month"
          value={d.tiles.deals_won_month}
          note={`${prev?.deals_won ?? 0} last month`}
          testId="tile-deals-won"
        />
        <Tile
          color="#F78C6B"
          label="Open pipeline value"
          value={<Money cents={d.tiles.open_pipeline_cents} />}
          note={`${d.tiles.open_deal_count} open deals`}
          testId="tile-pipeline"
        />
        <Tile
          color="#118AB2"
          label="Expected revenue"
          value={<Money cents={d.tiles.expected_revenue_cents} />}
          note="Value × probability of close"
          testId="tile-expected"
        />
      </div>
      <div className="grid">
        <div className="panel c6">
          <div className="hd">
            <h2>Revenue won by month</h2>
            <span className="sub">Last 12 months</span>
          </div>
          <div role="img" aria-label="Line chart of revenue won in each of the last 12 months" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={months} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 11 }} tickLine={false} axisLine={false} interval={0} angle={-35} textAnchor="end" height={46} />
                <YAxis tick={{ fill: MUTED, fontSize: 11, fontFamily: "JetBrains Mono" }} tickLine={false} axisLine={false} tickFormatter={(v) => formatMoneyShort(v)} width={56} label={{ value: "USD", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }} />
                <Tooltip content={<ChartTip format={formatMoney} />} cursor={{ stroke: GRID }} />
                <Line type="monotone" dataKey="revenue_cents" stroke={GREEN} strokeWidth={3} dot={{ r: 3.5, fill: "#fff", stroke: MIDNIGHT, strokeWidth: 1.5 }} activeDot={{ r: 6 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel c6">
          <div className="hd">
            <h2>Deals won by month</h2>
            <span className="sub">Last 12 months</span>
          </div>
          <div role="img" aria-label="Bar chart of deals won in each of the last 12 months" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 11 }} tickLine={false} axisLine={false} interval={0} angle={-35} textAnchor="end" height={46} />
                <YAxis allowDecimals={false} tick={{ fill: MUTED, fontSize: 11, fontFamily: "JetBrains Mono" }} tickLine={false} axisLine={false} width={40} label={{ value: "Deals", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }} />
                <Tooltip content={<ChartTip format={(n) => `${n} deal${n === 1 ? "" : "s"} won`} />} cursor={{ fill: "rgba(7,59,76,.05)" }} />
                <Bar dataKey="deals_won" fill={GREEN} radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel c6">
          <div className="hd">
            <h2>Open pipeline by stage</h2>
            <span className="sub">Value and expected revenue</span>
          </div>
          <div className="bars" data-testid="pipeline-visual">
            {d.pipeline.map((p) => (
              <div className="bar-row" key={p.stage}>
                <div className="top-line">
                  <span>
                    {p.stage} <span className="mut">· {p.count}</span>
                  </span>
                  <span className="mono">
                    {formatMoney(p.value_cents)} · expected {formatMoney(p.expected_revenue_cents)}
                  </span>
                </div>
                <div className="track" title={`${p.stage}: ${formatMoney(p.value_cents)}`}>
                  <i style={{ width: `${(p.value_cents / maxPipeline) * 100}%`, background: STAGE_COLORS[p.stage].bar, opacity: 0.55 }} />
                  <i className="ev" style={{ width: `${(p.expected_revenue_cents / maxPipeline) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="legend-line">
            <span>
              <i style={{ background: "#9FB4BC" }} />
              Value
            </span>
            <span>
              <i style={{ background: MIDNIGHT }} />
              Expected revenue
            </span>
          </div>
        </div>
        <div className="panel c6">
          <div className="hd">
            <h2>Sales funnel</h2>
            <span className="sub">Value reaching each stage</span>
          </div>
          <div className="bars" data-testid="funnel">
            {d.funnel.map((f) => (
              <div className="bar-row" key={f.stage}>
                <div className="top-line">
                  <span>
                    {f.stage} <span className="mut">· {f.count}</span>
                  </span>
                  <span className="mono">{formatMoney(f.value_cents)}</span>
                </div>
                <div className="track" title={`${f.stage}: ${formatMoney(f.value_cents)}`}>
                  <i style={{ width: `${(f.value_cents / funnelMax) * 100}%`, background: STAGE_COLORS[f.stage].bar }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <FollowUpsAndRecent d={d} overdue={overdue} />
      </div>
    </>
  );
}

function FollowUpsAndRecent({ d }: { d: Dashboard; overdue: number }) {
  const label = (a: Activity) => (a.kind === "stage_change" ? "Stage change" : a.type[0].toUpperCase() + a.type.slice(1));
  return (
    <>
      <FollowUps data={d.follow_ups} />
      <div className="panel c8">
        <div className="hd">
          <h2>Recent activity</h2>
          <span className="sub">Newest first</span>
        </div>
        {d.recent_activity.length === 0 ? (
          <p className="mut">No activity yet. Log a call, note or email on a contact or deal.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>What happened</th>
                <th>Record</th>
                <th style={{ textAlign: "right" }}>When</th>
              </tr>
            </thead>
            <tbody>
              {d.recent_activity.map((a) => {
                const rec = recordOf(a);
                return (
                  <tr key={a.id}>
                    <td>
                      <span className="typ">
                        <ActivityIcon activity={a} />
                        {label(a)}
                      </span>
                    </td>
                    <td>{a.description || <span className="mut">No description</span>}</td>
                    <td>
                      <Link className="link" to={rec.to}>
                        {rec.name}
                      </Link>
                    </td>
                    <td className="mut" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {formatDate(a.occurred_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
