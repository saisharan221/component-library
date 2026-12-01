import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import {
  acquire,
  isLive,
  liveCount,
  MAX_LIVE,
  type Measurable,
  releaseSlot,
  resetLiveFrames,
  subscribe,
  unpinAll,
} from "./live-frames.ts";

const at = (top: number): Measurable => ({
  getBoundingClientRect: () => ({ top, bottom: top + 100, height: 100 }),
});

beforeAll(() => {
  Object.defineProperty(globalThis, "innerHeight", { value: 1000, configurable: true });
});
afterEach(resetLiveFrames);

describe("live frame pool", () => {
  it("evicts the tile furthest from the viewport centre", () => {
    const released: string[] = [];
    for (let i = 0; i < MAX_LIVE - 1; i++) {
      expect(acquire(`t${i}`, at(400 + i * 20), () => released.push(`t${i}`))).toBe(true);
    }
    // An off-screen tile ranks furthest, whatever its raw distance.
    expect(acquire("far", at(-5000), () => released.push("far"))).toBe(true);
    expect(liveCount()).toBe(MAX_LIVE);
    expect(released).toEqual([]);
    expect(acquire("next", at(450), () => {})).toBe(true);
    expect(liveCount()).toBe(MAX_LIVE);
    expect(released).toEqual(["far"]);
    expect(isLive("far")).toBe(false);
  });

  it("refuses when every slot is pinned, until unpinned", () => {
    for (let i = 0; i < MAX_LIVE; i++) acquire(`p${i}`, at(0), () => {}, true);
    expect(acquire("extra", at(0), () => {})).toBe(false);
    unpinAll();
    expect(acquire("extra", at(0), () => {})).toBe(true);
  });

  it("is idempotent per id and notifies subscribers", () => {
    let calls = 0;
    const off = subscribe(() => calls++);
    acquire("a", at(0), () => {});
    acquire("a", at(0), () => {});
    expect(liveCount()).toBe(1);
    releaseSlot("a");
    releaseSlot("a");
    expect(calls).toBe(2);
    off();
    acquire("b", at(0), () => {});
    expect(calls).toBe(2);
  });
});
