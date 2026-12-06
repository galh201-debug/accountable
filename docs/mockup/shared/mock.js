/* Accountable mockups: sample data, formatters, icons and SVG charts.
   Every figure on every mockup is computed from the data below, so the
   dashboard and the pipeline always agree. "Today" is fixed so the pictures stay the same. */

const TODAY = "2026-12-06";

const STAGES = [
  { key: "New",         prob: 5,   color: "#9FB4BC", ink: "#4F6D79" },
  { key: "Qualified",   prob: 20,  color: "#118AB2", ink: "#0E6F90" },
  { key: "Proposal",    prob: 40,  color: "#FFC145", ink: "#8A5A00" },
  { key: "Negotiation", prob: 70,  color: "#F78C6B", ink: "#B4492A" },
  { key: "Won",         prob: 100, color: "#06D6A0", ink: "#04785B" },
  { key: "Lost",        prob: 0,   color: "#EF476F", ink: "#C42A52" },
];
const stageOf = (k) => STAGES.find((s) => s.key === k);

/* [name, organization, main contact, stage, value in dollars, close date] */
const RAW_DEALS = [
  ["Website rebuild",        "Harbor & Finch",     "Maya Chen",       "New",         18500, "2027-02-20"],
  ["Fleet tracking pilot",   "Northwind Logistics","Tomas Reyes",     "New",         24000, "2027-03-05"],
  ["Menu app licence",       "Olive Table Group",  "Sofia Marino",    "New",          7800, "2027-01-28"],
  ["Clinic booking system",  "Brightside Dental",  "Dr. Aisha Khan",  "Qualified",   32400, "2027-01-15"],
  ["Warehouse analytics",    "Northwind Logistics","Tomas Reyes",     "Qualified",   41000, "2026-11-28"],
  ["Solar monitoring",       "Greenfield Energy",  "Liam O'Brien",    "Qualified",   56000, "2027-02-10"],
  ["Annual support plan",    "Cobalt Legal",       "Priya Nair",      "Proposal",    14200, "2026-12-20"],
  ["Site survey software",   "Greenfield Energy",  "Liam O'Brien",    "Proposal",    28600, "2026-11-30"],
  ["Loyalty programme",      "Olive Table Group",  "Sofia Marino",    "Proposal",    19900, "2027-01-12"],
  ["Patient portal",         "Brightside Dental",  "Dr. Aisha Khan",  "Negotiation", 46500, "2026-12-15"],
  ["Document automation",    "Cobalt Legal",       "Priya Nair",      "Negotiation", 38000, "2026-12-02"],
  ["Route planner licence",  "Northwind Logistics","Tomas Reyes",     "Negotiation", 22750, "2026-12-18"],
  ["Booking widget",         "Harbor & Finch",     "Maya Chen",       "Won",         12300, "2026-12-03"],
  ["Fleet dashboards",       "Northwind Logistics","Tomas Reyes",     "Won",         27800, "2026-12-01"],
  ["Energy audit tool",      "Greenfield Energy",  "Liam O'Brien",    "Won",         34000, "2026-11-19"],
  ["Clinic reminders",       "Brightside Dental",  "Dr. Aisha Khan",  "Won",         15200, "2026-11-14"],
  ["Kitchen display",        "Olive Table Group",  "Sofia Marino",    "Won",          9400, "2026-11-08"],
  ["Intranet refresh",       "Cobalt Legal",       "Priya Nair",      "Lost",        15000, "2026-11-22"],
  ["Pricing engine",         "Harbor & Finch",     "Maya Chen",       "Lost",        21000, "2026-11-05"],
];

const DEALS = RAW_DEALS.map(([name, org, contact, stage, value, close], i) => ({
  id: i + 1, name, org, contact, stage, value, close,
  prob: stageOf(stage).prob,
  open: stage !== "Won" && stage !== "Lost",
  late: stage !== "Won" && stage !== "Lost" && close < TODAY,
}));
const dealsIn = (stage) => DEALS.filter((d) => d.stage === stage);
const sum = (arr, f) => arr.reduce((t, x) => t + f(x), 0);
const expected = (d) => d.value * d.prob / 100;

const OPEN = DEALS.filter((d) => d.open);
const OPEN_VALUE = sum(OPEN, (d) => d.value);
const OPEN_EXPECTED = Math.round(sum(OPEN, expected));

const stageTotals = (stage) => {
  const ds = dealsIn(stage);
  return { count: ds.length, value: sum(ds, (d) => d.value), expected: Math.round(sum(ds, expected)) };
};

/* Last 12 months. Nov and Dec are computed from the won deals above. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EARLIER = [[38200, 3], [41500, 3], [52800, 4], [47100, 3], [63400, 5], [58900, 4], [71200, 5], [66000, 4], [82700, 6], [77300, 5]];
const wonIn = (prefix) => DEALS.filter((d) => d.stage === "Won" && d.close.startsWith(prefix));
const SERIES = MONTHS.map((m, i) => {
  if (i < 10) return { month: m, revenue: EARLIER[i][0], deals: EARLIER[i][1] };
  const ds = wonIn(i === 10 ? "2026-11" : "2026-12");
  return { month: m, revenue: sum(ds, (d) => d.value), deals: ds.length };
});
const THIS_MONTH = SERIES[11], LAST_MONTH = SERIES[10];

/* Funnel: a deal counts toward every stage it has reached. Won deals count too, lost deals do not. */
const FUNNEL = ["New", "Qualified", "Proposal", "Negotiation", "Won"].map((key, i, all) => {
  const reached = DEALS.filter((d) => d.stage !== "Lost" && all.indexOf(d.stage) >= i);
  return { key, value: sum(reached, (d) => d.value), count: reached.length };
});

const FOLLOW_UPS = [
  { overdue: true,  days: -5, title: "Send revised quote",        deal: "Document automation",   org: "Cobalt Legal",        type: "email" },
  { overdue: true,  days: -2, title: "Call back about survey scope", deal: "Site survey software", org: "Greenfield Energy",   type: "call" },
  { overdue: false, days: 1,  title: "Confirm demo time",         deal: "Patient portal",        org: "Brightside Dental",   type: "call" },
  { overdue: false, days: 3,  title: "Email contract draft",      deal: "Route planner licence", org: "Northwind Logistics", type: "email" },
  { overdue: false, days: 6,  title: "Check pilot budget",        deal: "Fleet tracking pilot",  org: "Northwind Logistics", type: "note" },
];
const dueText = (d) => d === 0 ? "Due today" : d === 1 ? "Due tomorrow" : d > 0 ? `Due in ${d} days` : d === -1 ? "1 day overdue" : `${-d} days overdue`;

const RECENT = [
  { type: "move",  text: "Moved from Proposal to Won",          about: "Booking widget",        who: "Maya Chen",      when: "3 days ago" },
  { type: "call",  text: "Call about licence terms",            about: "Route planner licence", who: "Tomas Reyes",    when: "Yesterday" },
  { type: "move",  text: "Moved from Qualified to Proposal",    about: "Site survey software",  who: "Liam O'Brien",   when: "Yesterday" },
  { type: "email", text: "Sent the pricing summary",            about: "Patient portal",        who: "Dr. Aisha Khan", when: "2 days ago" },
  { type: "note",  text: "Wants a second demo for the partners", about: "Annual support plan",  who: "Priya Nair",     when: "3 days ago" },
  { type: "move",  text: "Moved from Negotiation to Won",       about: "Fleet dashboards",      who: "Tomas Reyes",    when: "5 days ago" },
];

/* Formatters */
const usd = (n) => "$" + Math.round(n).toLocaleString("en-US") + " USD";
const usdShort = (n) => n >= 1000 ? "$" + (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + "k" : "$" + n;
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
const initials = (name) => name.replace(/^Dr\. /, "").split(" ").map((p) => p[0]).slice(0, 2).join("");

/* Icons */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  organizations: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 8h3M8 12h3M8 16h3"/>',
  contacts: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2.2.7 3.5 2.6 3.5 5.6"/>',
  deals: '<path d="M12 3v18M16.5 7.5c-.8-1.2-2.4-2-4.5-2-2.6 0-4.2 1.2-4.2 3 0 4.2 9 2 9 6.2 0 1.8-1.8 3.3-4.8 3.3-2.4 0-4.2-.9-5-2.4"/>',
  pipeline: '<rect x="3" y="4" width="5" height="16" rx="1.6"/><rect x="10" y="4" width="5" height="10" rx="1.6"/><rect x="17" y="4" width="4" height="13" rx="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  call: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  note: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>',
  move: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21a2 2 0 0 0 4 0"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

/* Tooltip shared by the charts */
function tipEl() {
  let t = document.getElementById("tip");
  if (!t) { t = document.createElement("div"); t.id = "tip"; document.body.appendChild(t); }
  return t;
}
document.addEventListener("mouseover", (e) => {
  const h = e.target.closest("[data-tip]");
  const t = tipEl();
  if (!h) { t.style.opacity = 0; return; }
  t.innerHTML = h.dataset.tip;
  const r = h.getBoundingClientRect();
  t.style.opacity = 1;
  t.style.left = Math.max(8, r.left + r.width / 2 - t.offsetWidth / 2) + "px";
  t.style.top = Math.max(8, r.top - t.offsetHeight - 8) + "px";
});

/* ---------- Charts: plain SVG strings ---------- */
const AX = "#5B7782", GRID = "#E3EAEC", INK = "#073B4C";
const niceMax = (v, step) => Math.ceil(v / step) * step;
const txt = (x, y, s, o = {}) =>
  `<text x="${x}" y="${y}" fill="${o.fill || AX}" font-size="${o.size || 11}" text-anchor="${o.anchor || "start"}" font-family="${o.mono === false ? "Instrument Sans" : "JetBrains Mono"}" ${o.weight ? `font-weight="${o.weight}"` : ""} ${o.rot ? `transform="rotate(${o.rot} ${x} ${y})"` : ""}>${s}</text>`;

/* Line chart of revenue won by month. The current month is partial, so its segment is dashed. */
function lineChart({ w = 560, h = 260, color = "#06D6A0", step = 20000, yTitle = "Revenue won (USD)" } = {}) {
  const p = { l: 62, r: 20, t: 22, b: 32 };
  const max = niceMax(Math.max(...SERIES.map((s) => s.revenue)), step);
  const x = (i) => p.l + (i * (w - p.l - p.r)) / (SERIES.length - 1);
  const y = (v) => p.t + (1 - v / max) * (h - p.t - p.b);
  let g = "";
  for (let v = 0; v <= max; v += step) g += `<line x1="${p.l}" x2="${w - p.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(p.l - 10, y(v) + 4, usdShort(v), { anchor: "end" });
  const pts = SERIES.map((s, i) => [x(i), y(s.revenue)]);
  const solid = pts.slice(0, -1).map((q, i) => (i ? "L" : "M") + q[0] + " " + q[1]).join(" ");
  const dash = `M${pts[10][0]} ${pts[10][1]} L${pts[11][0]} ${pts[11][1]}`;
  const area = solid + ` L${pts[10][0]} ${y(0)} L${pts[0][0]} ${y(0)} Z`;
  const gid = "lg" + Math.random().toString(36).slice(2, 7);
  let dots = "", hits = "";
  SERIES.forEach((s, i) => {
    const last = i === 11;
    dots += `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="${last ? 5 : 3.5}" fill="${last ? "#fff" : color}" stroke="${color}" stroke-width="2.5"/>`;
    hits += `<rect x="${pts[i][0] - (w - p.l - p.r) / 22}" y="${p.t}" width="${(w - p.l - p.r) / 11}" height="${h - p.t - p.b}" fill="transparent" data-tip="${s.month}${last ? " (to date)" : ""}<br><b>${usd(s.revenue)}</b>"/>`;
  });
  const xl = SERIES.map((s, i) => txt(x(i), h - 10, s.month, { anchor: "middle" })).join("");
  const lx = pts[11];
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Revenue won by month, last 12 months">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${g}${txt(14, (h - p.b + p.t) / 2, yTitle, { rot: -90, anchor: "middle", mono: false, size: 11 })}
    <path d="${area}" fill="url(#${gid})"/>
    <path d="${solid}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${dash}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="3 6" stroke-linecap="round"/>
    ${dots}${xl}${txt(lx[0] + 6, lx[1] + 26, usdShort(THIS_MONTH.revenue), { anchor: "end", fill: INK, weight: 600, size: 12 })}${hits}</svg>`;
}

/* Bar chart of deals won by month. */
function barChart({ w = 560, h = 260, color = "#06D6A0", yTitle = "Deals won" } = {}) {
  const p = { l: 44, r: 12, t: 22, b: 32 };
  const max = 8, step = 2;
  const bw = ((w - p.l - p.r) / SERIES.length) * 0.58, slot = (w - p.l - p.r) / SERIES.length;
  const y = (v) => p.t + (1 - v / max) * (h - p.t - p.b);
  let g = "";
  for (let v = 0; v <= max; v += step) g += `<line x1="${p.l}" x2="${w - p.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(p.l - 10, y(v) + 4, v, { anchor: "end" });
  let bars = "";
  SERIES.forEach((s, i) => {
    const cx = p.l + slot * i + slot / 2, last = i === 11;
    bars += `<rect x="${cx - bw / 2}" y="${y(s.deals)}" width="${bw}" height="${y(0) - y(s.deals)}" rx="5" fill="${color}" ${last ? 'opacity=".55"' : ""} data-tip="${s.month}${last ? " (to date)" : ""}<br><b>${s.deals}</b> deals won"/>`;
    bars += txt(cx, y(s.deals) - 7, s.deals, { anchor: "middle", fill: INK, weight: 600 });
    bars += txt(cx, h - 10, s.month, { anchor: "middle" });
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Deals won by month, last 12 months">
    ${g}${txt(12, (h - p.b + p.t) / 2, yTitle, { rot: -90, anchor: "middle", mono: false })}${bars}</svg>`;
}

/* Open pipeline by stage: pale bar is the value, solid bar is the expected revenue. */
function stageBars({ w = 560, rowH = 46 } = {}) {
  const stages = STAGES.slice(0, 4), p = { l: 104, r: 150 };
  const rows = stages.map((s) => ({ s, ...stageTotals(s.key) }));
  const max = Math.max(...rows.map((r) => r.value));
  const h = rows.length * rowH + 30;
  let o = "";
  rows.forEach((r, i) => {
    const y = 8 + i * rowH, len = (w - p.l - p.r) * (r.value / max), exp = (w - p.l - p.r) * (r.expected / max);
    o += txt(0, y + 20, r.s.key, { fill: INK, mono: false, size: 13, weight: 600 });
    o += `<rect x="${p.l}" y="${y + 6}" width="${len}" height="22" rx="7" fill="${r.s.color}" opacity=".35" data-tip="${r.s.key}<br>Value <b>${usd(r.value)}</b><br>Expected <b>${usd(r.expected)}</b>"/>`;
    o += `<rect x="${p.l}" y="${y + 6}" width="${Math.max(exp, 14)}" height="22" rx="7" fill="${r.s.color}"/>`;
    o += txt(p.l + len + 10, y + 21, usd(r.value), { fill: INK, weight: 500, size: 11.5 });
  });
  const ly = h - 8;
  o += `<rect x="${p.l}" y="${ly - 10}" width="12" height="12" rx="4" fill="#9FB4BC"/>` + txt(p.l + 18, ly, "Expected revenue", { mono: false, size: 12 });
  o += `<rect x="${p.l + 130}" y="${ly - 10}" width="12" height="12" rx="4" fill="#9FB4BC" opacity=".35"/>` + txt(p.l + 148, ly, "Total value", { mono: false, size: 12 });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Open pipeline by stage">${o}</svg>`;
}

/* Sales funnel: the value that reaches each stage. */
function funnel({ w = 560, rowH = 46 } = {}) {
  const p = { l: 104, r: 12 }, max = FUNNEL[0].value, h = FUNNEL.length * rowH + 4;
  const full = w - p.l - p.r;
  let o = "";
  FUNNEL.forEach((f, i) => {
    const s = stageOf(f.key), len = Math.max(full * (f.value / max), 90), y = 4 + i * rowH, x = p.l + (full - len) / 2;
    const dark = f.key === "Qualified";
    o += txt(0, y + 24, f.key, { fill: INK, mono: false, size: 13, weight: 600 });
    o += `<rect x="${x}" y="${y}" width="${len}" height="${rowH - 8}" rx="9" fill="${s.color}" data-tip="${f.key}<br><b>${usd(f.value)}</b> across ${f.count} deals<br>${Math.round((f.value / max) * 100)}% of all deals"/>`;
    o += txt(x + len / 2, y + 24, usdShort(f.value), { anchor: "middle", fill: dark ? "#fff" : INK, weight: 600, size: 12.5 });
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Sales funnel by stage">${o}</svg>`;
}

/* One stacked band showing how the open pipeline splits across stages. */
function stackedBand({ w = 760, h = 56, gap = 4 } = {}) {
  const stages = STAGES.slice(0, 4);
  let x = 0, o = "";
  stages.forEach((s, i) => {
    const t = stageTotals(s.key), len = (w - gap * 3) * (t.value / OPEN_VALUE);
    o += `<rect x="${x}" y="0" width="${len}" height="${h}" rx="12" fill="${s.color}" data-tip="${s.key}<br><b>${usd(t.value)}</b> in ${t.count} deals"/>`;
    o += txt(x + 14, 24, s.key, { fill: s.key === "Qualified" ? "#fff" : INK, mono: false, size: 13, weight: 600 });
    o += txt(x + 14, 43, usdShort(t.value), { fill: s.key === "Qualified" ? "#fff" : INK, size: 12, weight: 500 });
    x += len + gap;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Open pipeline split by stage">${o}</svg>`;
}

/* Donut of expected revenue by open stage. */
function donut({ size = 190, thick = 26 } = {}) {
  const stages = STAGES.slice(0, 4), r = (size - thick) / 2, c = 2 * Math.PI * r, tot = OPEN_EXPECTED;
  let off = 0, o = "";
  stages.forEach((s) => {
    const e = stageTotals(s.key).expected, len = (e / tot) * c;
    o += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${thick}" stroke-dasharray="${Math.max(len - 3, 0)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})" data-tip="${s.key}<br>Expected <b>${usd(e)}</b>"/>`;
    off += len;
  });
  o += txt(size / 2, size / 2 - 2, usdShort(tot), { anchor: "middle", fill: INK, size: 22, weight: 600 });
  o += txt(size / 2, size / 2 + 18, "expected", { anchor: "middle", mono: false, size: 12 });
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Expected revenue by stage">${o}</svg>`;
}

/* Tiny trend line for tiles. */
function sparkline(values, { w = 120, h = 36, color = "#06D6A0", strokeW = 2.5 } = {}) {
  const mn = Math.min(...values), mx = Math.max(...values), pad = 4;
  const pts = values.map((v, i) => [pad + (i * (w - pad * 2)) / (values.length - 1), pad + (1 - (v - mn) / (mx - mn || 1)) * (h - pad * 2)]);
  const d = pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" ");
  const e = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="3.5" fill="${color}"/></svg>`;
}

/* Fill every [data-chart] placeholder; each page decides sizes through data attributes. */
function mountCharts() {
  document.querySelectorAll("[data-chart]").forEach((el) => {
    const n = el.dataset.chart, o = {};
    if (el.dataset.w) o.w = +el.dataset.w;
    if (el.dataset.h) o.h = +el.dataset.h;
    if (el.dataset.color) o.color = el.dataset.color;
    if (el.dataset.size) o.size = +el.dataset.size;
    if (el.dataset.rowh) o.rowH = +el.dataset.rowh;
    el.innerHTML = { line: lineChart, bar: barChart, stages: stageBars, funnel, band: stackedBand, donut }[n](o);
  });
}

/* Views: #dashboard and #pipeline, driven by nav links with data-view. */
function initViews() {
  const show = () => {
    const v = (location.hash || "#dashboard").slice(1);
    document.querySelectorAll(".view").forEach((el) => (el.hidden = el.id !== "view-" + v));
    document.querySelectorAll("[data-view]").forEach((a) => { if (a.dataset.view !== v) a.removeAttribute("aria-current"); else a.setAttribute("aria-current", "page"); });
  };
  window.addEventListener("hashchange", show);
  show();
}
