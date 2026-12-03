import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { isComponentType } from "@cc/core";

const NPM = new URL("../adapters/npm/", import.meta.url).pathname;
const OVERRIDES = new URL("../overrides/", import.meta.url).pathname;
// tools/registry compare-sets: a type needs previews from this many libraries to get a page.
const MIN_LIBRARIES = 4;

const libs = fs
  .readdirSync(NPM, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

/** type → npm adapter libraries with a demo of it. */
function npmTypes(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const lib of libs) {
    for (const file of fs
      .readdirSync(path.join(NPM, lib))
      .filter((f) => /^[a-z].*\.tsx$/.test(f))) {
      const type = fs
        .readFileSync(path.join(NPM, lib, file), "utf8")
        .match(/^\/\/ @type (.+)$/m)?.[1];
      if (type) out.set(type, [...(out.get(type) ?? []), lib]);
    }
  }
  return out;
}

describe("npm adapter demos", () => {
  for (const lib of libs) {
    it(`${lib}: every demo declares a known type, a title and a doc link`, () => {
      for (const file of fs
        .readdirSync(path.join(NPM, lib))
        .filter((f) => /^[a-z].*\.tsx$/.test(f))) {
        const code = fs.readFileSync(path.join(NPM, lib, file), "utf8");
        const tag = (k: string) => code.match(new RegExp(`^// @${k} (.+)$`, "m"))?.[1];
        const type = tag("type") ?? "";
        expect({ file, known: isComponentType(type) }).toEqual({ file, known: true });
        expect({
          file,
          title: Boolean(tag("title")),
          doc: /^https:\/\//.test(tag("doc") ?? ""),
        }).toEqual({ file, title: true, doc: true });
        expect({ file, defaultExport: /export\s+default\s+function/.test(code) }).toEqual({
          file,
          defaultExport: true,
        });
      }
    });
  }

  it("covers the six app-shell types in enough libraries for a compare page", () => {
    const shadcn = JSON.parse(fs.readFileSync(path.join(OVERRIDES, "shadcn.json"), "utf8"));
    // shadcn's override demos, keyed by registry item, with the type each registry item gets.
    const shadcnTypes: Record<string, string> = {
      sidebar: "sidebar",
      command: "command-menu",
      chart: "chart",
      "date-range-picker": "date-range-picker",
      "dropdown-menu": "dropdown-menu",
      sonner: "toast",
    };
    const byType = npmTypes();
    for (const [item, type] of Object.entries(shadcnTypes)) {
      expect(Object.keys(shadcn.demos)).toContain(item);
      byType.set(type, [...(byType.get(type) ?? []), "shadcn"]);
    }
    const counts = Object.fromEntries(
      Object.values(shadcnTypes).map((t) => [t, (byType.get(t)?.length ?? 0) >= MIN_LIBRARIES]),
    );
    expect(counts).toEqual({
      sidebar: true,
      "command-menu": true,
      chart: true,
      "date-range-picker": true,
      "dropdown-menu": true,
      toast: true,
    });
  });
});
