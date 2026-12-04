// Type, colour and motion. Sample data.
import { Icon } from "@cc/ui";
import { useState } from "react";
import { Btn, Head, Panel, State } from "./parts.tsx";
import type { TellExample } from "./types.ts";

const EVENTS: [string, string, "now" | "moved" | null][] = [
  ["09:30", "Design review", null],
  ["11:00", "Hiring sync", "now"],
  ["14:00", "Q1 planning", "moved"],
];
const SLOTS: [string, number][] = [
  ["18:00", 0],
  ["19:00", 4],
  ["20:00", 11],
];

export const typeColour: Record<string, TellExample> = {
  "type-noise": {
    slop: {
      css: ".h{font-size:21px;font-weight:700;letter-spacing:-.035em}.h span{color:var(--fg-subtle)}.mono{font:11px ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--fg-subtle)}.body{font-size:12.5px;letter-spacing:-.02em;color:var(--fg-subtle);background:var(--surface-2);padding:8px;border-radius:8px}.s{font-size:17px;font-weight:300}",
      html: `<div class="card"><p class="mono">Released · 03.12.2026 · v4.2</p><p class="h">Release notes <span>for version 4.2</span></p><p class="s">Faster exports.</p><p class="body">CSV exports now stream, so a 200,000-row export starts in under a second instead of waiting for the whole file.</p></div>`,
    },
    fixed: (
      <Panel>
        <div>
          <p className="text-base font-semibold">Version 4.2</p>
          <p className="mt-1 text-meta text-fg-muted">3 Dec 2026</p>
        </div>
        <div>
          <p className="font-medium">Faster exports</p>
          <p className="mt-1 leading-relaxed text-fg-muted">
            CSV exports now stream, so a 200,000-row export starts in under a second instead of
            waiting for the whole file.
          </p>
        </div>
      </Panel>
    ),
  },

  "accent-count": {
    slop: {
      css: ".e{display:flex;gap:10px;align-items:center;border-radius:10px;padding:8px 10px;font-size:13px;font-weight:500}.a{background:#fce7f3;color:#9d174d}.b{background:#dbeafe;color:#1e40af}.c{background:#ffedd5;color:#9a3412}.w{color:#dc2626;font-size:12px;font-weight:600;margin-left:auto}",
      html: `<div class="card"><p class="title">Today</p><div class="e a"><span class="num">09:30</span>Design review</div><div class="e b"><span class="num">11:00</span>Hiring sync<span class="w">Now</span></div><div class="e c"><span class="num">14:00</span>Q1 planning<span class="w">⚠ Moved</span></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Today" />
        <div className="flex flex-col gap-2">
          {EVENTS.map(([time, name, state]) => (
            <div
              key={name}
              className={`flex h-10 items-center gap-3 rounded-item px-3 ${state === "now" ? "bg-accent-soft" : "bg-surface-2"}`}
            >
              <span className="w-11 text-meta tabular-nums text-fg-muted">{time}</span>
              <span className="flex-1 font-medium">{name}</span>
              {state === "now" && (
                <span className="text-meta font-medium text-accent-ink">Now</span>
              )}
              {state === "moved" && <State tone="warn">Moved from 13:00</State>}
            </div>
          ))}
        </div>
      </Panel>
    ),
  },

  "tasteful-default": {
    slop: {
      css: ".card{background:#f3eee4;color:#2b2620;box-shadow:none;border:1px solid #ddd3bf}.serif{font-family:'Iowan Old Style',Georgia,serif;font-size:24px;line-height:1.1;font-weight:500}.serif em{color:#b4532a}.idx{display:flex;gap:16px;font:11px ui-monospace,Menlo,monospace;letter-spacing:.1em;color:#8a8170;text-transform:uppercase}.btn{background:#2b2620;color:#f3eee4}",
      html: `<div class="card"><div class="idx"><span>01 — Climb</span><span>02 — Book</span></div><p class="serif">Thoughtful bookings for <em>modern</em> climbers</p><div class="row"><span class="btn">Explore sessions</span></div></div>`,
    },
    fixed: (
      <Panel>
        <Head title="Tonight at Bloc North" sub="Bouldering, 90 minutes" />
        <div className="grid grid-cols-3 gap-2">
          {SLOTS.map(([t, left]) => (
            <div
              key={t}
              className={`rounded-item px-3 py-3 ${left === 0 ? "bg-surface-2 text-fg-muted" : left < 5 ? "bg-surface-2" : "bg-accent-soft"}`}
            >
              <p className="text-base font-semibold tabular-nums">{t}</p>
              <p className="text-meta text-fg-muted">{left === 0 ? "Full" : `${left} spots`}</p>
            </div>
          ))}
        </div>
        <div>
          <Btn tone="accent">Book 20:00</Btn>
        </div>
      </Panel>
    ),
  },
};

const STEPS = ["Point DNS at the new host", "Run the smoke tests", "Announce in #launch"];

/** The fix for motion everywhere: the content is there at once; ticking a step confirms in 150ms. */
function Checklist() {
  const [done, setDone] = useState<boolean[]>([true, false, false]);
  return (
    <Panel>
      <Head
        title="Launch checklist"
        sub={`${done.filter(Boolean).length} of ${STEPS.length} done`}
      />
      <ul className="flex flex-col gap-1">
        {STEPS.map((s, i) => (
          <li key={s}>
            <label className="flex h-10 cursor-pointer items-center gap-3 rounded-item px-2 hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
              <input
                type="checkbox"
                checked={done[i]}
                onChange={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
                className="peer sr-only"
              />
              <span className="grid size-5 place-items-center rounded-mini bg-surface-3 text-accent-fg transition-colors duration-150 ease-out peer-checked:bg-accent">
                <Icon
                  name="check"
                  size={14}
                  className={`transition-[opacity,transform] duration-150 ease-out ${done[i] ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
                />
              </span>
              <span className={done[i] ? "text-fg-muted line-through" : ""}>{s}</span>
            </label>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export const motion: Record<string, TellExample> = {
  motion: {
    replayable: true,
    slop: {
      css: "@keyframes up{from{opacity:0;transform:translateY(18px) scale(.96)}}.it{display:flex;align-items:center;gap:10px;background:var(--surface-2);border-radius:12px;padding:10px 12px;animation:up .7s cubic-bezier(.2,.8,.2,1) both;transition:transform .3s}.it:hover{transform:scale(1.04)}.it:nth-child(2){animation-delay:.25s}.it:nth-child(3){animation-delay:.5s}.it:nth-child(4){animation-delay:.75s}.box{width:18px;height:18px;border-radius:6px;box-shadow:inset 0 0 0 1.5px var(--line-strong)}.wrap{display:flex;flex-direction:column;gap:8px}.title{animation:up .7s both}",
      html: `<div class="card"><p class="title">Launch checklist</p><div class="wrap"><div class="it"><span class="box"></span>Point DNS at the new host</div><div class="it"><span class="box"></span>Run the smoke tests</div><div class="it"><span class="box"></span>Announce in #launch</div></div></div>`,
    },
    fixed: <Checklist />,
  },
};
