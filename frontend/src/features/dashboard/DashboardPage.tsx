import { Link } from "react-router-dom";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDashboard, useFollowUpDone } from "../../api/hooks";
import type { Activity, Dashboard } from "../../api/types";
import { AddDealButton } from "../../components/AddDealButton";
import { ActivityIcon, today } from "../../components/Timeline";
import { Icon } from "../../components/Icon";
import { PageTop } from "../../components/Shell";
import { useToast } from "../../components/Toast";
import { ErrorState, Loading } from "../../components/States";
import { countOf, formatDate, formatMoney, formatMoneyShort, formatMonth, followUpText } from "../../lib/format";
import { STAGE_COLORS } from "../../lib/stages";

// CSS variables, so the charts follow the light or dark mode.
const GREEN = "var(--sea-green)";
const INK = "var(--ink)";
const MUTED = "var(--muted)";
const GRID = "var(--grid)";
const AXIS_TICK = { fill: MUTED, fontSize: 11, fontFamily: "JetBrains Mono" };

function Money({ cents }: { cents: number }) {
  return (
    <>
      {formatMoney(cents).replace(" USD", "")}
      <small>USD</small>
    </>
  );
}

/** A tiny trend line for a tile, drawn from real monthly figures. */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 96;
  const h = 36;
  const pad = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => [
    pad + (i * (w - pad * 2)) / (values.length - 1),
    pad + (1 - (v - min) / (max - min || 1)) * (h - pad * 2),
  ]);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const end = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={end[0]} cy={end[1]} r={3.5} fill={color} />
    </svg>
  );
}

function Tile({
  color,
  label,
  value,
  note,
  testId,
  spark,
}: {
  color: string;
  label: string;
  value: React.ReactNode;
  note: React.ReactNode;
  testId: string;
  spark?: number[];
}) {
  return (
    <div className="k">
      <div className="lbl">
        <i style={{ background: color }} />
        {label}
      </div>
      <div className="row">
        <div className="num" data-testid={testId}>
          {value}
        </div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={color} />}
      </div>
      <div className="note">{note}</div>
    </div>
  );
}

function ChartTip({
  active,
  payload,
  label,
  format,
}: {
  active?: boolean;
  payload?: { value: number | null }[];
  label?: string;
  format: (n: number) => string;
}) {
  const shown = payload?.find((p) => p.value !== null && p.value !== undefined);
  if (!active || !shown) return null;
  return (
    <div className="chart-tip">
      {label}
      <br />
      <b>{format(shown.value as number)}</b>
    </div>
  );
}

function PieTip({ active, payload }: { active?: boolean; payload?: { name: string; value: number }[] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      {payload[0].name}
      <br />
      Expected <b>{formatMoney(payload[0].value)}</b>
    </div>
  );
}

function recordOf(a: Activity) {
  if (a.deal_id) return { to: `/deals/${a.deal_id}`, name: a.deal_name };
  return { to: `/contacts/${a.contact_id}`, name: a.contact_name };
}

function FollowUps({ data }: { data: Dashboard["follow_ups"] }) {
  const done = useFollowUpDone(useToast());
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
                <div className="m">
                  {rec.name}
                  <span> · Added by {f.created_by_name}</span>
                </div>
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
  const months = d.won_by_month.map((m, i, all) => ({
    ...m,
    label: formatMonth(m.month).split(" ")[0],
    // The current month is part-way through, so its line segment is dashed.
    done: i < all.length - 1 ? m.revenue_cents : null,
    partial: i >= all.length - 2 ? m.revenue_cents : null,
    current: i === all.length - 1,
  }));
  const prev = months[months.length - 2];
  const maxPipeline = Math.max(...d.pipeline.map((p) => p.value_cents), 1);
  const funnelMax = Math.max(...d.funnel.map((f) => f.value_cents), 1);
  const overdue = d.follow_ups.overdue.length;
  const upcoming = d.follow_ups.upcoming.length;
  const expectedTotal = d.pipeline.reduce((sum, p) => sum + p.expected_revenue_cents, 0);
  const donut = d.pipeline.filter((p) => p.expected_revenue_cents > 0);
  const prevName = prev
    ? new Date(`${prev.month}-01T00:00:00`).toLocaleString("en-US", { month: "long" })
    : "last month";

  return (
    <>
      <PageTop title="Dashboard" sub={formatDate(today())}>
        <AddDealButton />
      </PageTop>
      <div className="band">
        <Tile
          color="var(--sea-green)"
          label="Revenue won this month"
          value={<Money cents={d.tiles.revenue_won_month_cents} />}
          note={
            <>
              <b data-testid="tile-deals-won">{d.tiles.deals_won_month}</b>{" "}
              {d.tiles.deals_won_month === 1 ? "deal" : "deals"} won, {formatMoney(prev?.revenue_cents ?? 0)} in{" "}
              {prevName}
            </>
          }
          testId="tile-revenue-won"
          spark={months.map((m) => m.revenue_cents)}
        />
        <Tile
          color="var(--marigold)"
          label="Open pipeline value"
          value={<Money cents={d.tiles.open_pipeline_cents} />}
          note={countOf(d.tiles.open_deal_count, "open deal")}
          testId="tile-pipeline"
        />
        <Tile
          color="var(--coral)"
          label="Expected revenue"
          value={<Money cents={d.tiles.expected_revenue_cents} />}
          note="Value × probability of close"
          testId="tile-expected"
        />
        <Tile
          color="var(--cerulean)"
          label="Follow-ups waiting"
          value={overdue + upcoming}
          note={`${overdue} overdue, ${upcoming} coming up`}
          testId="tile-followups"
        />
      </div>
      <div className="grid">
        <div className="panel c5">
          <div className="hd">
            <h2>Revenue won by month</h2>
            <span className="sub">Last 12 months</span>
          </div>
          <div role="img" aria-label="Line chart of revenue won in each of the last 12 months" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={months} margin={{ top: 12, right: 14, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={GREEN} stopOpacity={0.22} />
                    <stop offset="1" stopColor={GREEN} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tickMargin={10}
                />
                <YAxis
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatMoneyShort(v)}
                  width={64}
                  label={{
                    value: "Revenue won (USD)",
                    angle: -90,
                    position: "insideLeft",
                    fill: MUTED,
                    fontSize: 11,
                    style: { textAnchor: "middle" },
                  }}
                />
                <Tooltip content={<ChartTip format={formatMoney} />} cursor={{ stroke: GRID }} />
                <Area
                  type="linear"
                  dataKey="done"
                  stroke="none"
                  fill="url(#revArea)"
                  isAnimationActive={false}
                  activeDot={false}
                />
                <Line
                  type="linear"
                  dataKey="done"
                  stroke={GREEN}
                  strokeWidth={3}
                  strokeLinecap="round"
                  dot={{ r: 3.5, fill: GREEN, stroke: GREEN, strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="partial"
                  stroke={GREEN}
                  strokeWidth={3}
                  strokeDasharray="3 6"
                  strokeLinecap="round"
                  dot={(p: { cx?: number; cy?: number; index?: number }) =>
                    p.index === months.length - 1 ? (
                      <circle
                        key="now"
                        cx={p.cx}
                        cy={p.cy}
                        r={5}
                        fill="var(--panel)"
                        stroke={GREEN}
                        strokeWidth={2.5}
                      />
                    ) : (
                      <g key={`blank-${p.index}`} />
                    )
                  }
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel c4">
          <div className="hd">
            <h2>Deals won by month</h2>
            <span className="sub">Last 12 months</span>
          </div>
          <div role="img" aria-label="Bar chart of deals won in each of the last 12 months" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tickMargin={10}
                />
                <YAxis
                  allowDecimals={false}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                  label={{
                    value: "Deals won",
                    angle: -90,
                    position: "insideLeft",
                    fill: MUTED,
                    fontSize: 11,
                    style: { textAnchor: "middle" },
                  }}
                />
                <Tooltip
                  content={<ChartTip format={(n) => `${n} deal${n === 1 ? "" : "s"} won`} />}
                  cursor={{ fill: "var(--faint)" }}
                />
                <Bar dataKey="deals_won" fill={GREEN} radius={[5, 5, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                  {months.map((m) => (
                    <Cell key={m.month} fill={GREEN} fillOpacity={m.current ? 0.55 : 1} />
                  ))}
                  <LabelList
                    dataKey="deals_won"
                    position="top"
                    fill={INK}
                    fontSize={11}
                    fontWeight={600}
                    fontFamily="JetBrains Mono"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel c3">
          <div className="hd">
            <h2>Expected revenue</h2>
            <span className="sub">By open stage</span>
          </div>
          <div className="donutwrap">
            <div className="donut" role="img" aria-label="Donut chart of expected revenue by open stage">
              <PieChart width={176} height={176}>
                <Pie
                  data={donut}
                  dataKey="expected_revenue_cents"
                  nameKey="stage"
                  innerRadius={62}
                  outerRadius={88}
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={1}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {donut.map((p) => (
                    <Cell key={p.stage} fill={STAGE_COLORS[p.stage].bar} />
                  ))}
                </Pie>
                <Tooltip content={<PieTip />} />
              </PieChart>
              <div className="donut-mid">
                <b>{formatMoneyShort(expectedTotal)}</b>
                <span>expected</span>
              </div>
            </div>
            <div className="legend">
              {d.pipeline.map((p) => (
                <div key={p.stage}>
                  <span>
                    <i style={{ background: STAGE_COLORS[p.stage].bar }} />
                    {p.stage}
                  </span>
                  <b>{formatMoney(p.expected_revenue_cents)}</b>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="panel c4">
          <div className="hd">
            <h2>Sales funnel</h2>
            <span className="sub">Value reaching each stage</span>
          </div>
          <div className="funnel" data-testid="funnel">
            {d.funnel.map((f) => (
              <div
                className="bar-row"
                key={f.stage}
                title={`${f.stage}: ${formatMoney(f.value_cents)} across ${countOf(f.count, "deal")}`}
              >
                <span className="lab">{f.stage}</span>
                <div className="slot">
                  <div
                    className="fbar"
                    style={{
                      width: `${Math.max((f.value_cents / funnelMax) * 100, 44)}%`,
                      background: STAGE_COLORS[f.stage].bar,
                      color: STAGE_COLORS[f.stage].ink,
                    }}
                  >
                    <span className="mono">{formatMoney(f.value_cents)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel c4">
          <div className="hd">
            <h2>Open pipeline by stage</h2>
            <span className="sub">Value and expected</span>
          </div>
          <div className="stages" data-testid="pipeline-visual">
            {d.pipeline.map((p) => (
              <div
                className="bar-row"
                key={p.stage}
                title={`${p.stage}: ${formatMoney(p.value_cents)} in ${countOf(p.count, "deal")}, expected ${formatMoney(p.expected_revenue_cents)}`}
              >
                <span className="lab">{p.stage}</span>
                <div className="sbar">
                  <i
                    className="val"
                    style={{ width: `${(p.value_cents / maxPipeline) * 100}%`, background: STAGE_COLORS[p.stage].bar }}
                  />
                  <i
                    style={{
                      width: `max(${(p.expected_revenue_cents / maxPipeline) * 100}%, 14px)`,
                      background: STAGE_COLORS[p.stage].bar,
                    }}
                  />
                </div>
                <span className="mono">{formatMoney(p.value_cents)}</span>
              </div>
            ))}
          </div>
          <div className="legend-line">
            <span>
              <i style={{ background: "var(--stage-new-bar)" }} />
              Expected revenue
            </span>
            <span>
              <i style={{ background: "var(--stage-new-bar)", opacity: 0.35 }} />
              Total value
            </span>
          </div>
        </div>
        <FollowUps data={d.follow_ups} />
        <Recent d={d} />
      </div>
    </>
  );
}

function Recent({ d }: { d: Dashboard }) {
  const label = (a: Activity) =>
    a.kind === "stage_change" ? "Stage change" : a.type[0].toUpperCase() + a.type.slice(1);
  return (
    <div className="panel c12">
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
              <th>Contact</th>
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
                  <td>
                    {a.description || <span className="mut">No description</span>}
                    <div className="sub">Added by {a.created_by_name}</div>
                  </td>
                  <td>
                    <Link className="link" to={rec.to}>
                      {rec.name}
                    </Link>
                  </td>
                  <td className="mut">{a.deal_id && a.contact_name ? a.contact_name : ""}</td>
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
  );
}
