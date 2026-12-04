// Copy tells. Invented companies and people; amounts and times are sample data.
import { Bars, Btn, Head, Panel, Rows, State } from "./parts.tsx";
import type { TellExample } from "./types.ts";

const INVOICES = [
  ["Nov 2026", "Paid", "$1,240.00"],
  ["Oct 2026", "Paid", "$1,240.00"],
  ["Sep 2026", "Refunded", "$310.00"],
];
const invoiceRows = INVOICES.map(
  ([m, s, a]) =>
    `<div class="row between"><span>${m}</span><span class="row"><span class="muted">${s}</span><span class="num" style="width:76px;text-align:right">${a}</span></span></div>`,
).join("");

export const text: Record<string, TellExample> = {
  eyebrow: {
    slop: {
      css: ".eyebrow{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:#7c6cf0;margin-bottom:6px}",
      html: `<div class="card"><div><p class="eyebrow">02 — Billing overview</p><div class="row between"><p class="title">Invoices</p><span class="btn">Download all</span></div></div><div class="list">${invoiceRows}</div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Invoices" action={<Btn tone="quiet">Download all</Btn>} />
        <Rows numeric={[2]} rows={INVOICES} />
      </Panel>
    ),
  },

  "subtitle-stack": {
    slop: {
      css: ".sw{width:34px;height:20px;border-radius:999px;background:var(--accent);flex:none}.sw.off{background:var(--surface-3)}.help{font-size:12px;color:var(--fg-subtle)}",
      html: `<div class="card"><div><p class="title">Notifications</p><p class="small muted">Manage your notification preferences</p><p class="small muted">Choose how and when you want to be notified about activity in your workspace.</p></div><div class="list"><div class="row between"><div><p>Mentions</p><p class="help">Get notified when someone mentions you.</p></div><span class="sw"></span></div><div class="row between"><div><p>Weekly digest</p><p class="help">Receive a weekly summary of activity.</p></div><span class="sw off"></span></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Notifications" sub="Sent to maya@harbourfreight.co" />
        <Rows
          rows={[
            ["Mentions", <Switch key="m" on />],
            ["Weekly digest", <Switch key="w" />],
            ["Failed payments", <Switch key="f" on />],
          ]}
          numeric={[1]}
        />
      </Panel>
    ),
  },

  "said-twice": {
    slop: {
      css: ".big{font-size:28px;font-weight:700;letter-spacing:-.02em}.up{color:#16a34a;font-size:13px;font-weight:600}",
      html: `<div class="card"><p class="muted small">Weekly signups</p><div><p class="big num">1,326</p><p class="up">+12% vs last week</p><p class="small muted num">Previous: 1,184</p></div><p class="small muted">Signups grew by 12% compared to last week, up from 1,184.</p></div>`,
    },
    fixed: (
      <Panel>
        <p className="text-meta text-fg-muted">Weekly signups</p>
        <div className="flex items-center gap-3">
          <p className="text-2xl font-semibold tabular-nums">1,326</p>
          <State tone="ok">+12% vs last week</State>
        </div>
        <Bars values={[38, 52, 47, 61, 58, 74, 80]} labels={["M", "T", "W", "T", "F", "S", "S"]} />
      </Panel>
    ),
  },

  "orphan-meta": {
    slop: {
      css: ".corner{position:absolute;top:16px;right:20px;font-size:11px;color:var(--fg-subtle)}.pill{font-size:10px;font-weight:600;padding:1px 7px;border-radius:999px;margin-left:6px;vertical-align:1px}.new{background:#dcfce7;color:#166534}.beta{background:#ede9fe;color:#5b21b6}.v{background:var(--surface-2);color:var(--fg-muted)}.card{position:relative}",
      html: `<div class="card"><span class="corner">Updated 2m ago</span><p class="title">Deploys</p><div class="list"><div class="row between"><span>web<span class="pill new">New</span></span><span class="muted small">main</span></div><div class="row between"><span>api<span class="pill beta">Beta</span><span class="pill v">v2.4</span></span><span class="muted small">main</span></div><div class="row between"><span>worker<span class="pill new">New</span></span><span class="muted small">fix/retry</span></div></div><p class="small muted" style="text-align:right">1 not measured</p></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Deploys" />
        <Rows
          numeric={[2]}
          rows={[
            [
              <span key="w" className="flex items-center gap-2">
                web <State tone="accent">Building</State>
              </span>,
              "main",
              "now",
            ],
            ["api", "main", "2m ago"],
            ["worker", "fix/retry", "1h ago"],
          ]}
        />
      </Panel>
    ),
  },

  "too-much-text": {
    slop: {
      css: ".intro{font-size:13px;color:var(--fg-muted);background:var(--surface-2);border-radius:10px;padding:10px 12px}",
      html: `<div class="card"><p class="title">Assigned to you</p><p class="intro">This is your inbox. Here you can see all of the tickets that have been assigned to you by your team. Click on any ticket to open it and reply to the customer. Tickets are sorted by the time they were received.</p><div class="list"><div class="row between"><span>Refund for double charge</span><span class="muted small num">4m</span></div><div class="row between"><span>Can't add a teammate</span><span class="muted small num">18m</span></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Assigned to you" sub="4 open" />
        <Rows
          numeric={[1]}
          rows={[
            ["Refund for double charge", "4m"],
            ["Can't add a teammate", "18m"],
            ["Export stuck at 90%", "41m"],
            ["Change billing email", "2h"],
          ]}
        />
      </Panel>
    ),
  },

  "sentence-button": {
    slop: {
      css: ".btn.big{background:#6d28d9;color:#fff;white-space:normal;height:auto;min-height:32px;padding:7px 14px}.ghost{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 1px var(--line-strong)}",
      html: `<div class="card"><p class="title">Bring in your contacts</p><p class="small muted">CSV or vCard, up to 50,000 rows.</p><div class="row" style="flex-wrap:wrap"><span class="btn big">Click here to get started with importing your contacts</span><span class="btn ghost">Learn more</span></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Bring in your contacts" sub="CSV or vCard, up to 50,000 rows." />
        <div className="flex items-center gap-3">
          <Btn tone="accent">Import contacts</Btn>
          <Btn tone="quiet">Skip for now</Btn>
        </div>
      </Panel>
    ),
  },

  "hype-copy": {
    slop: {
      css: ".h{font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.15}",
      html: `<div class="card"><p class="h">Supercharge your database workflow</p><p class="muted">Seamlessly unlock effortless backups — empower your team to elevate every deploy. Not just backups, it's peace of mind.</p><div class="row"><span class="btn">Get started</span></div></div>`,
    },
    fixed: (
      <Panel>
        <p className="text-xl font-semibold leading-tight tracking-tight">
          Nightly Postgres backups, restored in one click
        </p>
        <p className="text-fg-muted">
          Point-in-time restore for databases up to 2 TB. From $12 a month per database.
        </p>
        <div>
          <Btn tone="accent">Back up a database</Btn>
        </div>
      </Panel>
    ),
  },

  "fake-specificity": {
    slop: {
      css: ".av{width:22px;height:22px;border-radius:50%;background:linear-gradient(135deg,#a78bfa,#60a5fa);flex:none}",
      html: `<div class="card"><div class="row between"><p class="title">Welcome back, User 👋</p><span class="small muted">Trusted by 10,000+ teams</span></div><div class="list">${[
        ["Acme Inc", "John Doe", "10 seats"],
        ["Globex Corp", "Jane Doe", "10 seats"],
        ["Your Company", "Lorem Ipsum", "XX seats"],
      ]
        .map(
          ([c, p, n]) =>
            `<div class="row"><span style="flex:1">${c}</span><span class="row muted"><span class="av"></span>${p}</span><span class="muted num" style="width:64px;text-align:right">${n}</span></div>`,
        )
        .join("")}</div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Accounts" action={<State>Sample data</State>} />
        <Rows
          numeric={[2]}
          rows={[
            ["Harbour Freight Co", "Maya Lind", "14 seats"],
            ["Quillpad", "Tomás Reyes", "6 seats"],
            ["Northwind Clinics", "Aiko Mori", "32 seats"],
          ]}
        />
      </Panel>
    ),
  },
};

function Switch({ on = false }: { on?: boolean }) {
  return (
    <span
      role="img"
      aria-label={on ? "On" : "Off"}
      className={`ml-auto flex h-6 w-10 items-center rounded-full p-1 ${on ? "justify-end bg-accent" : "bg-surface-3"}`}
    >
      <span className="size-4 rounded-full bg-surface shadow-tile" />
    </span>
  );
}
