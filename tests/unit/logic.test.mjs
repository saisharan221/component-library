// Unit tests for the pure logic the data and site depend on. Run: node --test tests/unit
import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyRole, classifyType } from "../../packages/registry/scripts/lib/taxonomy.mjs";
import { classifyLicenceText } from "../../packages/registry/scripts/lib/licence.mjs";
import { selectItems } from "../../apps/previews/pipeline/select.mjs";
import { pickExport } from "../../apps/previews/pipeline/library.mjs";
import { displayTitle } from "../../apps/site/src/lib/catalog.ts";
import { bundleSource, creditHeader } from "../../apps/site/src/lib/credit.ts";
import { capText } from "../../apps/site/src/lib/text.ts";

test("taxonomy: names map to canonical types, specific before generic", () => {
  assert.equal(classifyType({ name: "date-picker-demo" }), "date-picker");
  assert.equal(classifyType({ name: "date-range-picker" }), "date-picker");
  assert.equal(classifyType({ name: "sonner-demo" }), "toast");
  assert.equal(classifyType({ name: "cmdk" }), "command-menu");
  assert.equal(classifyType({ name: "modal" }), "dialog");
  assert.equal(classifyType({ name: "field-counter" }), "other");
  assert.equal(classifyType({ name: "spinner" }), "loader");
});

test("taxonomy: roles", () => {
  assert.equal(classifyRole({ name: "button-demo", type: "registry:ui" }), "demo");
  assert.equal(classifyRole({ name: "x", type: "registry:example" }), "demo");
  assert.equal(classifyRole({ name: "foundation", type: "registry:style" }), "style");
  assert.equal(classifyRole({ name: "hero-1", type: "registry:block" }), "block");
});

test("licence text classification", () => {
  const mit = `MIT License\\n\\nCopyright (c) 2026 X\\n\\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\\n\\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\\n\\nTHE SOFTWARE IS PROVIDED "AS IS"`;
  assert.equal(classifyLicenceText(mit), "MIT");
  assert.equal(classifyLicenceText("MIT + Commons Clause License Condition ... distribute the Software **as part of an application, website, or product**"), "MIT + Commons Clause");
  assert.equal(classifyLicenceText("Commons Clause ... you may not sell"), "Commons Clause (other)");
  assert.equal(classifyLicenceText("Custom Proprietary License. All rights reserved."), "other");
});

test("selection: hero phase takes one date picker and one visual demo", () => {
  const items = [
    { name: "date-picker-with-range-demo", type: "registry:example", role: "demo", componentType: "date-picker" },
    { name: "date-picker-demo", type: "registry:example", role: "demo", componentType: "date-picker" },
    { name: "hyper-text", type: "registry:ui", role: "ui", componentType: "text-effect" },
    { name: "shiny-button-demo", type: "registry:example", role: "demo", componentType: "button" },
    { name: "use-thing", type: "registry:hook", role: "other", componentType: "other" },
  ];
  const hero = selectItems({}, items, { phase: "hero" }).map((i) => i.name);
  assert.deepEqual(hero, ["date-picker-demo", "shiny-button-demo"]);
  const full = selectItems({}, items, { phase: "full" }).map((i) => i.name);
  assert.ok(!full.includes("use-thing"), "hooks are never previewed");
});

test("export picking", () => {
  assert.deepEqual(pickExport("export default function Demo() {}", "x"), { name: "Preview", isDefault: true });
  assert.deepEqual(pickExport("export function DatePickerDemo() {}\nexport const Other = 1", "date-picker-demo"), { name: "DatePickerDemo", isDefault: false });
  assert.equal(pickExport("const x = 1", "x"), undefined);
});

test("display titles", () => {
  assert.equal(displayTitle("DatePicker 1", "date-picker-1"), "Date picker");
  assert.equal(displayTitle("P date picker 1", "p-date-picker-1"), "Date picker");
  assert.equal(displayTitle(null, "hyper-text-demo"), "Hyper text");
  assert.equal(displayTitle("date-picker-demo", "date-picker-demo"), "Date picker");
  assert.equal(displayTitle("TanStack Table", "x"), "TanStack Table");
  assert.equal(displayTitle("Combobox demo", "combobox-demo"), "Combobox");
});

test("credit header leads every copy", () => {
  const credit = { library: "Magic UI", author: "magicuidesign", licence: "MIT", source: "https://magicui.design", item: "Hyper text" };
  assert.match(creditHeader(credit), /^\/\*\n \* Hyper text from Magic UI by magicuidesign\n \* Licence: MIT\n \* Source: https:\/\/magicui\.design/);
  assert.match(creditHeader(credit, "html"), /^<!--\n/);
  const bundle = bundleSource(credit, [{ path: "a.tsx", content: "x" }, { path: "b.tsx", content: "y" }]);
  assert.ok(bundle.startsWith("/*") && bundle.includes("// a.tsx") && bundle.includes("// b.tsx"));
});

test("capText keeps words whole", () => {
  assert.equal(capText("short", 60), "short");
  const out = capText("one two three four five six seven eight nine ten eleven twelve", 30);
  assert.ok(out.length <= 30 && out.endsWith("…") && !/\s…$/.test(out));
});
