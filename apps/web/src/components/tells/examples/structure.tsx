// Containers and structure. Sample data.
import { Bars, Btn, Head, Panel, Rows, State } from "./parts.tsx";
import type { TellExample } from "./types.ts";

const MEMBERS = [
  ["Maya Lind", "Owner", "Today"],
  ["Tomás Reyes", "Admin", "Yesterday"],
  ["Aiko Mori", "Member", "3 days ago"],
];
const CUSTOMERS: [string, string, boolean][] = [
  ["Harbour Freight Co", "Business", false],
  ["Quillpad", "Team", true],
  ["Northwind Clinics", "Business", false],
  ["Ostara Studio", "Free", false],
];

const memberRows = MEMBERS.map(
  ([n, r, a]) =>
    `<div class="row between"><span>${n}</span><span class="row small muted"><span>${r}</span><span style="width:84px;text-align:right">${a}</span></span></div>`,
).join("");

export const structure: Record<string, TellExample> = {
  "nested-frames": {
    slop: {
      css: ".inner{border:1px solid var(--line-strong);border-radius:12px;padding:2px 14px;background:var(--surface)}",
      html: `<div class="card"><div class="row between"><p class="title">Team</p><span class="btn">Invite</span></div><div class="inner list">${memberRows}</div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Team" action={<Btn tone="quiet">Invite</Btn>} />
        <Rows numeric={[2]} rows={MEMBERS} />
      </Panel>
    ),
  },

  "everything-carded": {
    slop: {
      css: ".g{display:grid;grid-template-columns:1fr 1fr;gap:8px}.c{border:1px solid var(--line-strong);border-radius:12px;padding:10px 12px;font-size:13px}.c p:first-child{font-size:11px;color:var(--fg-subtle)}.wide{grid-column:span 2}",
      html: `<div class="card"><p class="title">Website relaunch</p><div class="g"><div class="c"><p>Owner</p><p>Maya Lind</p></div><div class="c"><p>Due</p><p>12 Jan 2027</p></div><div class="c"><p>Budget</p><p class="num">$18,000</p></div><div class="c"><p>Status</p><p>On track</p></div><div class="c wide"><p>Brief</p><p>New pricing page and docs search before the January launch.</p></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Website relaunch" action={<State tone="ok">On track</State>} />
        <dl className="grid grid-cols-3 gap-4">
          {[
            ["Owner", "Maya Lind"],
            ["Due", "12 Jan 2027"],
            ["Budget", "$18,000"],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-meta text-fg-muted">{k}</dt>
              <dd className="mt-1 tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-fg-muted">New pricing page and docs search before the January launch.</p>
      </Panel>
    ),
  },

  "card-row": {
    slop: {
      css: ".g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.c{background:var(--surface);border-radius:14px;box-shadow:var(--shadow-tile);padding:14px}.c b{display:block;font-size:20px;letter-spacing:-.02em;margin-top:4px}.wrap{display:flex;flex-direction:column;gap:12px}",
      html: `<div class="wrap"><p class="title">This week</p><div class="g"><div class="c"><span class="small muted">Visitors</span><b class="num">12,480</b></div><div class="c"><span class="small muted">Pageviews</span><b class="num">38,206</b></div><div class="c"><span class="small muted">Bounce</span><b class="num">41%</b></div></div></div>`,
    },
    fixed: (
      <Panel>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-meta text-fg-muted">Visitors this week</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">12,480</p>
          </div>
          <p className="text-right text-meta text-fg-muted">
            <span className="tabular-nums text-fg">38,206</span> pageviews
            <br />
            <span className="tabular-nums text-fg">41%</span> bounce
          </p>
        </div>
        <Bars
          values={[1420, 1610, 1580, 1890, 2010, 1760, 2210]}
          labels={["M", "T", "W", "T", "F", "S", "S"]}
        />
      </Panel>
    ),
  },

  stepper: {
    slop: {
      css: ".steps{display:flex;align-items:center;gap:6px}.s{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:600;background:var(--surface-2);color:var(--fg-muted)}.s.on{background:#6366f1;color:#fff}.line{flex:1;height:2px;background:var(--line-strong)}.line.on{background:#6366f1}.in{height:38px;border-radius:10px;box-shadow:inset 0 0 0 1px var(--line-strong);display:flex;align-items:center;padding:0 12px;width:100%}",
      html: `<div class="card"><div class="steps"><span class="s on">1</span><span class="line on"></span><span class="s on">2</span><span class="line"></span><span class="s">3</span></div><p class="title">Name your workspace</p><div><p class="small muted" style="margin-bottom:6px">Workspace URL</p><div class="in">harbour</div></div><div class="row"><span class="btn">Continue</span></div></div>`,
    },
    fixed: (
      <Panel>
        <div>
          <p className="text-meta text-fg-muted">Step 2 of 3</p>
          <p className="mt-1 text-base font-semibold">Name your workspace</p>
        </div>
        <div>
          <p className="mb-2 text-meta text-fg-muted">Workspace URL</p>
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-40 items-center rounded-full bg-surface-2 px-4">
              harbour
            </span>
            <span className="text-fg-muted">.kesai.app</span>
          </div>
        </div>
        <div className="flex gap-3">
          <Btn tone="accent">Continue</Btn>
          <Btn tone="quiet">Back</Btn>
        </div>
      </Panel>
    ),
  },

  "badge-rainbow": {
    slop: {
      css: ".p{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px}.biz{background:#ffedd5;color:#9a3412}.team{background:#dbeafe;color:#1e40af}.free{background:#f3e8ff;color:#6b21a8}.v{background:#dcfce7;color:#166534;margin-left:6px}.due{background:#fee2e2;color:#991b1b;margin-left:6px}",
      html: `<div class="card"><p class="title">Customers</p><div class="list">${CUSTOMERS.map(
        ([n, plan, due]) =>
          `<div class="row between"><span>${n}</span><span><span class="p ${plan === "Business" ? "biz" : plan === "Team" ? "team" : "free"}">${plan}</span>${due ? '<span class="p due">Past due</span>' : '<span class="p v">Verified</span>'}</span></div>`,
      ).join("")}</div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Customers" />
        <Rows
          numeric={[1]}
          rows={CUSTOMERS.map(([n, plan, due]) => [
            <span key={n} className="flex items-center gap-2">
              {n}
              {due && <State tone="warn">Past due</State>}
            </span>,
            plan,
          ])}
        />
      </Panel>
    ),
  },

  "dead-band": {
    slop: {
      css: ".card{min-height:250px;justify-content:space-between}.chart{display:flex;align-items:flex-end;gap:4px;height:28px}.chart i{flex:1;background:var(--surface-3);border-radius:3px}",
      html: `<div class="card"><div class="row between"><p class="title">Response time</p><span class="small muted num">p95 312 ms</span></div><div class="chart"><i style="height:40%"></i><i style="height:55%"></i><i style="height:48%"></i><i style="height:70%"></i><i style="height:62%"></i><i style="height:90%"></i><i style="height:76%"></i></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Response time" sub="p95 over the last 7 days" />
        <div className="flex items-end gap-6">
          <div className="shrink-0">
            <p className="text-2xl font-semibold tabular-nums">312 ms</p>
            <p className="text-meta text-fg-muted">p50 140 ms</p>
          </div>
          <div className="min-w-0 flex-1">
            <Bars
              values={[208, 286, 248, 351, 312, 455, 312]}
              labels={["M", "T", "W", "T", "F", "S", "S"]}
            />
          </div>
        </div>
      </Panel>
    ),
  },
};
