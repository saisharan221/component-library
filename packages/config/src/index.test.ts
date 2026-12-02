import { describe, expect, it } from "bun:test";
import { buildPreviewUrl, getPublicConfig } from "./index.ts";

describe("@cc/config", () => {
  it("builds preview URLs within the configured origin", () => {
    expect(buildPreviewUrl("https://previews.example.com", "/magicui/button.html")).toBe(
      "https://previews.example.com/magicui/button.html",
    );
    expect(
      buildPreviewUrl("https://previews.example.com/", "magicui/button.html", { mode: "dark" }),
    ).toBe("https://previews.example.com/magicui/button.html?mode=dark");
  });

  it("rejects preview paths that escape the preview origin", () => {
    expect(() =>
      buildPreviewUrl("https://previews.example.com", "https://evil.example/payload.html"),
    ).toThrow(/Preview path must resolve within/);
    expect(() => buildPreviewUrl("https://previews.example.com", "javascript:alert(1)")).toThrow(
      /Preview path must resolve within/,
    );
  });

  it("defaults MCP_URL to the hosted Kesai MCP endpoint", () => {
    expect(getPublicConfig({}).MCP_URL).toBe("https://mcp.kesai.dev/mcp");
    expect(getPublicConfig({ MCP_URL: "" }).MCP_URL).toBe("https://mcp.kesai.dev/mcp");
    expect(getPublicConfig({ MCP_URL: "http://localhost:3001/mcp" }).MCP_URL).toBe(
      "http://localhost:3001/mcp",
    );
  });
});
