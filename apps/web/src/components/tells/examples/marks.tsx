// Separators, marks and icons. Sample data.
import { Icon, type IconName, kbd } from "@cc/ui";
import { Btn, Head, Panel, Rows, State } from "./parts.tsx";
import type { TellExample } from "./types.ts";

const MONITORS: [string, boolean, string, string][] = [
  ["checkout-api", true, "Frankfurt", "142 ms"],
  ["search", false, "Virginia", "Timeout"],
  ["webhooks", true, "Singapore", "88 ms"],
];

const ACTIONS: [IconName, string, string][] = [
  ["link", "Copy issue link", "L"],
  ["layers", "Move to project", "M"],
  ["filter", "Filter by label", "F"],
];

export const marks: Record<string, TellExample> = {
  dots: {
    slop: {
      css: ".dot{width:8px;height:8px;border-radius:50%;background:#22c55e;flex:none;box-shadow:0 0 0 3px rgb(34 197 94 / .2)}.dot.red{background:#ef4444;box-shadow:0 0 0 3px rgb(239 68 68 / .2)}",
      html: `<div class="card"><p class="title">Monitors</p><div class="list">${MONITORS.map(
        ([n, up, r, ms]) =>
          `<div class="row"><span class="dot${up ? "" : " red"}"></span><span style="flex:1">${n}</span><span class="small muted num">${r} · ${ms} · 1m ago</span></div>`,
      ).join("")}</div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Monitors" sub="Checked every minute" />
        <Rows
          numeric={[3]}
          rows={MONITORS.map(([n, up, r, ms]) => [
            n,
            up ? "Up" : <State tone="danger">Down</State>,
            r,
            ms,
          ])}
        />
      </Panel>
    ),
  },

  "accent-stripe": {
    slop: {
      css: ".callout{border-left:3px solid #f59e0b;background:rgb(245 158 11 / .1);border-radius:6px;padding:10px 12px;font-size:13px}",
      html: `<div class="card"><p class="title">Payment method</p><div class="callout"><b>Heads up:</b> your card ending 4242 expires in 9 days.</div><div class="row between"><span>Visa ending 4242</span><span class="btn">Update card</span></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Payment method" />
        <div className="flex flex-wrap items-center gap-3">
          <span>Visa ending 4242</span>
          <State tone="warn">Expires in 9 days</State>
          <span className="ml-auto">
            <Btn>Update card</Btn>
          </span>
        </div>
      </Panel>
    ),
  },

  "icon-tiles": {
    slop: {
      css: ".grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.f{background:var(--surface-2);border-radius:12px;padding:12px;font-size:12px}.tile{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;margin-bottom:8px;background:#ede9fe;color:#7c3aed;font-size:14px}.tile.b{background:#dbeafe;color:#2563eb}.tile.g{background:#dcfce7;color:#16a34a}.f b{display:block;font-size:13px;margin-bottom:2px}",
      html: `<div class="card"><p class="title">Built for speed</p><div class="grid"><div class="f"><div class="tile">⚡</div><b>Create fast</b><span class="muted">New issues in seconds</span></div><div class="f"><div class="tile b">👤</div><b>Assign</b><span class="muted">One click away</span></div><div class="f"><div class="tile g">✨</div><b>AI triage</b><span class="muted">Smart status</span></div></div></div>`,
    },
    fixed: (
      <Panel className="gap-1 p-2">
        <div className="flex h-10 items-center gap-3 px-3 text-fg-muted">
          <Icon name="search" size={16} />
          <span>Type a command</span>
        </div>
        {ACTIONS.map(([icon, label, key], i) => (
          <div
            key={label}
            className={`flex h-10 items-center gap-3 rounded-item px-3 ${i === 0 ? "bg-surface-2" : ""}`}
          >
            <Icon name={icon} size={16} className="text-fg-muted" />
            <span className="flex-1">{label}</span>
            <kbd className={kbd}>{key}</kbd>
          </div>
        ))}
      </Panel>
    ),
  },

  "bare-delta": {
    slop: {
      css: ".kpis{display:flex;gap:28px}.k b{display:block;font-size:24px;font-weight:700;letter-spacing:-.02em}.up{color:#16a34a;font-size:13px;font-weight:600}.down{color:#dc2626;font-size:13px;font-weight:600}",
      html: `<div class="card"><p class="title">Revenue</p><div class="kpis"><div class="k"><span class="small muted">MRR</span><b class="num">$48,210</b><span class="up">↑ 12.4%</span></div><div class="k"><span class="small muted">Expansion</span><b class="num">$3,940</b><span class="down">↓ 3.1%</span></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Revenue" />
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <div>
            <p className="text-meta text-fg-muted">MRR</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">$48,210</p>
            <p className="mt-2">
              <State tone="ok">+12.4% vs Nov</State>
            </p>
          </div>
          <div>
            <p className="text-meta text-fg-muted">Expansion</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">$3,940</p>
            <p className="mt-2">
              <State tone="warn">−3.1% vs Nov</State>
            </p>
          </div>
        </div>
      </Panel>
    ),
  },
};
