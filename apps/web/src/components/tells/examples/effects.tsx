// Visual effects. Sample data.
import { Bars, Btn, Head, Panel } from "./parts.tsx";
import type { TellExample } from "./types.ts";

export const effects: Record<string, TellExample> = {
  glow: {
    slop: {
      css: ".card{background:linear-gradient(135deg,#4f46e5,#a855f7);color:#fff;box-shadow:0 18px 48px -10px rgb(139 92 246 / .75),0 0 0 1px rgb(255 255 255 / .15) inset}.g{font-size:22px;font-weight:800;background:linear-gradient(90deg,#fff,#c4b5fd);-webkit-background-clip:text;background-clip:text;color:transparent}.glass{background:rgb(255 255 255 / .14);backdrop-filter:blur(10px);border-radius:12px;padding:10px 12px;font-size:13px}.btn{background:#fff;color:#4c1d95}",
      html: `<div class="card"><p class="g">Team plan</p><div class="glass">9 of 10 seats used</div><div class="row"><span class="btn">Upgrade</span></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Team plan" sub="$12 per seat a month" />
        <div>
          <div className="flex justify-between text-meta">
            <span>Seats</span>
            <span className="tabular-nums text-fg-muted">9 of 10</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-surface-2">
            <div className="h-2 w-9/10 rounded-full bg-accent" />
          </div>
        </div>
        <div>
          <Btn tone="accent">Add seats</Btn>
        </div>
      </Panel>
    ),
  },

  "pattern-bg": {
    slop: {
      css: ".hero{position:relative;overflow:hidden;border-radius:16px;padding:28px 20px;text-align:center;background:var(--surface)}.hero::before{content:'';position:absolute;inset:0;background-image:radial-gradient(var(--line-strong) 1px,transparent 1px);background-size:14px 14px;-webkit-mask-image:radial-gradient(ellipse at center,#000 30%,transparent 75%);mask-image:radial-gradient(ellipse at center,#000 30%,transparent 75%)}.hero>*{position:relative}.h{font-size:20px;font-weight:700;letter-spacing:-.02em}.beam{display:inline-flex;margin-top:14px;padding:2px;border-radius:999px;background:conic-gradient(from 90deg,#22d3ee,#a855f7,#22d3ee)}.beam .btn{background:var(--surface);color:var(--fg)}.logos{display:flex;justify-content:center;gap:18px;margin-top:18px;font-size:12px;font-weight:700;color:var(--fg-subtle);letter-spacing:.06em}",
      html: `<div class="hero"><p class="h">Deploy from your terminal</p><span class="beam"><span class="btn">Install the CLI</span></span><div class="logos"><span>LOGO</span><span>BRAND</span><span>CORP</span><span>LOGO</span></div></div>`,
    },
    fixed: (
      <Panel>
        <p className="text-xl font-semibold leading-tight tracking-tight">
          Deploy from your terminal
        </p>
        <div className="rounded-item bg-stage p-4 font-mono text-meta leading-relaxed">
          <p>
            <span className="text-fg-subtle">$</span> ferry deploy
          </p>
          <p className="text-fg-muted">Built in 14s, 3 regions</p>
          <p className="text-accent-ink">https://shop.ferry.app</p>
        </div>
        <div>
          <Btn tone="accent">Install the CLI</Btn>
        </div>
      </Panel>
    ),
  },

  "hard-seams": {
    slop: {
      css: ".page{border-radius:16px;overflow:hidden;font-size:13px}.top{background:#0b0c1d;color:#fff;padding:18px 20px 34px}.top .muted{color:#a5a8c8}.bottom{background:#fff;color:#16171c;padding:0 20px 18px}.shot{margin-top:-20px;background:#fff;color:#16171c;border-radius:12px;padding:12px;box-shadow:0 20px 40px -8px rgb(0 0 0 / .6);transform:translateY(-6px)}.bars{display:flex;align-items:flex-end;gap:4px;height:40px;margin-top:8px}.bars i{flex:1;background:#d4d6de;border-radius:3px}",
      html: `<div class="page"><div class="top"><p class="title">Uptime you can read</p><p class="muted">Every check, every region.</p></div><div class="bottom"><div class="shot"><p style="font-weight:600">checkout-api</p><div class="bars"><i style="height:40%"></i><i style="height:60%"></i><i style="height:45%"></i><i style="height:80%"></i><i style="height:65%"></i><i style="height:90%"></i></div></div></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Uptime you can read" sub="Every check, every region." />
        <div className="rounded-item bg-surface-2 p-4">
          <p className="font-medium">checkout-api</p>
          <Bars
            values={[40, 60, 45, 80, 65, 90, 72]}
            labels={["M", "T", "W", "T", "F", "S", "S"]}
          />
        </div>
      </Panel>
    ),
  },

  uniform: {
    slop: {
      css: ".card{gap:16px}.box{border:1px solid var(--line-strong);border-radius:16px;box-shadow:0 4px 14px -6px rgb(0 0 0 / .25);padding:16px}.av{width:44px;height:44px;border:1px solid var(--line-strong);border-radius:16px;box-shadow:0 4px 14px -6px rgb(0 0 0 / .25);background:var(--surface-2)}.btn{border-radius:16px;box-shadow:0 4px 14px -6px rgb(0 0 0 / .25)}",
      html: `<div class="card box"><div class="box row"><span class="av"></span><div><p class="title">Maya Lind</p><p class="small muted">maya@harbourfreight.co</p></div></div><div class="box"><p class="small muted">Time zone</p><p>Europe/Oslo</p></div><div class="row"><span class="btn">Save</span></div></div>`,
    },
    fixed: (
      <Panel>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-accent-soft font-semibold text-accent-ink">
            ML
          </span>
          <div>
            <p className="font-medium">Maya Lind</p>
            <p className="text-meta text-fg-muted">maya@harbourfreight.co</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-6 border-line border-t pt-4">
          {[
            ["Time zone", "Europe/Oslo"],
            ["Language", "English (UK)"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-meta text-fg-muted">{k}</dt>
              <dd className="mt-1">{v}</dd>
            </div>
          ))}
        </dl>
        <div>
          <Btn>Save</Btn>
        </div>
      </Panel>
    ),
  },
};
