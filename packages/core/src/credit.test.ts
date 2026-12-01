import { describe, expect, it } from "bun:test";
import { bundleSource, type CreditInfo, creditHeader } from "./credit.ts";

const credit: CreditInfo = {
  library: "Magic UI",
  author: "magicuidesign",
  licence: "MIT",
  source: "https://magicui.design",
  item: "Hyper text",
};

describe("credit", () => {
  it("leads every copy with a credit header", () => {
    expect(creditHeader(credit, "Component Compare")).toBe(
      "/*\n * Hyper text from Magic UI by magicuidesign\n * Licence: MIT\n * Source: https://magicui.design\n * Found via Component Compare. Keep this notice when you reuse the code.\n */\n",
    );
    expect(creditHeader(credit, "X", "html")).toMatch(/^<!--\n {2}Hyper text from Magic UI/);
  });

  it("omits missing author and source", () => {
    const header = creditHeader({ ...credit, author: null, source: null }, "X");
    expect(header).toContain(" * Hyper text from Magic UI\n");
    expect(header).not.toContain("Source:");
  });

  it("bundles multiple files with path labels", () => {
    const bundle = bundleSource(
      credit,
      [
        { path: "a.tsx", content: "x" },
        { path: "b.tsx", content: "y" },
      ],
      "X",
    );
    expect(bundle.startsWith("/*")).toBe(true);
    expect(bundle).toContain("// a.tsx\nx\n");
    expect(bundle).toContain("// b.tsx\ny\n");
  });

  it("bundles a single file without a path label", () => {
    const bundle = bundleSource(
      credit,
      [{ path: "a.html", content: "  <b>hi</b>  " }],
      "X",
      "html",
    );
    expect(bundle.endsWith("-->\n\n<b>hi</b>\n")).toBe(true);
    expect(bundle).not.toContain("<!-- a.html -->");
  });
});
