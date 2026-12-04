import { describe, expect, it } from "bun:test";
import { TtlCache } from "./ttl-cache.ts";

describe("TtlCache", () => {
  it("deduplicates concurrent in-flight loads and serves cached results until TTL expires", async () => {
    let calls = 0;
    const cache = new TtlCache<string>({ ttlMs: 1000 });
    const load = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return `v${calls}`;
    };

    const [a, b] = await Promise.all([
      cache.getOrLoad("k", load, 100),
      cache.getOrLoad("k", load, 100),
    ]);
    expect(a).toBe("v1");
    expect(b).toBe("v1");
    expect(calls).toBe(1);

    expect(await cache.getOrLoad("k", load, 500)).toBe("v1");
    expect(calls).toBe(1);

    expect(await cache.getOrLoad("k", load, 1200)).toBe("v2");
    expect(calls).toBe(2);
  });

  it("evicts entries rejected by shouldCache or failed promises", async () => {
    let n = 0;
    const cache = new TtlCache<number>({ ttlMs: 10_000, shouldCache: (v) => v > 0 });
    expect(await cache.getOrLoad("k", async () => 0, 100)).toBe(0);
    expect(await cache.getOrLoad("k", async () => ++n, 200)).toBe(1);
    expect(await cache.getOrLoad("k", async () => ++n, 300)).toBe(1);

    const errCache = new TtlCache<string>({ ttlMs: 10_000 });
    await expect(
      errCache.getOrLoad(
        "boom",
        async () => {
          throw new Error("db down");
        },
        100,
      ),
    ).rejects.toThrow("db down");
    expect(await errCache.getOrLoad("boom", async () => "recovered", 200)).toBe("recovered");
  });

  it("evicts the oldest key when maxEntries is reached", async () => {
    let calls = 0;
    const cache = new TtlCache<number>({ ttlMs: 10_000, maxEntries: 2 });
    await cache.getOrLoad("a", async () => ++calls, 100);
    await cache.getOrLoad("b", async () => ++calls, 100);
    await cache.getOrLoad("c", async () => ++calls, 100);
    expect(await cache.getOrLoad("b", async () => ++calls, 100)).toBe(2);
    expect(await cache.getOrLoad("a", async () => ++calls, 100)).toBe(4);
  });
});
