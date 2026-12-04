// Layout templates. Sample data.
import { Icon } from "@cc/ui";
import { Btn, Head, Panel, Rows, State } from "./parts.tsx";
import type { TellExample } from "./types.ts";

const QUEUE: [string, string, boolean][] = [
  ["Refund for double charge", "12m", false],
  ["SSO loop after update", "48m", true],
  ["Seats not updating", "1h 5m", true],
];

export const template: Record<string, TellExample> = {
  "landing-template": {
    slop: {
      css: ".c{text-align:center;align-items:center}.pill{font-size:11px;font-weight:600;padding:3px 10px;border-radius:999px;background:rgb(139 92 246 / .14);color:#8b5cf6}.h{font-size:22px;font-weight:800;letter-spacing:-.03em;line-height:1.1;background:linear-gradient(90deg,#6366f1,#ec4899);-webkit-background-clip:text;background-clip:text;color:transparent}.ghost{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 1px var(--line-strong)}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%}.g div{background:var(--surface-2);border-radius:10px;padding:10px 8px;font-size:12px}",
      html: `<div class="card c"><span class="pill">✨ New: AI alerts</span><p class="h">The future of monitoring is here</p><p class="small muted">The all-in-one platform for modern teams.</p><div class="row"><span class="btn">Get started</span><span class="btn ghost">Learn more</span></div><div class="g"><div>Fast</div><div>Secure</div><div>Scalable</div></div></div>`,
    },
    fixed: (
      <Panel>
        <p className="text-xl font-semibold leading-tight tracking-tight">
          Know your API is down before your customers do
        </p>
        <div className="rounded-item bg-surface-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium">checkout-api</p>
            <State tone="danger">Down</State>
          </div>
          <p className="mt-1 text-meta text-fg-muted">
            Since 03:12. Timed out after 10 s in Frankfurt and Virginia; paged Maya by SMS.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Btn tone="accent">Monitor an endpoint</Btn>
          <span className="text-meta text-fg-muted">Free for 10 monitors</span>
        </div>
      </Panel>
    ),
  },

  "dashboard-template": {
    slop: {
      css: ".h{font-size:18px;font-weight:700}.g{display:grid;grid-template-columns:1fr 1fr;gap:8px}.k{background:var(--surface-2);border-radius:12px;padding:10px;font-size:12px}.k b{display:block;font-size:17px}.t{width:22px;height:22px;border-radius:7px;background:#ede9fe;margin-bottom:6px}.t.b{background:#dbeafe}.t.g2{background:#dcfce7}.t.o{background:#ffedd5}.up{color:#16a34a;font-weight:600}.down{color:#dc2626;font-weight:600}",
      html: `<div class="card"><p class="h">Welcome back, Alex 👋</p><div class="g"><div class="k"><div class="t"></div><span class="muted">Tickets</span><b class="num">1,284</b><span class="up">↑ 8%</span></div><div class="k"><div class="t b"></div><span class="muted">CSAT</span><b class="num">94%</b><span class="up">↑ 2%</span></div><div class="k"><div class="t g2"></div><span class="muted">Agents</span><b class="num">12</b><span class="up">↑ 1</span></div><div class="k"><div class="t o"></div><span class="muted">Backlog</span><b class="num">37</b><span class="down">↓ 4%</span></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head
          title="Needs a reply"
          sub="Median first reply today: 38 min"
          action={<Btn tone="quiet">Open queue</Btn>}
        />
        <Rows
          numeric={[1]}
          rows={QUEUE.map(([t, age, late]) => [
            <span key={t} className="flex items-center gap-2">
              {t}
              {late && <State tone="warn">Past 45m target</State>}
            </span>,
            age,
          ])}
        />
      </Panel>
    ),
  },

  "thin-empty": {
    slop: {
      css: ".c{align-items:center;text-align:center;padding:28px 20px}.ic{width:52px;height:52px;border-radius:50%;background:rgb(99 102 241 / .14);display:grid;place-items:center;color:#6366f1;font-size:22px}",
      html: `<div class="card c"><div class="ic">⌁</div><p class="title">No data yet</p><p class="small muted">Get started by creating your first webhook.</p><span class="btn">Create webhook</span></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Deliveries" />
        <div aria-hidden className="opacity-40">
          <Rows
            numeric={[2]}
            rows={[
              ["invoice.paid", "200", "120 ms"],
              ["customer.created", "200", "96 ms"],
              ["invoice.failed", "500", "2.1 s"],
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-fg-muted">No deliveries yet.</p>
          <Btn tone="accent">Send test event</Btn>
        </div>
      </Panel>
    ),
  },

  "settings-cards": {
    slop: {
      css: ".c2{background:var(--surface);border-radius:14px;box-shadow:var(--shadow-tile);padding:14px;display:flex;justify-content:space-between;align-items:center;gap:10px}.wrap{display:flex;flex-direction:column;gap:10px;font-size:13px}.in{height:30px;border-radius:8px;box-shadow:inset 0 0 0 1px var(--line-strong);padding:0 10px;display:flex;align-items:center;min-width:120px}.toast{display:flex;gap:10px;align-items:flex-start;background:var(--surface);border-radius:12px;box-shadow:var(--shadow-pop);padding:12px}.ok{width:20px;height:20px;border-radius:50%;background:#22c55e;color:#fff;display:grid;place-items:center;font-size:12px;flex:none}",
      html: `<div class="wrap"><div class="c2"><div><p style="font-weight:600">Workspace name</p><p class="muted">The name of your workspace.</p></div><span class="in">Harbour</span></div><div class="c2"><div><p style="font-weight:600">Time zone</p><p class="muted">Used for reports.</p></div><span class="in">Europe/Oslo</span></div><div class="toast"><span class="ok">✓</span><div><p style="font-weight:600">Success!</p><p class="muted">Your settings have been saved successfully.</p></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Workspace" />
        <Rows
          rows={[
            [
              "Name",
              <span key="n" className="flex items-center justify-end gap-2">
                <span className="flex items-center gap-1 text-meta text-fg-muted">
                  <Icon name="check" size={14} className="text-ok" />
                  Saved
                </span>
                <span className="text-fg">Harbour</span>
              </span>,
            ],
            [
              "Time zone",
              <span key="t" className="text-fg">
                Europe/Oslo
              </span>,
            ],
            [
              "Week starts",
              <span key="w" className="text-fg">
                Monday
              </span>,
            ],
          ]}
          numeric={[1]}
        />
      </Panel>
    ),
  },
};
